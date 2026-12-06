import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateRefreshToken, hashToken, signAccessToken, verifyAccessToken } from './tokens';

const secret = 'a'.repeat(32);

afterEach(() => {
  vi.useRealTimers();
});

describe('access tokens', () => {
  it('access token round-trips userId', () => {
    expect(verifyAccessToken(signAccessToken('user_1', secret), secret)).toEqual({
      userId: 'user_1',
    });
  });

  it('rejects access token signed with another secret', () => {
    const token = signAccessToken('user_1', 'b'.repeat(32));
    expect(() => verifyAccessToken(token, secret)).toThrow();
  });

  it('rejects expired access token', () => {
    vi.useFakeTimers();
    const token = signAccessToken('user_1', secret);
    vi.advanceTimersByTime(15 * 60 * 1000 + 1000);
    expect(() => verifyAccessToken(token, secret)).toThrow();
  });
});

describe('refresh tokens', () => {
  it('refresh tokens are unique and hash deterministically', () => {
    const a = generateRefreshToken();
    const b = generateRefreshToken();
    expect(a).not.toBe(b);
    expect(Buffer.from(a, 'base64url')).toHaveLength(32);
    expect(hashToken(a)).toBe(hashToken(a));
    expect(hashToken(a)).not.toBe(hashToken(b));
    expect(hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
  });
});
