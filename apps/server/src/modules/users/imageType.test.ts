import { describe, expect, it } from 'vitest';
import { detectImageType } from './imageType';

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

describe('detectImageType', () => {
  it('detects png, jpeg and webp by magic bytes', () => {
    expect(detectImageType(new Uint8Array([...PNG, 0, 0, 0, 13]))).toBe('png');
    expect(detectImageType(new Uint8Array([...JPEG, 0xe0, 0, 0x10]))).toBe('jpeg');
    expect(
      detectImageType(new Uint8Array([...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WEBPVP8 ')])),
    ).toBe('webp');
  });

  it('returns null for text and truncated headers', () => {
    expect(detectImageType(new TextEncoder().encode('isto não é uma imagem'))).toBeNull();
    expect(detectImageType(new Uint8Array([]))).toBeNull();
    expect(detectImageType(new Uint8Array(PNG.slice(0, 7)))).toBeNull();
    expect(detectImageType(new Uint8Array(JPEG.slice(0, 2)))).toBeNull();
    expect(
      detectImageType(new Uint8Array([...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WEB')])),
    ).toBeNull();
    expect(
      detectImageType(new Uint8Array([...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WAVE')])),
    ).toBeNull();
  });
});
