import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import {
  RegisterDto,
  registerSchema,
  LoginDto,
  loginSchema,
  googleLoginSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
  requestEmailVerificationSchema,
  verifyEmailSchema,
} from './dto/auth.dto';
import { SessionGuard } from './guards/session.guard';
import { AuthThrottlerGuard } from './guards/auth-throttler.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import { User } from '../database/schema/users.schema';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Post('register')
  @UseGuards(AuthThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(@Body() body: unknown) {
    const parseResult = registerSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Datos de registro inválidos',
        errors: parseResult.error.format(),
      });
    }

    const user = await this.authService.register(parseResult.data);
    return {
      message: 'Usuario registrado exitosamente',
      user,
    };
  }

  @Post('login')
  @UseGuards(AuthThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const parseResult = loginSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Datos de inicio de sesión inválidos',
        errors: parseResult.error.format(),
      });
    }

    const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'];

    const { rawToken, user, csrfToken } = await this.authService.login(parseResult.data, {
      ip,
      userAgent,
    });

    this.setSessionCookie(res, rawToken);

    return {
      message: 'Inicio de sesión exitoso',
      user,
      csrfToken,
    };
  }

  @Post('google')
  @HttpCode(HttpStatus.OK)
  async loginWithGoogle(
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const parseResult = googleLoginSchema.safeParse({
      idToken: body?.idToken ?? body?.credential,
      acceptedLegal: body?.acceptedLegal,
      legalVersion: body?.legalVersion,
    });

    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Token de Google inválido o ausente',
        errors: parseResult.error.format(),
      });
    }

    const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'];

    const { rawToken, user, csrfToken } = await this.authService.loginWithGoogle(
      parseResult.data.idToken,
      { ip, userAgent },
      {
        acceptedLegal: parseResult.data.acceptedLegal,
        legalVersion: parseResult.data.legalVersion,
      },
    );

    this.setSessionCookie(res, rawToken);

    return {
      message: 'Sesión iniciada con Google exitosamente',
      user,
      csrfToken,
    };
  }

  private setSessionCookie(res: Response, rawToken: string) {
    const cookieName = this.configService.get<string>('SESSION_COOKIE_NAME', 'sid');
    const isProduction = this.configService.get<string>('NODE_ENV') === 'production';
    const maxAgeDays = this.configService.get<number>('SESSION_MAX_AGE_DAYS', 30);

    // Set HttpOnly cookie
    res.cookie(cookieName, rawToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'strict' : 'lax',
      maxAge: maxAgeDays * 24 * 60 * 60 * 1000,
      path: '/',
    });
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookieName = this.configService.get<string>('SESSION_COOKIE_NAME', 'sid');
    const rawToken = req.cookies?.[cookieName];

    if (rawToken) {
      await this.authService.logout(rawToken);
    }

    res.clearCookie(cookieName, {
      path: '/',
    });

    return {
      message: 'Sesión finalizada exitosamente',
    };
  }

  @Post('forgot-password')
  @UseGuards(AuthThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async requestPasswordReset(@Body() body: unknown) {
    const parseResult = requestPasswordResetSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Ingresa un correo electrónico válido',
        errors: parseResult.error.format(),
      });
    }
    return this.authService.requestPasswordReset(parseResult.data.email);
  }

  @Post('reset-password')
  @UseGuards(AuthThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() body: unknown) {
    const parseResult = resetPasswordSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message:
          parseResult.error.issues[0]?.message ||
          'Datos inválidos para restablecer la contraseña',
        errors: parseResult.error.format(),
      });
    }
    return this.authService.resetPassword(parseResult.data);
  }

  @Post('request-verification')
  @UseGuards(AuthThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async requestEmailVerification(@Body() body: unknown) {
    const parseResult = requestEmailVerificationSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Ingresa un correo electrónico válido',
        errors: parseResult.error.format(),
      });
    }
    return this.authService.requestEmailVerification(parseResult.data.email);
  }

  @Post('verify-email')
  @UseGuards(AuthThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body() body: unknown) {
    const parseResult = verifyEmailSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Token de verificación inválido',
        errors: parseResult.error.format(),
      });
    }
    return this.authService.verifyEmail(parseResult.data.token);
  }

  @Get('me')
  @UseGuards(SessionGuard)
  async getProfile(@CurrentUser() user: Omit<User, 'passwordHash'>, @Req() req: any) {
    return {
      user,
      csrfToken: req.session?.csrfToken,
    };
  }
}
