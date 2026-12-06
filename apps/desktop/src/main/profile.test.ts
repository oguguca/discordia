import { describe, expect, it } from 'vitest';
import { resolveUserDataDir } from './profile';

const base = 'C:/Users/ana/AppData/Roaming/Discordia';

describe('resolveUserDataDir', () => {
  it('uses base dir when packaged', () => {
    expect(resolveUserDataDir(base, 'b', true)).toBe(base);
  });

  it('uses base dir in dev without a profile', () => {
    expect(resolveUserDataDir(base, undefined, false)).toBe(base);
    expect(resolveUserDataDir(base, '', false)).toBe(base);
  });

  it('appends profile in dev', () => {
    expect(resolveUserDataDir(base, 'b', false)).toBe(`${base}-b`);
  });

  it('rejects invalid profile names', () => {
    expect(() => resolveUserDataDir(base, '../x', false)).toThrow();
    expect(() => resolveUserDataDir(base, 'B', false)).toThrow();
    expect(() => resolveUserDataDir(base, 'a'.repeat(21), false)).toThrow();
  });
});
