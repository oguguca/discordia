import type { RoleView } from '@discordia/shared';
import { describe, expect, it } from 'vitest';
import { splitRoles } from './memberRoles';

const role = (id: string, position: number): RoleView => ({
  id,
  serverId: 's',
  name: id,
  color: null,
  position,
});

// já do mais alto para o mais baixo, como a API devolve
const roles = [role('top', 2), role('mid', 1), role('low', 0)];

describe('splitRoles', () => {
  it('splits the roles a member has and lacks, keeping the role order', () => {
    const { has, lacks } = splitRoles(['low', 'top'], roles);
    expect(has.map((r) => r.id)).toEqual(['top', 'low']);
    expect(lacks.map((r) => r.id)).toEqual(['mid']);
  });

  it('ignores ids of roles that no longer exist', () => {
    const { has, lacks } = splitRoles(['gone', 'mid'], roles);
    expect(has.map((r) => r.id)).toEqual(['mid']);
    expect(lacks.map((r) => r.id)).toEqual(['top', 'low']);
  });

  it('handles a member without roles and a server without roles', () => {
    expect(splitRoles([], roles).lacks).toHaveLength(3);
    expect(splitRoles(['top'], [])).toEqual({ has: [], lacks: [] });
  });
});
