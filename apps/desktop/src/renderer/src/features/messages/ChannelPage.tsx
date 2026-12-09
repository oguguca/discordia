import type { ChannelView } from '@discordia/shared';
import { Hash } from 'lucide-react';
import { useMemo } from 'react';
import { Navigate, useParams } from 'react-router';
import { useSession } from '../auth/sessionStore';
import { useNameColors } from '../roles/useNameColors';
import { useMembers, useServer } from '../servers/queries';
import { Composer } from './Composer';
import { MessageList } from './MessageList';
import { TypingIndicator } from './TypingIndicator';

/** `/servers/:serverId/channels/:channelId`. Canal apagado enquanto aberto: volta ao servidor. */
export function ChannelPage() {
  const { serverId = '', channelId = '' } = useParams();
  const server = useServer(serverId);

  if (!server.data) return null;
  const channel = server.data.channels.find((c) => c.id === channelId && c.type === 'TEXT');
  if (!channel) return <Navigate to={`/servers/${serverId}`} replace />;

  // cada canal começa do zero (edição aberta, texto digitado, contador de "digitando")
  return <TextChannel key={channel.id} channel={channel} />;
}

function TextChannel({ channel }: { channel: ChannelView }) {
  const { user } = useSession();
  const members = useMembers(channel.serverId);
  const nameColors = useNameColors(channel.serverId);
  // nome e avatar de cada autor; quem saiu do servidor não está aqui
  const authors = useMemo(
    () => members.data && new Map(members.data.map((m) => [m.user.id, m.user])),
    [members.data],
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-night-950/60 px-4">
        <Hash size={20} aria-hidden className="text-chalk-500" />
        <h1 className="truncate font-display text-[17px] font-semibold tracking-tight">
          {channel.name}
        </h1>
      </header>
      {authors ? (
        <MessageList
          channel={channel}
          authors={authors}
          nameColors={nameColors}
          currentUserId={user?.id}
        />
      ) : (
        <div className="flex-1" />
      )}
      <Composer channel={channel} />
      <TypingIndicator channelId={channel.id} authors={authors} />
    </div>
  );
}
