import { randomBytes } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { HttpError } from '../http/errors';
import { detectImageType } from './imageType';

export type UploadFolder = 'avatars' | 'icons' | 'banners';

/** Imagens enviadas por usuários, gravadas em disco sob `uploadsDir`. */
export function createUploads(uploadsDir: string) {
  const root = resolve(uploadsDir);

  return {
    /** Valida pelos bytes, grava e devolve o caminho relativo. */
    async save(
      folder: UploadFolder,
      ownerId: string,
      bytes: Uint8Array | undefined,
    ): Promise<string> {
      const type = bytes ? detectImageType(bytes) : null;
      if (!bytes || !type) {
        throw new HttpError(400, 'VALIDATION', 'Use uma imagem PNG, JPEG ou WebP');
      }
      // Nome novo a cada troca: o arquivo pode ficar em cache sem risco de mostrar o antigo.
      const path = `${folder}/${ownerId}-${randomBytes(4).toString('hex')}.${type}`;
      const file = join(root, path);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, bytes);
      return path;
    },

    async remove(path: string | null): Promise<void> {
      if (path) await rm(join(root, path), { force: true });
    },
  };
}

export type Uploads = ReturnType<typeof createUploads>;
