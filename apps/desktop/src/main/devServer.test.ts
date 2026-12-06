import { describe, expect, it } from 'vitest';
import { resolveDevServerUrl } from './devServer';

describe('resolveDevServerUrl', () => {
  it('ignores ELECTRON_RENDERER_URL in packaged builds', () => {
    expect(resolveDevServerUrl('http://evil.example', true)).toBeUndefined();
  });

  it('uses ELECTRON_RENDERER_URL in development', () => {
    expect(resolveDevServerUrl('http://localhost:5320', false)).toBe('http://localhost:5320');
  });

  it('treats an empty value as unset', () => {
    expect(resolveDevServerUrl('', false)).toBeUndefined();
    expect(resolveDevServerUrl(undefined, false)).toBeUndefined();
  });
});
