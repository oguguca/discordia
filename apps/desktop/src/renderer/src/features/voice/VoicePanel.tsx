import {
  AudioLines,
  Headphones,
  HeadphoneOff,
  Mic,
  MicOff,
  PhoneOff,
  Settings,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '../../components/IconButton';
import { useServer } from '../servers/queries';
import { VoiceSettingsDialog } from './VoiceSettingsDialog';
import {
  type VoiceSessionState,
  type VoiceStatus,
  useVoiceSession,
  voiceSession,
} from './voiceSession';

const STATUS_TEXT: Record<Exclude<VoiceStatus, 'idle'>, string> = {
  connecting: 'Conectando…',
  connected: 'Voz conectada',
  reconnecting: 'Reconectando…',
};

/** Acima do painel do usuário durante a chamada: status, canal e os controles de voz. */
export function VoicePanel({ channel }: { channel: NonNullable<VoiceSessionState['channel']> }) {
  const { status, controls, noise } = useVoiceSession();
  const noiseFilter = noise.enabled;
  const server = useServer(channel.serverId);
  const [settingsOpen, setSettingsOpen] = useState(false);
  if (status === 'idle') return null;

  // nome atual (o canal pode ter sido renomeado durante a chamada)
  const channelName = server.data?.channels.find((c) => c.id === channel.id)?.name ?? channel.name;
  const place = server.data ? `${channelName} / ${server.data.name}` : channelName;
  const toggled = 'text-coral-400 hover:text-coral-400';

  return (
    <section
      aria-label="Chamada de voz"
      className="border-t border-night-950/60 bg-night-900/70 px-3 pt-2.5 pb-2"
    >
      <p
        aria-live="polite"
        className={`text-sm font-semibold ${status === 'connected' ? 'text-mint-400' : 'text-marigold-400'}`}
      >
        {STATUS_TEXT[status]}
      </p>
      <p title={place} className="truncate text-xs text-chalk-500">
        {place}
      </p>
      <div className="mt-1.5 flex items-center gap-0.5">
        <IconButton
          label="Mutar"
          title={controls.micMuted ? 'Desmutar' : 'Mutar'}
          aria-pressed={controls.micMuted}
          onClick={voiceSession.toggleMute}
          className={controls.micMuted ? toggled : ''}
        >
          {controls.micMuted ? <MicOff size={18} aria-hidden /> : <Mic size={18} aria-hidden />}
        </IconButton>
        <IconButton
          label="Ensurdecer"
          title={controls.deafened ? 'Desensurdecer' : 'Ensurdecer'}
          aria-pressed={controls.deafened}
          onClick={voiceSession.toggleDeafen}
          className={controls.deafened ? toggled : ''}
        >
          {controls.deafened ? (
            <HeadphoneOff size={18} aria-hidden />
          ) : (
            <Headphones size={18} aria-hidden />
          )}
        </IconButton>
        {/* liga e desliga a supressão de ruído */}
        <IconButton
          label="Supressão de ruído"
          title={noiseFilter ? 'Supressão de ruído: ligada' : 'Supressão de ruído: desligada'}
          aria-pressed={noiseFilter}
          onClick={voiceSession.toggleNoiseFilter}
          className={noiseFilter ? 'text-mint-400 hover:text-mint-400' : ''}
        >
          <AudioLines size={18} aria-hidden />
        </IconButton>
        <IconButton label="Configurações de voz" onClick={() => setSettingsOpen(true)}>
          <Settings size={18} aria-hidden />
        </IconButton>
        <IconButton
          label="Desconectar"
          onClick={() => void voiceSession.leave()}
          className="ml-auto hover:text-coral-400"
        >
          <PhoneOff size={18} aria-hidden />
        </IconButton>
      </div>
      <VoiceSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </section>
  );
}

/**
 * Avisos da voz (queda, canal apagado, microfone). A região `status` fica sempre montada para
 * o leitor de tela anunciar o aviso quando ele aparece.
 */
export function VoiceNotice({ notice }: { notice: string | null }) {
  return (
    <div role="status">
      {notice && (
        <div className="flex items-start gap-2 border-t border-night-950/60 bg-night-800 py-2 pr-2 pl-3">
          <p className="min-w-0 flex-1 text-sm text-chalk-100">{notice}</p>
          <IconButton label="Fechar aviso" onClick={voiceSession.dismissNotice} className="size-6">
            <X size={14} aria-hidden />
          </IconButton>
        </div>
      )}
    </div>
  );
}
