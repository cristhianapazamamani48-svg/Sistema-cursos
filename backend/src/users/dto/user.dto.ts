import { z } from 'zod';

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'El nombre completo debe tener al menos 2 caracteres')
    .max(120, 'El nombre completo no puede superar los 120 caracteres')
    .optional(),
  bio: z
    .string()
    .trim()
    .max(500, 'La biografía no puede superar los 500 caracteres')
    .optional(),
  phone: z
    .string()
    .trim()
    .max(30, 'El teléfono no puede superar los 30 caracteres')
    .refine(
      (val) => val === '' || /^[+0-9()\s-]{6,30}$/.test(val),
      'Formato de teléfono inválido',
    )
    .optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(500, 'La URL del avatar no puede superar los 500 caracteres')
    .refine(
      (val) => val === '' || /^https:\/\/\S+$/i.test(val),
      'La URL del avatar debe comenzar con https://',
    )
    .optional(),
});

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;
