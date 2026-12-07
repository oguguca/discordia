import { describe, expect, it } from 'vitest';
import { parseInviteCode } from './parseInviteCode';

describe('parseInviteCode', () => {
  it('accepts bare codes, lowercase, spaces and discordia links', () => {
    expect(parseInviteCode('ABCD2345')).toBe('ABCD2345');
    expect(parseInviteCode('abcd2345')).toBe('ABCD2345');
    expect(parseInviteCode('  Abcd2345 \n')).toBe('ABCD2345');
    expect(parseInviteCode('discordia://invite/abcd2345')).toBe('ABCD2345');
    expect(parseInviteCode(' discordia://invite/ABCD2345/ ')).toBe('ABCD2345');
  });

  it('rejects wrong length and ambiguous characters', () => {
    expect(parseInviteCode('')).toBeNull();
    expect(parseInviteCode('ABCD234')).toBeNull();
    expect(parseInviteCode('ABCD23456')).toBeNull();
    expect(parseInviteCode('ABCD0234')).toBeNull();
    expect(parseInviteCode('ABCDO234')).toBeNull();
    expect(parseInviteCode('ABCD1234')).toBeNull();
    expect(parseInviteCode('ABCDI234')).toBeNull();
    expect(parseInviteCode('ABCD 2345')).toBeNull();
    expect(parseInviteCode('discordia://invite/')).toBeNull();
    expect(parseInviteCode('https://exemplo.com/invite/ABCD2345')).toBeNull();
  });
});
