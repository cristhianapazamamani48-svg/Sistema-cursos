import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UsersService } from './users.service';
import { DRIZZLE_DB, PG_POOL } from '../database/database.provider';
import { updateProfileSchema } from './dto/user.dto';

jest.mock('bcrypt', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));

describe('UsersService - perfil y revocación de sesiones', () => {
  let service: UsersService;
  let mockDb: any;
  let mockPool: { query: jest.Mock };
  let deleteCalls: number;

  beforeEach(async () => {
    deleteCalls = 0;
    mockPool = { query: jest.fn() };
    mockDb = {
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockResolvedValue([
        {
          id: 1,
          email: 'ana@demo.com',
          fullName: 'Ana Demo',
          role: 'estudiante',
          passwordHash: 'hashed-old',
        },
      ]),
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      delete: jest.fn().mockImplementation(() => {
        deleteCalls += 1;
        return {
          where: jest.fn().mockResolvedValue(undefined),
        };
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: DRIZZLE_DB, useValue: mockDb },
        { provide: PG_POOL, useValue: mockPool },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('debe rechazar bio mayor a 500 caracteres, avatarUrl no https y teléfono inválido', () => {
    expect(updateProfileSchema.safeParse({ bio: 'a'.repeat(501) }).success).toBe(false);
    expect(
      updateProfileSchema.safeParse({ avatarUrl: 'http://ejemplo.com/foto.png' }).success,
    ).toBe(false);
    expect(updateProfileSchema.safeParse({ phone: 'abc' }).success).toBe(false);

    const valid = updateProfileSchema.safeParse({
      fullName: 'Ana Pérez',
      bio: 'Especialista en finanzas',
      phone: '+591 70012345',
      avatarUrl: 'https://ejemplo.com/avatar.png',
    });
    expect(valid.success).toBe(true);
  });

  it('debe lanzar BadRequestException en updateProfile si avatarUrl no es https', async () => {
    await expect(
      service.updateProfile(1, { avatarUrl: 'http://inseguro.com/img.png' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('debe revocar todas las demás sesiones al cambiar la contraseña', async () => {
    (bcrypt.compare as jest.Mock).mockResolvedValueOnce(true);
    (bcrypt.hash as jest.Mock).mockResolvedValueOnce('hashed-new');

    const res = await service.updatePassword(
      1,
      {
        currentPassword: 'Password123',
        newPassword: 'NuevaPassword123',
        confirmPassword: 'NuevaPassword123',
      },
      77,
    );

    expect(res.message).toContain('sesiones');
    expect(deleteCalls).toBe(1);
  });
});
