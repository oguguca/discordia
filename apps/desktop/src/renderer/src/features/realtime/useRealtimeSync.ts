import type { MemberView, VoiceChannelState } from '@discordia/shared';
import { useQueryClient } from '@tanstack/react-query';
import { qk } from '../../lib/queryClient';
import { useSocketEvent } from '../../lib/socket';
import { sessionStore } from '../auth/sessionStore';
import { applyDeletedMessage, applyEditedMessage, applyNewMessage } from '../messages/queries';
import { applyMemberRoles, applyRoles } from '../roles/queries';
import { typingTracker } from '../messages/typing';
import {
  applyChannel,
  applyServerSummary,
  applyUser,
  forgetChannel,
  forgetServer,
} from '../servers/queries';
import { setPresence, upsertMember } from '../servers/serverCache';
import { CHANNEL_DELETED_NOTICE, SERVER_DELETED_NOTICE, voiceSession } from '../voice/voiceSession';
import { applyVoiceParticipants } from '../voice/voiceStates';

/** Aplica no cache cada evento que chega pelo socket. */
export function useRealtimeSync(): void {
  const client = useQueryClient();

  useSocketEvent('presence:update', ({ userId, online }) => {
    client.setQueriesData<MemberView[]>({ queryKey: ['members'] }, (list) =>
      list ? setPresence(list, userId, online) : list,
    );
  });

  useSocketEvent('member:joined', ({ serverId, member }) => {
    client.setQueryData<MemberView[]>(qk.members(serverId), (list) =>
      list ? upsertMember(list, member) : list,
    );
  });

  useSocketEvent('roles:updated', ({ serverId, roles }) => applyRoles(client, serverId, roles));
  useSocketEvent('member:roles', ({ serverId, userId, roleIds }) =>
    applyMemberRoles(client, serverId, { userId, roleIds }),
  );

  useSocketEvent('user:updated', ({ user }) => {
    applyUser(client, user);
    const current = sessionStore.get().user;
    // o evento traz o PublicUser (sem e-mail): mantém o resto do usuário da sessão
    if (current?.id === user.id) sessionStore.setUser({ ...current, ...user });
  });

  useSocketEvent('server:updated', ({ server }) => applyServerSummary(client, server));
  useSocketEvent('server:deleted', ({ serverId }) => {
    forgetServer(client, serverId);
    if (voiceSession.get().channel?.serverId === serverId) {
      void voiceSession.leave(SERVER_DELETED_NOTICE);
    }
  });

  useSocketEvent('channel:created', ({ channel }) => applyChannel(client, channel));
  useSocketEvent('channel:updated', ({ channel }) => applyChannel(client, channel));
  useSocketEvent('channel:deleted', ({ serverId, channelId }) => {
    forgetChannel(client, serverId, channelId);
    // a API também encerra a sala; quem chegar primeiro (este evento ou o LiveKit) tira a pessoa
    if (voiceSession.get().channel?.id === channelId) {
      void voiceSession.leave(CHANNEL_DELETED_NOTICE);
    }
  });

  useSocketEvent('voice:participants', ({ serverId, channelId, userIds }) =>
    client.setQueryData<VoiceChannelState[]>(qk.voice(serverId), (list) =>
      applyVoiceParticipants(list, { channelId, userIds }),
    ),
  );

  useSocketEvent('message:created', ({ message }) => {
    applyNewMessage(client, message);
    typingTracker.remove(message.channelId, message.authorId);
  });
  useSocketEvent('message:updated', ({ message }) => applyEditedMessage(client, message));
  useSocketEvent('message:deleted', ({ channelId, messageId }) =>
    applyDeletedMessage(client, channelId, messageId),
  );

  useSocketEvent('typing', ({ channelId, userId }) => typingTracker.add(channelId, userId));
}
