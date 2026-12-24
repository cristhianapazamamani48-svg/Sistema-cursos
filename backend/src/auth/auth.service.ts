import {
  Injectable,
  Inject,
  Optional,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
  ServiceUnavailableException,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq, and, gt, lte, isNull } from 'drizzle-orm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { DRIZZLE_DB, DrizzleDb } from '../database/database.provider';
import {
  users,
  sessions,
  userTokens,
  User,
  Session,
  UserTokenType,
} from '../database/schema/users.schema';
import {
  RegisterDto,
  LoginDto,
  ResetPasswordDto,
  CURRENT_LEGAL_VERSION,
} from './dto/auth.dto';
import { EmailService } from '../email/email.service';

// Hash bcrypt ficticio de 12 rondas para mitigar ataques de temporización/enumeración
const DUMMY_HASH = '$2b$12$e80yVv5a7F6gM71s0Z/nEu11p6Z4y7cZJ1o5N5kGv1W3q8s5z2m2u';

interface FailedLoginTracker {
  count: number;
  blockedUntil: number;
}

@Injectable()
export class AuthService {
  private readonly loginAttempts = new Map<string, FailedLoginTracker>();

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    private readonly configService: ConfigService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  private checkLoginRateLimit(key: string): void {
    const entry = this.loginAttempts.get(key);
    if (!entry) return;

    if (entry.blockedUntil > Date.now()) {
      const waitSeconds = Math.ceil((entry.blockedUntil - Date.now()) / 1000);
      throw new HttpException(
        `Demasiados intentos fallidos. Inténtalo de nuevo en ${waitSeconds} segundos.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (entry.blockedUntil > 0 && entry.blockedUntil <= Date.now()) {
      this.loginAttempts.delete(key);
    }
  }

  private recordFailedLogin(key: string): void {
    const entry = this.loginAttempts.get(key) || { count: 0, blockedUntil: 0 };
    entry.count += 1;
    if (entry.count >= 5) {
      entry.blockedUntil = Date.now() + 15 * 60 * 1000; // Bloqueo por 15 minutos
    }
    this.loginAttempts.set(key, entry);
  }

  private resetLoginRateLimit(key: string): void {
    this.loginAttempts.delete(key);
  }

  /**
   * Limpieza de sesiones expiradas en la base de datos
   */
  async cleanExpiredSessions(): Promise<void> {
    try {
      await this.db.delete(sessions).where(lte(sessions.expiresAt, new Date()));
    } catch {
      // Ignorar errores menores en limpieza periódica
    }
  }

  /**
   * Hashea un token para almacenar solo el hash SHA-256 en la base de datos
   */
  hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Genera un token criptográficamente seguro
   */
  generateSecureToken(bytes = 32): string {
    return crypto.randomBytes(bytes).toString('hex');
  }

  /**
   * Registro de un nuevo usuario (estudiante por defecto)
   */
  async register(dto: RegisterDto) {
    const existing = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, dto.email))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException('El correo ya se encuentra registrado');
    }

    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(dto.password, saltRounds);

    const [newUser] = await this.db
      .insert(users)
      .values({
        email: dto.email,
        passwordHash,
        fullName: dto.fullName,
        role: 'estudiante',
        isActive: true,
        legalAcceptedAt: new Date(),
        legalVersion: dto.legalVersion || CURRENT_LEGAL_VERSION,
      })
      .returning();

    const { passwordHash: _, ...safeUser } = newUser;
    await this.emailService
      ?.sendWelcomeEmail({ to: newUser.email, fullName: newUser.fullName })
      .catch(() => {});

    // Emitir token inicial de verificación de correo (1 h, un solo uso) sin bloquear el registro
    try {
      const verifyRawToken = await this.createSingleUseToken(newUser.id, 'verify_email');
      const frontendUrl = this.getFrontendBaseUrl();
      await this.emailService
        ?.sendEmailVerificationEmail({
          to: newUser.email,
          fullName: newUser.fullName,
          verifyUrl: `${frontendUrl}/verificar-correo?token=${encodeURIComponent(verifyRawToken)}`,
        })
        .catch(() => {});
    } catch {
      // No interrumpir el registro si falla el envío de verificación
    }

    return safeUser;
  }

  /**
   * Autenticación de usuario y creación de sesión en BD
   * Con mitigación contra timing attacks / enumeración de cuentas y rate limit
   */
  async login(
    dto: LoginDto,
    meta: { ip?: string; userAgent?: string },
  ): Promise<{ rawToken: string; user: Omit<User, 'passwordHash'>; csrfToken: string }> {
    const rateLimitKey = `${meta.ip || 'unknown'}_${dto.email.toLowerCase()}`;
    this.checkLoginRateLimit(rateLimitKey);

    // Limpieza oportunista de sesiones expiradas
    this.cleanExpiredSessions().catch(() => {});

    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, dto.email))
      .limit(1);

    if (!user) {
      // Tiempo constante usando DUMMY_HASH para evitar enumeración de cuentas
      await bcrypt.compare(dto.password, DUMMY_HASH);
      this.recordFailedLogin(rateLimitKey);
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (!user.isActive) {
      await bcrypt.compare(dto.password, user.passwordHash);
      this.recordFailedLogin(rateLimitKey);
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      this.recordFailedLogin(rateLimitKey);
      throw new UnauthorizedException('Credenciales inválidas');
    }

    // Login exitoso: limpiar contador de intentos fallidos
    this.resetLoginRateLimit(rateLimitKey);

    return this.createSessionForUser(user, meta);
  }

  /**
   * Crea sesión en base de datos y retorna token raw, usuario seguro y CSRF token
   */
  private async createSessionForUser(
    user: User,
    meta: { ip?: string; userAgent?: string },
  ): Promise<{ rawToken: string; user: Omit<User, 'passwordHash'>; csrfToken: string }> {
    const rawToken = this.generateSecureToken(32);
    const tokenHash = this.hashToken(rawToken);
    const csrfToken = this.generateSecureToken(16);

    const maxAgeDays = this.configService.get<number>('SESSION_MAX_AGE_DAYS', 30);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + maxAgeDays);

    await this.db.insert(sessions).values({
      userId: user.id,
      tokenHash,
      csrfToken,
      ip: meta.ip,
      userAgent: meta.userAgent,
      expiresAt,
    });

    const { passwordHash: _, ...safeUser } = user;
    return { rawToken, user: safeUser, csrfToken };
  }

  /**
   * Autenticación o registro automático como estudiante mediante Google Identity Services (id_token).
   * Nunca asigna roles distintos de 'estudiante' por esta vía.
   */
  async loginWithGoogle(
    idToken: string,
    meta: { ip?: string; userAgent?: string },
    legalOptions?: { acceptedLegal?: boolean; legalVersion?: string },
  ): Promise<{ rawToken: string; user: Omit<User, 'passwordHash'>; csrfToken: string }> {
    const googleClientId = this.configService.get<string>('GOOGLE_CLIENT_ID');
    if (!googleClientId) {
      throw new ServiceUnavailableException(
        'El inicio de sesión con Google no está configurado en el servidor.',
      );
    }

    let payload;
    try {
      const client = new OAuth2Client(googleClientId);
      const ticket = await client.verifyIdToken({
        idToken,
        audience: googleClientId,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Token de Google inválido o expirado.');
    }

    if (!payload || !payload.email || !payload.email_verified) {
      throw new UnauthorizedException(
        'La cuenta de Google no tiene un correo electrónico verificado.',
      );
    }

    const normalizedEmail = payload.email.toLowerCase().trim();
    const googleName = payload.name?.trim() || normalizedEmail.split('@')[0];
    const googlePicture = payload.picture?.trim() || null;

    // Limpieza oportunista de sesiones expiradas
    this.cleanExpiredSessions().catch(() => {});

    let [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (user) {
      if (!user.isActive) {
        throw new UnauthorizedException('La cuenta de usuario está desactivada.');
      }

      const needsFirstLegalAcceptance = !user.legalAcceptedAt;
      if (needsFirstLegalAcceptance && legalOptions?.acceptedLegal !== true) {
        throw new BadRequestException({
          code: 'LEGAL_ACCEPTANCE_REQUIRED',
          message:
            'Debes aceptar los términos y la política de privacidad para continuar con Google por primera vez.',
          legalVersion: CURRENT_LEGAL_VERSION,
        });
      }

      // Completar avatar, verificación de email o aceptación legal si estaban vacíos, sin alterar nunca el rol existente
      const updates: Partial<typeof users.$inferInsert> = {};
      if (!user.avatarUrl && googlePicture) {
        updates.avatarUrl = googlePicture;
      }
      if (!user.emailVerifiedAt) {
        updates.emailVerifiedAt = new Date();
      }
      if (needsFirstLegalAcceptance && legalOptions?.acceptedLegal === true) {
        updates.legalAcceptedAt = new Date();
        updates.legalVersion = legalOptions.legalVersion || CURRENT_LEGAL_VERSION;
      }
      if (Object.keys(updates).length > 0) {
        const [updated] = await this.db
          .update(users)
          .set({ ...updates, updatedAt: new Date() })
          .where(eq(users.id, user.id))
          .returning();
        if (updated) user = updated;
      }
    } else {
      if (legalOptions?.acceptedLegal !== true) {
        throw new BadRequestException({
          code: 'LEGAL_ACCEPTANCE_REQUIRED',
          message:
            'Debes aceptar los términos y la política de privacidad para crear tu cuenta con Google.',
          legalVersion: CURRENT_LEGAL_VERSION,
        });
      }

      // Crear cuenta nueva siempre con rol 'estudiante'
      const randomPassword = crypto.randomBytes(32).toString('hex');
      const passwordHash = await bcrypt.hash(randomPassword, 12);

      const [created] = await this.db
        .insert(users)
        .values({
          email: normalizedEmail,
          passwordHash,
          fullName: googleName,
          avatarUrl: googlePicture,
          role: 'estudiante',
          isActive: true,
          emailVerifiedAt: new Date(),
          legalAcceptedAt: new Date(),
          legalVersion: legalOptions.legalVersion || CURRENT_LEGAL_VERSION,
        })
        .returning();

      user = created;
      await this.emailService
        ?.sendWelcomeEmail({ to: created.email, fullName: created.fullName })
        .catch(() => {});
    }

    return this.createSessionForUser(user, meta);
  }

  /**
   * Valida un token raw contra la base de datos y actualiza last_seen_at
   */
  async validateSession(
    rawToken: string,
  ): Promise<{ user: Omit<User, 'passwordHash'>; session: Session } | null> {
    const tokenHash = this.hashToken(rawToken);
    const now = new Date();

    const rows = await this.db
      .select({
        session: sessions,
        user: users,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
      .limit(1);

    if (rows.length === 0) {
      return null;
    }

    const { session, user } = rows[0];

    // Actualizar last_seen_at
    await this.db
      .update(sessions)
      .set({ lastSeenAt: now })
      .where(eq(sessions.id, session.id));

    const { passwordHash: _, ...safeUser } = user;
    return { user: safeUser, session };
  }

  /**
   * Cierra sesión borrando la sesión en la base de datos
   */
  async logout(rawToken: string): Promise<void> {
    const tokenHash = this.hashToken(rawToken);
    await this.db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }

  /**
   * Obtiene los datos del usuario por ID
   */
  async getUserById(id: number) {
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    const { passwordHash: _, ...safeUser } = user;
    return safeUser;
  }

  private getFrontendBaseUrl(): string {
    return (
      this.configService.get<string>('FRONTEND_URL', 'http://localhost:5173') ||
      'http://localhost:5173'
    ).replace(/\/+$/, '');
  }

  /**
   * Invalida cualquier token activo previo de (userId, type) e inserta un nuevo token
   * SHA-256 con expiración de 1 hora en la misma transacción.
   */
  async createSingleUseToken(userId: number, type: UserTokenType): Promise<string> {
    const rawToken = this.generateSecureToken(32);
    const tokenHash = this.hashToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 60 * 1000); // 1 hora

    await this.db.transaction(async (tx) => {
      await tx
        .update(userTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(userTokens.userId, userId),
            eq(userTokens.type, type),
            isNull(userTokens.usedAt),
          ),
        );

      await tx.insert(userTokens).values({
        userId,
        type,
        tokenHash,
        expiresAt,
      });
    });

    return rawToken;
  }

  /**
   * Solicitar enlace de recuperación de clave.
   * Devuelve exactamente la misma respuesta exista o no el correo.
   */
  async requestPasswordReset(email: string): Promise<{ message: string }> {
    const genericResponse = {
      message:
        'Si el correo se encuentra registrado, recibirás un enlace para restablecer tu contraseña (válido por 1 hora).',
    };

    const normalizedEmail = email.toLowerCase().trim();
    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (!user || !user.isActive) {
      return genericResponse;
    }

    const rawToken = await this.createSingleUseToken(user.id, 'reset_password');
    const resetUrl = `${this.getFrontendBaseUrl()}/restablecer-clave?token=${encodeURIComponent(rawToken)}`;

    await this.emailService
      ?.sendPasswordResetEmail({
        to: user.email,
        fullName: user.fullName,
        resetUrl,
      })
      .catch(() => {});

    return genericResponse;
  }

  /**
   * Restablece la contraseña usando un token válido de un solo uso y cierra todas las sesiones del usuario.
   */
  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const tokenHash = this.hashToken(dto.token.trim());
    const now = new Date();
    const newPasswordHash = await bcrypt.hash(dto.newPassword, 12);

    await this.db.transaction(async (tx) => {
      const [consumedToken] = await tx
        .update(userTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(userTokens.tokenHash, tokenHash),
            eq(userTokens.type, 'reset_password'),
            isNull(userTokens.usedAt),
            gt(userTokens.expiresAt, now),
          ),
        )
        .returning({ id: userTokens.id, userId: userTokens.userId });

      if (!consumedToken) {
        throw new BadRequestException(
          'El enlace de recuperación es inválido, ya fue utilizado o ha expirado.',
        );
      }

      await tx
        .update(users)
        .set({ passwordHash: newPasswordHash, updatedAt: now })
        .where(eq(users.id, consumedToken.userId));

      // Cerrar todas las sesiones activas del usuario
      await tx.delete(sessions).where(eq(sessions.userId, consumedToken.userId));
    });

    return {
      message:
        'Tu contraseña ha sido restablecida y se cerraron todas tus sesiones activas. Ya puedes iniciar sesión.',
    };
  }

  /**
   * Solicitar enlace de verificación de correo.
   * Devuelve exactamente la misma respuesta exista o no el correo.
   */
  async requestEmailVerification(email: string): Promise<{ message: string }> {
    const genericResponse = {
      message:
        'Si el correo se encuentra registrado y pendiente de verificación, te enviamos un enlace válido por 1 hora.',
    };

    const normalizedEmail = email.toLowerCase().trim();
    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        isActive: users.isActive,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (!user || !user.isActive || user.emailVerifiedAt) {
      return genericResponse;
    }

    const rawToken = await this.createSingleUseToken(user.id, 'verify_email');
    const verifyUrl = `${this.getFrontendBaseUrl()}/verificar-correo?token=${encodeURIComponent(rawToken)}`;

    await this.emailService
      ?.sendEmailVerificationEmail({
        to: user.email,
        fullName: user.fullName,
        verifyUrl,
      })
      .catch(() => {});

    return genericResponse;
  }

  /**
   * Verifica el correo electrónico usando un token válido de un solo uso.
   */
  async verifyEmail(token: string): Promise<{ message: string }> {
    const tokenHash = this.hashToken(token.trim());
    const now = new Date();

    await this.db.transaction(async (tx) => {
      const [consumedToken] = await tx
        .update(userTokens)
        .set({ usedAt: now })
        .where(
          and(
            eq(userTokens.tokenHash, tokenHash),
            eq(userTokens.type, 'verify_email'),
            isNull(userTokens.usedAt),
            gt(userTokens.expiresAt, now),
          ),
        )
        .returning({ id: userTokens.id, userId: userTokens.userId });

      if (!consumedToken) {
        throw new BadRequestException(
          'El enlace de verificación es inválido, ya fue utilizado o ha expirado.',
        );
      }

      await tx
        .update(users)
        .set({ emailVerifiedAt: now, updatedAt: now })
        .where(eq(users.id, consumedToken.userId));
    });

    return {
      message: 'Correo electrónico verificado exitosamente. Ya puedes iniciar sesión.',
    };
  }
}
