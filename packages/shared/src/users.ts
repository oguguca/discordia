import { z } from 'zod';
import { displayName } from './auth';

export const publicUser = z.object({
  id: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  bannerUrl: z.string().nullable(),
});

export const updateProfileInput = z.object({ displayName });

export type PublicUser = z.infer<typeof publicUser>;
export type UpdateProfileInput = z.infer<typeof updateProfileInput>;
