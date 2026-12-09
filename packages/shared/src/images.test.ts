import { describe, expect, it } from 'vitest';
import { AVATAR_MAX_BYTES, BANNER_MAX_BYTES, imageFileError } from './images';

describe('imageFileError', () => {
  it('names the problem with a picked file', () => {
    expect(imageFileError({ type: 'image/gif', size: 1 }, AVATAR_MAX_BYTES)).toBe(
      'Use uma imagem PNG, JPEG ou WebP',
    );
    expect(
      imageFileError({ type: 'image/png', size: BANNER_MAX_BYTES + 1 }, BANNER_MAX_BYTES),
    ).toBe('Arquivo grande demais (máximo de 4 MB)');
    expect(imageFileError({ type: 'image/webp', size: 10 }, AVATAR_MAX_BYTES)).toBeNull();
  });
});
