import type { ChannelView, MemberView, PublicUser, ServerDetail } from '@discordia/shared';

/** Funções puras que aplicam respostas e eventos ao cache de membros e de servidores. */

export function upsertMember(list: MemberView[], m: MemberView): MemberView[] {
  const exists = list.some((x) => x.user.id === m.user.id);
  return exists ? list.map((x) => (x.user.id === m.user.id ? m : x)) : [...list, m];
}

export function setPresence(list: MemberView[], userId: string, online: boolean): MemberView[] {
  return list.map((m) => (m.user.id === userId && m.online !== online ? { ...m, online } : m));
}

export function updateUser(list: MemberView[], user: PublicUser): MemberView[] {
  return list.map((m) => (m.user.id === user.id ? { ...m, user } : m));
}

/** Online primeiro, depois por nome (ordem do português). */
export function sortMembers(list: MemberView[]): MemberView[] {
  return [...list].sort(
    (a, b) =>
      Number(b.online) - Number(a.online) ||
      a.user.displayName.localeCompare(b.user.displayName, 'pt-BR'),
  );
}

const typeOrder: Record<ChannelView['type'], number> = { TEXT: 0, VOICE: 1 };

export function upsertChannel(detail: ServerDetail, ch: ChannelView): ServerDetail {
  const exists = detail.channels.some((c) => c.id === ch.id);
  const channels = exists
    ? detail.channels.map((c) => (c.id === ch.id ? ch : c))
    : [...detail.channels, ch];
  // mesma ordem da API (tipo e posição); o sort é estável para empates
  channels.sort((a, b) => typeOrder[a.type] - typeOrder[b.type] || a.position - b.position);
  return { ...detail, channels };
}

export function removeChannel(detail: ServerDetail, channelId: string): ServerDetail {
  return { ...detail, channels: detail.channels.filter((c) => c.id !== channelId) };
}

export function setMemberRoles(
  list: MemberView[],
  userId: string,
  roleIds: string[],
): MemberView[] {
  return list.map((m) => (m.user.id === userId ? { ...m, roleIds } : m));
}

/** Tira dos membros os cargos que não existem mais. Só recria quem mudou. */
export function pruneRoleIds(list: MemberView[], existing: ReadonlySet<string>): MemberView[] {
  return list.map((m) =>
    m.roleIds.every((id) => existing.has(id))
      ? m
      : { ...m, roleIds: m.roleIds.filter((id) => existing.has(id)) },
  );
}

/** Tira um cargo apagado dos membros. Só recria quem o tinha. */
export function removeRoleId(list: MemberView[], roleId: string): MemberView[] {
  return list.map((m) =>
    m.roleIds.includes(roleId) ? { ...m, roleIds: m.roleIds.filter((id) => id !== roleId) } : m,
  );
}
