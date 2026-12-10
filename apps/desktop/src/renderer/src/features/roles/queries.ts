import type {
  CreateRoleInput,
  MemberRoles,
  MemberView,
  ReorderRolesInput,
  RoleView,
  UpdateRoleInput,
} from '@discordia/shared';
import {
  type MutationOptions,
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryClient';
import { pruneRoleIds, removeRoleId, setMemberRoles } from '../servers/serverCache';

const json = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

// ---------- aplicar respostas e eventos no cache

/** Grava a lista de cargos e tira dos membros os que não existem mais. */
export function applyRoles(client: QueryClient, serverId: string, roles: RoleView[]): void {
  client.setQueryData<RoleView[]>(qk.roles(serverId), roles);
  const ids = new Set(roles.map((r) => r.id));
  client.setQueryData<MemberView[]>(qk.members(serverId), (list) =>
    list ? pruneRoleIds(list, ids) : list,
  );
}

export function applyMemberRoles(client: QueryClient, serverId: string, m: MemberRoles): void {
  client.setQueryData<MemberView[]>(qk.members(serverId), (list) =>
    list ? setMemberRoles(list, m.userId, m.roleIds) : list,
  );
}

// ---------- queries

/** Cargos do servidor, do mais alto para o mais baixo. */
export function useRoles(serverId: string) {
  return useQuery({
    queryKey: qk.roles(serverId),
    queryFn: () => api.request<RoleView[]>(`/servers/${serverId}/roles`),
    // mantido pelo socket (roles:updated); a reconexão invalida tudo
    staleTime: Infinity,
  });
}

// ---------- mutações

function upsertRole(client: QueryClient, role: RoleView): void {
  client.setQueryData<RoleView[]>(qk.roles(role.serverId), (list) => {
    if (!list) return list;
    const next = list.some((r) => r.id === role.id)
      ? list.map((r) => (r.id === role.id ? role : r))
      : [...list, role];
    return next.sort((a, b) => b.position - a.position);
  });
}

export function useCreateRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ serverId, ...input }: CreateRoleInput & { serverId: string }) =>
      api.request<RoleView>(`/servers/${serverId}/roles`, json('POST', input)),
    onSuccess: (role) => upsertRole(client, role),
  });
}

export function useUpdateRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      serverId,
      roleId,
      ...input
    }: UpdateRoleInput & { serverId: string; roleId: string }) =>
      api.request<RoleView>(`/servers/${serverId}/roles/${roleId}`, json('PATCH', input)),
    onSuccess: (role) => upsertRole(client, role),
  });
}

export function useDeleteRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ serverId, roleId }: { serverId: string; roleId: string }) =>
      api.request<void>(`/servers/${serverId}/roles/${roleId}`, { method: 'DELETE' }),
    onSuccess: (_, { serverId, roleId }) => {
      client.setQueryData<RoleView[]>(qk.roles(serverId), (list) =>
        list?.filter((r) => r.id !== roleId),
      );
      client.setQueryData<MemberView[]>(qk.members(serverId), (list) =>
        list ? removeRoleId(list, roleId) : list,
      );
    },
  });
}

export function useReorderRoles() {
  return useMutation(reorderRolesOptions(useQueryClient()));
}

const REORDER_KEY = ['roles', 'reorder'] as const;

/**
 * Otimista: mostra a nova ordem já. Os pedidos vão um de cada vez, na ordem dos cliques (o
 * `scope`), e só o último a terminar grava a resposta: a de um pedido mais velho mostraria uma
 * ordem já superada. Se falhar, recarrega a lista em vez de voltar a uma cópia, que poderia
 * apagar o que chegou pelo socket enquanto isso.
 */
export function reorderRolesOptions(client: QueryClient) {
  const newerPending = () => client.isMutating({ mutationKey: REORDER_KEY }) > 1;
  return {
    mutationKey: REORDER_KEY,
    scope: { id: 'roles-reorder' },
    mutationFn: ({ serverId, roleIds }: ReorderRolesInput & { serverId: string }) =>
      api.request<RoleView[]>(`/servers/${serverId}/roles/order`, json('PUT', { roleIds })),
    onMutate: async ({ serverId, roleIds }) => {
      await client.cancelQueries({ queryKey: qk.roles(serverId) });
      const previous = client.getQueryData<RoleView[]>(qk.roles(serverId));
      if (!previous) return;
      const byId = new Map(previous.map((r) => [r.id, r]));
      const listed = new Set(roleIds);
      const reordered = roleIds.flatMap((id, index) => {
        const role = byId.get(id);
        return role ? [{ ...role, position: roleIds.length - 1 - index }] : [];
      });
      // cargos em cache que não vieram na lista ficam no fim, em vez de sumir
      const leftovers = previous.filter((r) => !listed.has(r.id));
      client.setQueryData<RoleView[]>(qk.roles(serverId), [...reordered, ...leftovers]);
    },
    onError: (_, { serverId }) => {
      if (!newerPending()) void client.invalidateQueries({ queryKey: qk.roles(serverId) });
    },
    onSuccess: (roles, { serverId }) => {
      if (!newerPending()) applyRoles(client, serverId, roles);
    },
  } satisfies MutationOptions<RoleView[], Error, ReorderRolesInput & { serverId: string }>;
}

type MemberRoleInput = { serverId: string; userId: string; roleId: string };

export function useAssignRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ serverId, userId, roleId }: MemberRoleInput) =>
      api.request<MemberRoles>(`/servers/${serverId}/members/${userId}/roles/${roleId}`, {
        method: 'PUT',
      }),
    onSuccess: (result, { serverId }) => applyMemberRoles(client, serverId, result),
  });
}

export function useUnassignRole() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ serverId, userId, roleId }: MemberRoleInput) =>
      api.request<MemberRoles>(`/servers/${serverId}/members/${userId}/roles/${roleId}`, {
        method: 'DELETE',
      }),
    onSuccess: (result, { serverId }) => applyMemberRoles(client, serverId, result),
  });
}
