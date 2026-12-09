import { randomBytes } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { HttpError } from '../http/errors';
import { detectImageType } from './imageType';

export type UploadFolder = 'avatars' | 'icons' | 'banners';

/** Imagens enviadas por usuários, gravadas em disco sob `uploadsDir`. */
export function createUploads(uploadsDir: string) {
  const root = resolve(uploadsDir);

  async function remove(path: string | null): Promise<void> {
    if (path) await rm(join(root, path), { force: true });
  }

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

    remove,

    /** Apaga um arquivo que ficou sem uso depois de o banco mudar: falhar aqui não pode virar erro. */
    async discard(path: string | null): Promise<void> {
      try {
        await remove(path);
      } catch (e) {
        console.error(`Não foi possível apagar o arquivo antigo ${path}`, e);
      }
    },

    /** Salva o arquivo novo, roda `update` (banco) e só então apaga o antigo. */
    async replace<T>(
      folder: UploadFolder,
      ownerId: string,
      bytes: Uint8Array | undefined,
      oldPath: string | null,
      update: (path: string) => Promise<T>,
    ): Promise<T> {
      const path = await this.save(folder, ownerId, bytes);
      let result: T;
      try {
        result = await update(path);
      } catch (e) {
        await this.discard(path);
        throw e;
      }
      await this.discard(oldPath);
      return result;
    },
  };
}

export type Uploads = ReturnType<typeof createUploads>;
