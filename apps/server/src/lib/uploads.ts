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

  /** Apaga um arquivo que ficou sem uso depois de o banco mudar: falhar aqui não pode virar erro. */
  async function discard(path: string | null): Promise<void> {
    try {
      await remove(path);
    } catch (e) {
      console.error(`Não foi possível apagar o arquivo antigo ${path}`, e);
    }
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

    discard,

    /**
     * Troca o arquivo guardado numa coluna sem deixar arquivo órfão, em qualquer ordem de pedidos
     * simultâneos. `write(expected, next)` grava `next` só se a coluna ainda valer `expected`
     * (compare-and-set) e diz se gravou; quem grava apaga exatamente o arquivo que saiu. `read`
     * devolve `undefined` se o dono não existe mais: aí `next` é apagado e o resultado é `false`.
     */
    async swap(
      next: string | null,
      read: () => Promise<string | null | undefined>,
      write: (expected: string | null, next: string | null) => Promise<boolean>,
    ): Promise<boolean> {
      try {
        for (;;) {
          const current = await read();
          if (current === undefined) {
            await discard(next);
            return false;
          }
          if (await write(current, next)) {
            await discard(current);
            return true;
          }
        }
      } catch (e) {
        await discard(next);
        throw e;
      }
    },
  };
}

export type Uploads = ReturnType<typeof createUploads>;
