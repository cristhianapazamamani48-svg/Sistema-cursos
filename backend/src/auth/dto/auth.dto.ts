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

export const requestPasswordResetSchema = z.object({
  email: z.string().email('Email inválido').toLowerCase().trim(),
});

export type RequestPasswordResetDto = z.infer<typeof requestPasswordResetSchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Token de recuperación inválido'),
    newPassword: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
    confirmPassword: z.string().min(8, 'Confirma tu nueva contraseña'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  });

export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;

export const requestEmailVerificationSchema = z.object({
  email: z.string().email('Email inválido').toLowerCase().trim(),
});

export type RequestEmailVerificationDto = z.infer<typeof requestEmailVerificationSchema>;

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16, 'Token de verificación inválido'),
});

export type VerifyEmailDto = z.infer<typeof verifyEmailSchema>;
