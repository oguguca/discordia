export const IMAGE_CONTENT_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

const MIB = 1024 * 1024;
export const AVATAR_MAX_BYTES = 2 * MIB;
export const SERVER_ICON_MAX_BYTES = 2 * MIB;
export const BANNER_MAX_BYTES = 4 * MIB;

/** Mensagem em português para um arquivo de imagem escolhido, ou null se estiver ok. */
export function imageFileError(
  file: { type: string; size: number },
  maxBytes: number,
): string | null {
  if (!(IMAGE_CONTENT_TYPES as readonly string[]).includes(file.type)) {
    return 'Use uma imagem PNG, JPEG ou WebP';
  }
  if (file.size > maxBytes) {
    return `Arquivo grande demais (máximo de ${Math.round(maxBytes / MIB)} MB)`;
  }
  return null;
}
