import type { RoleView } from '@discordia/shared';

/**
 * Separa os cargos do servidor em os que a pessoa tem e os que não tem, os dois na ordem de
 * `roles` (o mais alto primeiro). Ids que não existem mais no servidor são ignorados.
 */
export function splitRoles(
  roleIds: readonly string[],
  roles: readonly RoleView[],
): { has: RoleView[]; lacks: RoleView[] } {
  const owned = new Set(roleIds);
  const has: RoleView[] = [];
  const lacks: RoleView[] = [];
  for (const role of roles) (owned.has(role.id) ? has : lacks).push(role);
  return { has, lacks };
}
