import { describe, expect, it } from 'vitest';
import { createRoleInput, reorderRolesInput, updateRoleInput } from './roles';

describe('role contracts', () => {
  it('trims role names and enforces 1..32', () => {
    expect(createRoleInput.parse({ name: '  Mod ' })).toEqual({ name: 'Mod', color: null });
    expect(createRoleInput.safeParse({ name: '   ' }).success).toBe(false);
    expect(createRoleInput.safeParse({ name: 'x'.repeat(33) }).success).toBe(false);
  });

  it('accepts #rrggbb or null and lowercases', () => {
    expect(createRoleInput.parse({ name: 'A', color: '#FFaa00' }).color).toBe('#ffaa00');
    expect(createRoleInput.safeParse({ name: 'A', color: 'red' }).success).toBe(false);
    expect(createRoleInput.safeParse({ name: 'A', color: '#fff' }).success).toBe(false);
  });

  it('requires at least one field on update', () => {
    expect(updateRoleInput.safeParse({}).success).toBe(false);
    expect(updateRoleInput.parse({ color: null })).toEqual({ color: null });
  });

  it('rejects duplicated ids on reorder', () => {
    expect(reorderRolesInput.safeParse({ roleIds: ['a', 'a'] }).success).toBe(false);
    expect(reorderRolesInput.safeParse({ roleIds: [] }).success).toBe(false);
  });
});
