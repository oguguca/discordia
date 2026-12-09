import { z } from 'zod';

/** bcrypt ignora tudo depois de 72 bytes; recusamos em vez de truncar em silêncio. */
const BCRYPT_MAX_BYTES = 72;

const email = z.string().trim().toLowerCase().pipe(z.email('E-mail inválido'));

const password = z
  .string()
  .min(8, 'A senha precisa ter pelo menos 8 caracteres')
  .refine((s) => new TextEncoder().encode(s).length <= BCRYPT_MAX_BYTES, {
    message: 'Senha longa demais',
  });

export const displayName = z
  .string()
  .trim()
  .min(2, 'O nome precisa ter pelo menos 2 caracteres')
  .max(32, 'O nome pode ter no máximo 32 caracteres');

export const registerInput = z.object({ email, password, displayName });

export const loginInput = z.object({
  email,
  password: z.string().min(1),
  rememberMe: z.boolean().default(false),
});

export const refreshInput = z.object({ refreshToken: z.string().min(1) });

export const authUser = z.object({
  id: z.string(),
  email: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  bannerUrl: z.string().nullable(),
});

export const authResponse = z.object({
  user: authUser,
  accessToken: z.string(),
  refreshToken: z.string(),
  refreshExpiresAt: z.string(),
  persistent: z.boolean(),
});

export type RegisterInput = z.infer<typeof registerInput>;
export type LoginInput = z.input<typeof loginInput>;
export type RefreshInput = z.infer<typeof refreshInput>;
export type AuthUser = z.infer<typeof authUser>;
export type AuthResponse = z.infer<typeof authResponse>;
