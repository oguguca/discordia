import type {
  AuthUser,
  ChannelView,
  CreateChannelInput,
  CreateInviteInput,
  CreateServerInput,
  InviteView,
  MemberView,
  PublicUser,
  ServerDetail,
  ServerSummary,
  UpdateChannelInput,
  UpdateProfileInput,
  UpdateServerInput,
} from '@discordia/shared';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryClient';
import { sessionStore } from '../auth/sessionStore';
import { removeChannel, sortMembers, updateUser, upsertChannel } from './serverCache';

const json = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

// ---------- aplicar respostas e eventos no cache (usado também pelo useRealtimeSync)

/** Servidor criado ou em que acabou de entrar. */
export function addServer(client: QueryClient, detail: ServerDetail): void {
  const summary: ServerSummary = {
    id: detail.id,
    name: detail.name,
    ownerId: detail.ownerId,
    iconUrl: detail.iconUrl,
  };
  client.setQueryData<ServerSummary[]>(qk.servers, (list) => {
    if (!list) return list;
    return list.some((s) => s.id === detail.id) ? list : [...list, summary];
  });
  client.setQueryData(qk.server(detail.id), detail);
}

export function applyServerSummary(client: QueryClient, server: ServerSummary): void {
  client.setQueryData<ServerSummary[]>(qk.servers, (list) =>
    list?.map((s) => (s.id === server.id ? server : s)),
  );
  client.setQueryData<ServerDetail>(qk.server(server.id), (d) => d && { ...d, ...server });
}

/** Servidor apagado: some da lista, junto com tudo o que estava em cache dele. */
export function forgetServer(client: QueryClient, serverId: string): void {
  const detail = client.getQueryData<ServerDetail>(qk.server(serverId));
  client.setQueryData<ServerSummary[]>(qk.servers, (list) =>
    list?.filter((s) => s.id !== serverId),
  );
  client.removeQueries({ queryKey: qk.server(serverId) });
  client.removeQueries({ queryKey: qk.members(serverId) });
  client.removeQueries({ queryKey: qk.roles(serverId) });
  for (const channel of detail?.channels ?? []) {
    client.removeQueries({ queryKey: qk.messages(channel.id) });
  }
}

export function applyChannel(client: QueryClient, channel: ChannelView): void {
  client.setQueryData<ServerDetail>(
    qk.server(channel.serverId),
    (d) => d && upsertChannel(d, channel),
  );
}

export function forgetChannel(client: QueryClient, serverId: string, channelId: string): void {
  client.setQueryData<ServerDetail>(qk.server(serverId), (d) => d && removeChannel(d, channelId));
  client.removeQueries({ queryKey: qk.messages(channelId) });
}

/** Nome ou foto de alguém mudou: atualiza em todas as listas de membros. */
export function applyUser(client: QueryClient, user: PublicUser): void {
  client.setQueriesData<MemberView[]>({ queryKey: ['members'] }, (list) =>
    list ? updateUser(list, user) : list,
  );
}

function applyOwnProfile(client: QueryClient, user: AuthUser): void {
  sessionStore.setUser(user);
  applyUser(client, {
    id: user.id,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    bannerUrl: user.bannerUrl,
  });
}

// ---------- queries

export function useServers() {
  return useQuery({
    queryKey: qk.servers,
    queryFn: () => api.request<ServerSummary[]>('/servers'),
  });
}

export function useServer(id: string) {
  return useQuery({
    queryKey: qk.server(id),
    queryFn: () => api.request<ServerDetail>(`/servers/${id}`),
  });
}

/** Membros já em ordem: online primeiro, depois por nome. */
export function useMembers(serverId: string) {
  return useQuery({
    queryKey: qk.members(serverId),
    queryFn: () => api.request<MemberView[]>(`/servers/${serverId}/members`),
    select: sortMembers,
    // o socket mantém a lista em dia e a reconexão invalida tudo; sem isso cada observador novo
    // (gatilho de perfil, linha de voz) refaz a busca e pode desfazer um cargo recém-dado
    staleTime: Infinity,
  });
}

// ---------- mutações

export function useCreateServer() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateServerInput) =>
      api.request<ServerDetail>('/servers', json('POST', input)),
    onSuccess: (detail) => addServer(client, detail),
  });
}

export function useJoinServer() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) =>
      api.request<ServerDetail>(`/invites/${encodeURIComponent(code)}/join`, { method: 'POST' }),
    onSuccess: (detail) => addServer(client, detail),
  });
}

export function useUpdateServer() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ serverId, ...input }: UpdateServerInput & { serverId: string }) =>
      api.request<ServerSummary>(`/servers/${serverId}`, json('PATCH', input)),
    onSuccess: (server) => applyServerSummary(client, server),
  });
}

export function useDeleteServer() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (serverId: string) =>
      api.request<void>(`/servers/${serverId}`, { method: 'DELETE' }),
    onSuccess: (_, serverId) => forgetServer(client, serverId),
  });
}

export function useCreateInvite() {
  return useMutation({
    mutationFn: ({ serverId, ...input }: CreateInviteInput & { serverId: string }) =>
      api.request<InviteView>(`/servers/${serverId}/invites`, json('POST', input)),
  });
}

export function useCreateChannel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ serverId, ...input }: CreateChannelInput & { serverId: string }) =>
      api.request<ChannelView>(`/servers/${serverId}/channels`, json('POST', input)),
    onSuccess: (channel) => applyChannel(client, channel),
  });
}

export function useUpdateChannel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ channelId, ...input }: UpdateChannelInput & { channelId: string }) =>
      api.request<ChannelView>(`/channels/${channelId}`, json('PATCH', input)),
    onSuccess: (channel) => applyChannel(client, channel),
  });
}

export function useDeleteChannel() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ channelId }: { serverId: string; channelId: string }) =>
      api.request<void>(`/channels/${channelId}`, { method: 'DELETE' }),
    onSuccess: (_, { serverId, channelId }) => forgetChannel(client, serverId, channelId),
  });
}

export function useUpdateProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) =>
      api.request<AuthUser>('/users/me', json('PATCH', input)),
    onSuccess: (user) => applyOwnProfile(client, user),
  });
}

/** Imagem: o arquivo vai como corpo binário, com o tipo dele no `Content-Type`. */
function putImage<T>(path: string, file: Blob): Promise<T> {
  return api.request<T>(path, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type },
  });
}

export function useUploadAvatar() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (file: Blob) => putImage<AuthUser>('/users/me/avatar', file),
    onSuccess: (user) => applyOwnProfile(client, user),
  });
}

export function useUploadBanner() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (file: Blob) => putImage<AuthUser>('/users/me/banner', file),
    onSuccess: (user) => applyOwnProfile(client, user),
  });
}

export function useRemoveBanner() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.request<AuthUser>('/users/me/banner', { method: 'DELETE' }),
    onSuccess: (user) => applyOwnProfile(client, user),
  });
}

export function useUploadServerIcon() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ serverId, file }: { serverId: string; file: Blob }) =>
      putImage<ServerSummary>(`/servers/${serverId}/icon`, file),
    onSuccess: (server) => applyServerSummary(client, server),
  });
}

export function useRemoveServerIcon() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (serverId: string) =>
      api.request<ServerSummary>(`/servers/${serverId}/icon`, { method: 'DELETE' }),
    onSuccess: (server) => applyServerSummary(client, server),
  });
}
