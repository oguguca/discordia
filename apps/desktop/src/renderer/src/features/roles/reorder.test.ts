import { describe, expect, it } from 'vitest';
import { ROLE_PALETTE } from './palette';
import { moveRole } from './reorder';
import { contrastRatio } from './roleColor';

describe('moveRole', () => {
  it('moves a role down the list', () => {
    expect(moveRole(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  });

  it('moves a role up the list', () => {
    expect(moveRole(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  });

  it('returns an equal copy when the index does not change', () => {
    const ids = ['a', 'b', 'c'];
    const moved = moveRole(ids, 1, 1);
    expect(moved).toEqual(ids);
    expect(moved).not.toBe(ids);
  });

  it('leaves the input untouched', () => {
    const ids = ['a', 'b', 'c'];
    moveRole(ids, 0, 2);
    expect(ids).toEqual(['a', 'b', 'c']);
  });
});

describe('ROLE_PALETTE', () => {
  it('has 10 named colors, all readable on night-800', () => {
    expect(ROLE_PALETTE).toHaveLength(10);
    for (const { hex, name } of ROLE_PALETTE) {
      expect(hex).toMatch(/^#[0-9a-f]{6}$/);
      expect(name.length).toBeGreaterThan(0);
      expect(contrastRatio(hex, '#1e1a28'), `${name} ${hex}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('has no repeated colors or names', () => {
    expect(new Set(ROLE_PALETTE.map((c) => c.hex)).size).toBe(ROLE_PALETTE.length);
    expect(new Set(ROLE_PALETTE.map((c) => c.name)).size).toBe(ROLE_PALETTE.length);
  });
});
