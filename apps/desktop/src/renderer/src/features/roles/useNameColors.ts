import { useMemo } from 'react';
import { useMembers } from '../servers/queries';
import { nameColorMap } from './roleColor';
import { useRoles } from './queries';

/** userId para a cor do nome no servidor. */
export function useNameColors(serverId: string): Map<string, string> {
  const { data: members } = useMembers(serverId);
  const { data: roles } = useRoles(serverId);
  return useMemo(() => nameColorMap(members ?? [], roles ?? []), [members, roles]);
}
