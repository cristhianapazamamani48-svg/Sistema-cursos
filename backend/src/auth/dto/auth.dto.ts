import { z } from 'zod';

export const CURRENT_LEGAL_VERSION = '2026.1';

export const registerSchema = z.object({
  email: z.string().email('Email inválido').toLowerCase().trim(),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
  fullName: z.string().min(2, 'El nombre completo debe tener al menos 2 caracteres').trim(),
  acceptedLegal: z.literal(true, {
    errorMap: () => ({
      message: 'Debes aceptar los términos y la política de privacidad para registrarte.',
    }),
  }),
  legalVersion: z.string().trim().min(1).max(40).optional(),
});

export type RegisterDto = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().email('Email inválido').toLowerCase().trim(),
  password: z.string().min(1, 'La contraseña es requerida'),
});

export type LoginDto = z.infer<typeof loginSchema>;

export const googleLoginSchema = z.object({
  idToken: z.string().min(10, 'Token de Google inválido'),
  acceptedLegal: z.boolean().optional(),
  legalVersion: z.string().trim().min(1).max(40).optional(),
});

export type GoogleLoginDto = z.infer<typeof googleLoginSchema>;
