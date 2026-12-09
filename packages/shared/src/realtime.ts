import type { ChannelView } from './channels';
import type { MessageView } from './messages';
import type { MemberRoles, RoleView } from './roles';
import type { MemberView, ServerSummary } from './servers';
import type { PublicUser } from './users';

export const TYPING_THROTTLE_MS = 3000;
export const TYPING_TTL_MS = 5000;

export interface ServerToClientEvents {
  'presence:update': (p: { userId: string; online: boolean }) => void;
  'voice:participants': (p: { serverId: string; channelId: string; userIds: string[] }) => void;
  'member:joined': (p: { serverId: string; member: MemberView }) => void;
  'user:updated': (p: { user: PublicUser }) => void;
  'roles:updated': (p: { serverId: string; roles: RoleView[] }) => void;
  'member:roles': (p: { serverId: string } & MemberRoles) => void;
  'server:updated': (p: { server: ServerSummary }) => void;
  'server:deleted': (p: { serverId: string }) => void;
  'channel:created': (p: { channel: ChannelView }) => void;
  'channel:updated': (p: { channel: ChannelView }) => void;
  'channel:deleted': (p: { serverId: string; channelId: string }) => void;
  'message:created': (p: { message: MessageView }) => void;
  'message:updated': (p: { message: MessageView }) => void;
  'message:deleted': (p: { channelId: string; messageId: string }) => void;
  typing: (p: { channelId: string; userId: string }) => void;
}

export interface ClientToServerEvents {
  'typing:start': (p: { channelId: string }) => void;
}
