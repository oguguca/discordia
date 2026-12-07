import { type ChannelView, DEAFENED_ATTRIBUTE, type VoiceTokenResponse } from '@discordia/shared';
import { DisconnectReason, type LocalAudioTrack, Room, RoomEvent, Track } from 'livekit-client';
import { useSyncExternalStore } from 'react';
import { api } from '../../lib/api';
import { errorMessage } from '../../lib/apiClient';
import { loadDevicePrefs, saveDevicePrefs } from './devicePrefs';
import { createVoiceProcessor } from './noiseFilter';
import {
  loadNoiseSettings,
  type NoiseSettings,
  processorName,
  saveNoiseSettings,
} from './noiseSettings';
import {
  initialControls,
  toggleDeafen as nextDeafen,
  toggleMute as nextMute,
  type VoiceControls,
} from './voiceControls';

export type VoiceStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

export interface VoiceSessionState {
  status: VoiceStatus;
  channel: { id: string; serverId: string; name: string } | null;
  /** O `Room` conectado (só a partir de `connected`); é ele que o `AppLayout` toca. */
  room: Room | null;
  controls: VoiceControls;
  /** false: o microfone falhou (sem dispositivo ou sem permissão). */
  micAvailable: boolean;
  /** Aviso para mostrar ao usuário. */
  notice: string | null;
  /** Supressão de ruído e sensibilidade de entrada. */
  noise: NoiseSettings;
}

const JOIN_FAILED = 'Não foi possível entrar no canal de voz.';
const MIC_FAILED_ON_JOIN = 'Não foi possível usar o microfone. Você entrou mutado.';
const MIC_FAILED = 'Não foi possível usar o microfone.';
const SHORTCUT_TAKEN = 'O atalho de mutar está em uso por outro programa.';
/** Canal de voz apagado com o usuário dentro. */
export const CHANNEL_DELETED_NOTICE = 'O canal de voz foi apagado.';
/** Servidor apagado com o usuário numa chamada dele. */
export const SERVER_DELETED_NOTICE = 'O servidor foi apagado.';

const idleState: VoiceSessionState = {
  status: 'idle',
  channel: null,
  room: null,
  controls: initialControls,
  micAvailable: true,
  notice: null,
  noise: loadNoiseSettings(localStorage),
};

let state = idleState;
const listeners = new Set<() => void>();

function set(patch: Partial<VoiceSessionState>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

/** Cada entrada ganha um número; quem ficou para trás (saiu, trocou de canal) para. */
let attempt = 0;
/** O `Room` da tentativa atual, já durante a conexão (o `state.room` só vem depois). */
let activeRoom: Room | null = null;
let shortcutActive = false;
let unsubscribeToggle: (() => void) | null = null;
/** Liga e desliga o microfone uma operação por vez. */
let micWork: Promise<void> = Promise.resolve();

function disconnectNotice(reason: DisconnectReason | undefined): string {
  if (reason === DisconnectReason.ROOM_DELETED) return CHANNEL_DELETED_NOTICE;
  if (reason === DisconnectReason.DUPLICATE_IDENTITY) {
    return 'Você entrou neste canal em outro lugar.';
  }
  return 'Você caiu do canal de voz.';
}

/** Deixa o microfone como os controles mandam (o estado é lido na hora de executar). */
function syncMic(room: Room, failNotice: string): Promise<void> {
  micWork = micWork
    .then(async () => {
      if (state.room !== room) return;
      const enable = !state.controls.micMuted;
      if (room.localParticipant.isMicrophoneEnabled === enable) return;
      try {
        await room.localParticipant.setMicrophoneEnabled(enable);
        if (enable && !state.micAvailable && state.room === room) set({ micAvailable: true });
      } catch {
        if (state.room !== room) return;
        set({
          micAvailable: false,
          controls: { ...state.controls, micMuted: true },
          notice: failNotice,
        });
      }
    })
    .catch(() => {});
  return micWork;
}

/** Ensurdecer: silencia aqui todo o áudio remoto e avisa os outros pelo atributo. */
function syncDeafen(room: Room): void {
  const { deafened } = state.controls;
  for (const participant of room.remoteParticipants.values()) {
    participant.setVolume(deafened ? 0 : 1);
  }
  room.localParticipant
    .setAttributes({ [DEAFENED_ATTRIBUTE]: deafened ? '1' : '' })
    .catch((err: unknown) => console.warn('Não foi possível publicar o ensurdecer', err));
}

function updateControls(next: VoiceControls): void {
  if (state.status === 'idle') return;
  const previous = state.controls;
  set({ controls: next });
  // conectando: o join aplica os controles quando o Room conectar
  const room = state.room;
  if (!room) return;
  if (next.deafened !== previous.deafened) syncDeafen(room);
  if (next.micMuted !== previous.micMuted) void syncMic(room, MIC_FAILED);
}

/** A URL do token precisa estar no CSP; o main guardou a dela ao abrir a janela. */
async function isLivekitUrlAllowed(url: string): Promise<boolean> {
  const { livekitUrl } = await window.discordia.config.get();
  return livekitUrl !== null && new URL(livekitUrl).origin === new URL(url).origin;
}

let filterWork: Promise<void> = Promise.resolve();

/**
 * Liga ou desliga o filtro de ruído do Chromium na faixa e nas próximas publicações. O
 * Chromium só relê a opção ao reabrir o microfone, então a faixa é reaberta (o processador
 * reinicia sozinho). Mutada, ela reabre ao desmutar. O estado vem das restrições da faixa,
 * pois `mediaStreamTrack` devolve a faixa já processada.
 */
async function setBrowserNoiseSuppression(room: Room, track: LocalAudioTrack, on: boolean) {
  room.options.audioCaptureDefaults = {
    ...room.options.audioCaptureDefaults,
    noiseSuppression: on,
  };
  if (track.constraints.noiseSuppression === on) return;
  await track.applyConstraints({ noiseSuppression: on });
  if (!track.isMuted) await track.restartTrack();
}

/** Aplica `state.noise` na faixa do microfone (processador + filtro do Chromium). */
function applyNoiseFilter(room: Room): Promise<void> {
  filterWork = filterWork
    .then(async () => {
      if (state.room !== room) return;
      const track = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
      if (!track) return;
      // com um modelo ligado, o filtro do Chromium só abafa a voz
      try {
        await setBrowserNoiseSuppression(room, track, !state.noise.enabled);
      } catch {
        // sem o ajuste o microfone segue como está
      }
      if (state.room !== room) return;
      const wanted = processorName(state.noise);
      if (wanted === (track.getProcessor()?.name ?? null)) return;
      try {
        if (wanted) {
          await track.setProcessor(createVoiceProcessor(state.noise, () => applyNoiseFilter(room)));
        } else {
          await track.stopProcessor();
        }
      } catch (err) {
        if (state.room !== room) return;
        console.error('Falha ao aplicar a supressão de ruído', err);
        // sem o processador, o filtro do navegador volta a ser a única proteção
        if (wanted && !track.getProcessor()) {
          await setBrowserNoiseSuppression(room, track, true).catch(() => {});
        }
      }
    })
    .catch(() => {});
  return filterWork;
}

function updateNoise(patch: Partial<NoiseSettings>): void {
  const noise = { ...state.noise, ...patch };
  if (noise.gateDb !== null) noise.lastGateDb = noise.gateDb;
  saveNoiseSettings(localStorage, noise);
  set({ noise });
  // o slider dispara a cada passo: só recria o processador quando para de mexer
  clearTimeout(noiseTimer);
  noiseTimer = setTimeout(() => {
    if (state.room) void applyNoiseFilter(state.room);
  }, 250);
}

let noiseTimer: ReturnType<typeof setTimeout> | undefined;

function listenToRoom(room: Room, isCurrent: () => boolean): void {
  room
    .on(RoomEvent.Reconnecting, () => {
      if (isCurrent()) set({ status: 'reconnecting' });
    })
    .on(RoomEvent.Reconnected, () => {
      if (!isCurrent()) return;
      set({ status: 'connected' });
      // numa reconexão completa o LiveKit republica as faixas, mas não os atributos
      if (state.controls.deafened) syncDeafen(room);
    })
    .on(RoomEvent.Disconnected, (reason) => {
      // durante a conexão, quem trata a falha é o próprio join
      if (!isCurrent() || state.status === 'connecting') return;
      void leave(reason === DisconnectReason.CLIENT_INITIATED ? null : disconnectNotice(reason));
    })
    .on(RoomEvent.LocalTrackPublished, () => {
      if (isCurrent()) void applyNoiseFilter(room);
    })
    .on(RoomEvent.ParticipantConnected, (participant) => {
      // quem chega depois também fica mudo para quem está ensurdecido
      if (isCurrent() && state.controls.deafened) participant.setVolume(0);
    });
}

function ensureToggleListener(): void {
  unsubscribeToggle ??= window.discordia.voice.onToggleMute(() => {
    if (state.room) updateControls(nextMute(state.controls));
  });
}

/**
 * Solta a chamada atual (o atalho na hora; a sala o chamador fecha) e devolve a sala.
 * Quem chama já trocou de tentativa, então os eventos dela passam a ser ignorados.
 */
function releaseCall(): Room | null {
  // a mudança de ruído ainda pendente era para a sala que está saindo
  clearTimeout(noiseTimer);
  const room = activeRoom;
  activeRoom = null;
  if (shortcutActive) {
    shortcutActive = false;
    void window.discordia.voice.setShortcutActive(false);
  }
  return room;
}

/**
 * Sai da chamada (se houver) e volta a `idle`, com um aviso opcional. Também é como a
 * sessão termina quando o LiveKit derruba a conexão.
 */
async function leave(notice: string | null = null): Promise<void> {
  attempt++;
  const room = releaseCall();
  set({ ...idleState, notice, noise: state.noise });
  await room?.dispose();
}

async function join(channel: ChannelView): Promise<void> {
  if (state.channel?.id === channel.id) return;
  // trocar de canal mantém mutar e ensurdecer; uma chamada nova começa com tudo ligado
  const controls = state.channel ? state.controls : initialControls;

  // assume a tentativa e o canal novo antes de esperar a sala antiga fechar: enquanto ela
  // fecha, um segundo clique, outro canal ou o logout já veem esta entrada
  const current = ++attempt;
  const isCurrent = () => current === attempt;
  const previous = releaseCall();
  set({
    ...idleState,
    noise: state.noise,
    status: 'connecting',
    channel: { id: channel.id, serverId: channel.serverId, name: channel.name },
    controls,
  });

  let room: Room | null = null;
  /** Ficou para trás: fecha a sala que esta tentativa abriu (se abriu). */
  const abandon = () => {
    if (room) void room.dispose();
  };

  try {
    await previous?.dispose();
    if (!isCurrent()) return;

    const { token, url } = await api.request<VoiceTokenResponse>(`/voice/${channel.id}/token`, {
      method: 'POST',
    });
    if (!isCurrent()) return;

    if (!(await isLivekitUrlAllowed(url))) {
      // o servidor de voz mudou desde que a janela abriu: o main busca de novo e, se mudou
      // mesmo, a página recarrega com o CSP novo
      const { changed } = await window.discordia.config.syncVoiceUrl();
      // recarrega mesmo se a tentativa foi superada: o main já guardou a URL nova, e sem o
      // reload o CSP da página continuaria com a antiga
      if (changed) {
        window.location.reload();
        return;
      }
      if (!isCurrent()) return;
      throw new Error('URL do LiveKit fora do CSP');
    }
    if (!isCurrent()) return;

    const prefs = loadDevicePrefs(localStorage);
    room = new Room({
      adaptiveStream: true,
      dynacast: true,
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: !state.noise.enabled,
        autoGainControl: true,
        deviceId: prefs.inputId ?? undefined,
      },
      audioOutput: { deviceId: prefs.outputId ?? undefined },
      // 64 kbps (o padrão do LiveKit é menor) e RED contra perda de pacote
      publishDefaults: { audioPreset: { maxBitrate: 64_000 }, red: true, dtx: true },
    });
    activeRoom = room;
    listenToRoom(room, isCurrent);
    await room.connect(url, token);
    if (!isCurrent()) return abandon();

    set({ status: 'connected', room });
    ensureToggleListener();
    if (state.controls.deafened) syncDeafen(room);
    await syncMic(room, MIC_FAILED_ON_JOIN);
    if (!isCurrent()) return abandon();

    shortcutActive = true;
    const registered = await window.discordia.voice.setShortcutActive(true);
    // o aviso do microfone, se houver, é mais importante
    if (!registered && isCurrent() && state.notice === null) set({ notice: SHORTCUT_TAKEN });
  } catch (err) {
    if (!isCurrent()) return abandon();
    await leave(errorMessage(err, JOIN_FAILED));
  }
}

/** Troca o dispositivo na chamada (se houver) e guarda a escolha neste PC. */
async function switchDevice(kind: 'audioinput' | 'audiooutput', deviceId: string | null) {
  const room = state.room;
  if (room && !(await room.switchActiveDevice(kind, deviceId ?? 'default'))) {
    throw new Error(`Não foi possível trocar o dispositivo (${kind})`);
  }
  const prefs = loadDevicePrefs(localStorage);
  saveDevicePrefs(
    localStorage,
    kind === 'audioinput' ? { ...prefs, inputId: deviceId } : { ...prefs, outputId: deviceId },
  );
}

/** Store de módulo (fora do React): a chamada sobrevive à troca de rota. */
export const voiceSession = {
  get: (): VoiceSessionState => state,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  join,
  leave,
  toggleMute: () => updateControls(nextMute(state.controls)),
  toggleDeafen: () => updateControls(nextDeafen(state.controls)),
  setInputDevice: (deviceId: string | null) => switchDevice('audioinput', deviceId),
  setOutputDevice: (deviceId: string | null) => switchDevice('audiooutput', deviceId),
  dismissNotice: () => set({ notice: null }),
  toggleNoiseFilter: () => updateNoise({ enabled: !state.noise.enabled }),
  updateNoise,
};

export function useVoiceSession(): VoiceSessionState {
  return useSyncExternalStore(voiceSession.subscribe, voiceSession.get);
}
