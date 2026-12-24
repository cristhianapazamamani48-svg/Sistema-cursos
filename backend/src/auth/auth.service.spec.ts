import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { DRIZZLE_DB } from '../database/database.provider';
import { CURRENT_LEGAL_VERSION } from './dto/auth.dto';
import { AuthThrottlerGuard } from './guards/auth-throttler.guard';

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

describe('AuthService - aceptación legal', () => {
  let service: AuthService;
  let mockDb: any;
  let insertedValues: any[];

  beforeEach(async () => {
    insertedValues = [];
    mockDb = {
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      limit: jest.fn(),
      insert: jest.fn().mockImplementation(() => ({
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
      })),
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DRIZZLE_DB, useValue: mockDb },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, def?: any) => {
              if (key === 'GOOGLE_CLIENT_ID') return 'test-client-id';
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
});
