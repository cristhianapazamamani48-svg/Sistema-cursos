import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { DRIZZLE_DB } from '../database/database.provider';
import { CURRENT_LEGAL_VERSION } from './dto/auth.dto';
import { AuthThrottlerGuard } from './guards/auth-throttler.guard';
import { EmailService } from '../email/email.service';

jest.mock('google-auth-library', () => ({
  OAuth2Client: jest.fn().mockImplementation(() => ({
    verifyIdToken: jest.fn().mockResolvedValue({
      getPayload: () => ({
        email: 'nuevo@gmail.com',
        email_verified: true,
        name: 'Nuevo Usuario',
        picture: null,
      }),
    }),
  })),
}));

describe('AuthService - aceptación legal y recuperación/verificación', () => {
  let service: AuthService;
  let mockDb: any;
  let insertedValues: any[];
  let mockEmailService: {
    sendWelcomeEmail: jest.Mock;
    sendPasswordResetEmail: jest.Mock;
    sendEmailVerificationEmail: jest.Mock;
  };
  let txReturningResult: any[];
  let txDeleteCalls: number;

  beforeEach(async () => {
    insertedValues = [];
    txReturningResult = [{ id: 100, userId: 5 }];
    txDeleteCalls = 0;

    mockEmailService = {
      sendWelcomeEmail: jest.fn().mockResolvedValue({ delivered: false, mode: 'log' }),
      sendPasswordResetEmail: jest.fn().mockResolvedValue({ delivered: false, mode: 'log' }),
      sendEmailVerificationEmail: jest.fn().mockResolvedValue({ delivered: false, mode: 'log' }),
    };

    const buildInsert = () => ({
      values: jest.fn().mockImplementation((vals: any) => {
        insertedValues.push(vals);
        return {
          returning: jest.fn().mockResolvedValue([
            {
              id: 10,
              email: vals.email,
              fullName: vals.fullName,
              role: vals.role || 'estudiante',
              isActive: true,
              legalAcceptedAt: vals.legalAcceptedAt,
              legalVersion: vals.legalVersion,
              passwordHash: 'hash',
            },
          ]),
        };
      }),
    });

    mockDb = {
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      limit: jest.fn(),
      insert: jest.fn().mockImplementation(buildInsert),
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      transaction: jest.fn().mockImplementation(async (cb: (tx: any) => Promise<any>) => {
        const tx = {
          insert: jest.fn().mockImplementation(buildInsert),
          update: jest.fn().mockImplementation(() => ({
            set: jest.fn().mockImplementation(() => ({
              where: jest.fn().mockImplementation(() => ({
                returning: jest.fn().mockResolvedValue(txReturningResult),
              })),
            })),
          })),
          delete: jest.fn().mockImplementation(() => {
            txDeleteCalls += 1;
            return {
              where: jest.fn().mockResolvedValue(undefined),
            };
          }),
        };
        return cb(tx);
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DRIZZLE_DB, useValue: mockDb },
        { provide: EmailService, useValue: mockEmailService },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, def?: any) => {
              if (key === 'GOOGLE_CLIENT_ID') return 'test-client-id';
              if (key === 'FRONTEND_URL') return 'https://educasuite.test';
              return def;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('debe guardar fecha y versión aceptadas al registrar usuario', async () => {
    mockDb.limit.mockResolvedValueOnce([]); // correo no existe

    const user = await service.register({
      email: 'ana@demo.com',
      password: 'Password123',
      fullName: 'Ana Demo',
      acceptedLegal: true,
      legalVersion: '2026.1',
    });

    expect(user.legalVersion).toBe('2026.1');
    expect(user.legalAcceptedAt).toBeInstanceOf(Date);
    expect(insertedValues[0].legalVersion).toBe('2026.1');
  });

  it('debe exigir aceptación legal la primera vez en login con Google para cuentas nuevas', async () => {
    mockDb.limit.mockResolvedValueOnce([]); // usuario nuevo

    await expect(
      service.loginWithGoogle('fake-google-id-token-123', { ip: '127.0.0.1' }, { acceptedLegal: false }),
    ).rejects.toThrow(BadRequestException);
  });

  it('debe crear cuenta con fecha y versión aceptadas en Google cuando acceptedLegal es true', async () => {
    mockDb.limit.mockResolvedValueOnce([]); // usuario nuevo

    const result = await service.loginWithGoogle(
      'fake-google-id-token-123',
      { ip: '127.0.0.1' },
      { acceptedLegal: true, legalVersion: CURRENT_LEGAL_VERSION },
    );

    expect(result.user.role).toBe('estudiante');
    expect(result.user.legalVersion).toBe(CURRENT_LEGAL_VERSION);
    expect(result.user.legalAcceptedAt).toBeInstanceOf(Date);
  });

  it('debe permitir login con Google sin pedir casilla si el usuario ya aceptó previamente', async () => {
    mockDb.limit.mockResolvedValueOnce([
      {
        id: 5,
        email: 'nuevo@gmail.com',
        fullName: 'Nuevo Usuario',
        role: 'estudiante',
        isActive: true,
        emailVerifiedAt: new Date(),
        legalAcceptedAt: new Date('2026-12-01T00:00:00Z'),
        legalVersion: '2026.1',
        passwordHash: 'hash',
      },
    ]);

    const result = await service.loginWithGoogle(
      'fake-google-id-token-123',
      { ip: '127.0.0.1' },
      { acceptedLegal: false },
    );

    expect(result.user.id).toBe(5);
    expect(result.csrfToken).toBeDefined();
  });

  it('AuthThrottlerGuard debe rastrear por IP y correo normalizado', async () => {
    const guard = Object.create(AuthThrottlerGuard.prototype) as AuthThrottlerGuard;
    const tracker = await (guard as any).getTracker({
      ip: '190.10.20.30',
      body: { email: '  Usuario@Demo.COM ' },
    });
    expect(tracker).toBe('190.10.20.30:usuario@demo.com');
  });

  it('requestPasswordReset debe devolver respuesta idéntica exista o no el correo', async () => {
    mockDb.limit.mockResolvedValueOnce([]); // no existe
    const resNotFound = await service.requestPasswordReset('noexiste@demo.com');

    mockDb.limit.mockResolvedValueOnce([
      { id: 5, email: 'ana@demo.com', fullName: 'Ana Demo', isActive: true },
    ]);
    const resFound = await service.requestPasswordReset('ana@demo.com');

    expect(resNotFound).toEqual(resFound);
    expect(mockEmailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    const resetArg = mockEmailService.sendPasswordResetEmail.mock.calls[0][0];
    expect(resetArg.resetUrl).toContain('/restablecer-clave?token=');
    // En BD se guarda el hash SHA-256, nunca el token en claro
    const tokenEntry = insertedValues.find((v) => v.type === 'reset_password');
    expect(tokenEntry).toBeDefined();
    expect(tokenEntry.tokenHash).toHaveLength(64);
    expect(resetArg.resetUrl).not.toContain(tokenEntry.tokenHash);
  });

  it('resetPassword debe rechazar token inválido/usado/expirado y cerrar todas las sesiones si es válido', async () => {
    txReturningResult = [];
    await expect(
      service.resetPassword({
        token: 'token-invalido-123456',
        newPassword: 'NuevaPassword123',
        confirmPassword: 'NuevaPassword123',
      }),
    ).rejects.toThrow(BadRequestException);

    txReturningResult = [{ id: 100, userId: 5 }];
    const res = await service.resetPassword({
      token: 'token-valido-12345678',
      newPassword: 'NuevaPassword123',
      confirmPassword: 'NuevaPassword123',
    });

    expect(res.message).toContain('sesiones');
    expect(txDeleteCalls).toBe(1);
  });

  it('verifyEmail debe marcar el correo como verificado y rechazar tokens ya usados', async () => {
    txReturningResult = [{ id: 200, userId: 8 }];
    const okRes = await service.verifyEmail('verify-token-valido-1234');
    expect(okRes.message).toContain('verificado');

    txReturningResult = [];
    await expect(service.verifyEmail('verify-token-usado-1234')).rejects.toThrow(
      BadRequestException,
    );
  });
});
