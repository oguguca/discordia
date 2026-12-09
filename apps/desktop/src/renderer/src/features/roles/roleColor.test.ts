import type { MemberView, RoleView } from '@discordia/shared';
import { describe, expect, it } from 'vitest';
import { contrastRatio, legibleOnDark, nameColor, nameColorMap } from './roleColor';

const roles: RoleView[] = [
  { id: 'top', serverId: 's', name: 'Top', color: null, position: 2 },
  { id: 'mid', serverId: 's', name: 'Mid', color: '#4fd1a5', position: 1 },
  { id: 'low', serverId: 's', name: 'Low', color: '#ff7b7b', position: 0 },
];

describe('nameColor', () => {
  it('uses the highest role that has a color', () => {
    expect(nameColor(['low', 'top', 'mid'], roles)).toBe('#4fd1a5');
    expect(nameColor(['top'], roles)).toBeNull();
    expect(nameColor(['gone'], roles)).toBeNull();
  });
});

describe('legibleOnDark', () => {
  it('keeps readable colors and lightens too dark ones', () => {
    expect(legibleOnDark('#4fd1a5')).toBe('#4fd1a5');
    const fixed = legibleOnDark('#000000');
    expect(fixed).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrastRatio(fixed, '#1e1a28')).toBeGreaterThanOrEqual(4.5);
  });
});

describe('contrastRatio', () => {
  it('is 21 for black on white', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });
});

describe('nameColorMap', () => {
  it('maps only members that have a color', () => {
    const m = (id: string, roleIds: string[]): MemberView => ({
      user: { id, displayName: id, avatarUrl: null, bannerUrl: null },
      role: 'MEMBER',
      joinedAt: '2026-12-06T12:00:00.000Z',
      online: false,
      roleIds,
    });
    const map = nameColorMap([m('a', ['mid']), m('b', ['top'])], roles);
    expect(map.get('a')).toBe('#4fd1a5');
    expect(map.has('b')).toBe(false);
  });
});
