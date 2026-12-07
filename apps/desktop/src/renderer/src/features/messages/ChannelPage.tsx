import type { ChannelView } from '@discordia/shared';
import { Hash } from 'lucide-react';
import { Navigate, useParams } from 'react-router';
import { useServer } from '../servers/queries';

/** `/servers/:serverId/channels/:channelId`. Canal apagado enquanto aberto: volta ao servidor. */
export function ChannelPage() {
  const { serverId = '', channelId = '' } = useParams();
  const server = useServer(serverId);

  if (!server.data) return null;
  const channel = server.data.channels.find((c) => c.id === channelId && c.type === 'TEXT');
  if (!channel) return <Navigate to={`/servers/${serverId}`} replace />;

  return <TextChannel key={channel.id} channel={channel} />;
}

function TextChannel({ channel }: { channel: ChannelView }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-night-950/60 px-4">
        <Hash size={20} aria-hidden className="text-chalk-500" />
        <h1 className="truncate font-display text-[17px] font-semibold tracking-tight">
          {channel.name}
        </h1>
      </header>
    </div>
  );
}
