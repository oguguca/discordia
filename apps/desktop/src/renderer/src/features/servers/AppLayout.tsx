import { RoomAudioRenderer, RoomContext } from '@livekit/components-react';
import { useEffect } from 'react';
import { Navigate, Outlet, useParams } from 'react-router';
import { connectSocket } from '../../lib/socket';
import { ChannelList } from '../channels/ChannelList';
import { UserPanel } from '../profile/UserPanel';
import { useRealtimeSync } from '../realtime/useRealtimeSync';
import { VoiceNotice, VoicePanel } from '../voice/VoicePanel';
import { useVoiceSession } from '../voice/voiceSession';
import { MemberList } from './MemberList';
import { useServers } from './queries';
import { ServerRail } from './ServerRail';

/**
 * Casca do app logado: servidores | canais e usuário | conteúdo | membros. Abre o socket e
 * mantém o cache em dia com os eventos. É também onde o áudio da chamada toca: sempre na
 * janela principal, a mesma que vai capturar a tela (sem eco, como o spike exige).
 */
export function AppLayout() {
  useEffect(() => {
    connectSocket();
  }, []);
  useRealtimeSync();
  const voice = useVoiceSession();

  const { serverId } = useParams();
  const servers = useServers();
  const known = servers.data?.some((s) => s.id === serverId) ?? false;

  // servidor apagado (ou de que não é mais membro) enquanto aberto
  if (servers.data && serverId && !known) return <Navigate to="/" replace />;

  const activeServerId = serverId && known ? serverId : undefined;

  return (
    // o Provider fica sempre montado: trocar a raiz ao entrar na chamada remontaria a tela toda
    <RoomContext.Provider value={voice.room ?? undefined}>
      {voice.room && <RoomAudioRenderer />}
      <div className="flex h-full">
        <ServerRail servers={servers.data ?? []} />
        <div className="flex w-60 shrink-0 flex-col bg-night-850">
          {activeServerId ? (
            <ChannelList key={activeServerId} serverId={activeServerId} />
          ) : (
            <div className="flex-1 px-5 pt-5">
              <p
                aria-hidden
                className="font-display text-2xl leading-none font-bold tracking-[-0.04em] text-chalk-300"
              >
                Discordia
              </p>
            </div>
          )}
          <VoiceNotice notice={voice.notice} />
          {voice.channel && <VoicePanel channel={voice.channel} />}
          <UserPanel />
        </div>
        <main className="flex min-w-0 flex-1 flex-col bg-night-900">
          {servers.isError && !servers.data ? (
            <LoadError onRetry={() => void servers.refetch()} />
          ) : (
            servers.data && (!serverId || known) && <Outlet />
          )}
        </main>
        {activeServerId && <MemberList key={activeServerId} serverId={activeServerId} />}
      </div>
    </RoomContext.Provider>
  );
}

function LoadError({ onRetry }: { onRetry(): void }) {
  return (
    <div className="flex h-full items-center justify-center p-10">
      <div className="max-w-sm">
        <p role="alert" className="text-chalk-300">
          Não foi possível carregar os seus servidores. Confira a conexão e tente de novo.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-md bg-night-700 px-4 py-2 font-medium text-chalk-100 hover:bg-night-600"
        >
          Tentar de novo
        </button>
      </div>
    </div>
  );
}
