import type { ChannelView } from '@discordia/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Corridas do `join` enquanto a sala antiga ainda está fechando. O `Room` do LiveKit é
 * trocado por um falso em que o teste controla quando o `dispose` termina (o de verdade espera
 * o LiveKit fechar a conexão).
 */
const lk = vi.hoisted(() => {
  const rooms: FakeRoom[] = [];

  class FakeRoom {
    connected = false;
    disposed = false;
    disposeGate: Promise<void> = Promise.resolve();
    remoteParticipants = new Map<string, never>();
    handlers = new Map<string, () => void>();
    attributes: Record<string, string>[] = [];
    micTrack = {
      processor: undefined as { name: string } | undefined,
      noiseSuppression: false,
      mediaStreamTrack: {
        getSettings: () => ({ noiseSuppression: this.micTrack.noiseSuppression }),
      },
      applyConstraints: vi.fn(async (c: { noiseSuppression: boolean }) => {
        this.micTrack.noiseSuppression = c.noiseSuppression;
      }),
      getProcessor: () => this.micTrack.processor,
      setProcessor: vi.fn(async (processor: { name: string }) => {
        this.micTrack.processor = processor;
      }),
      stopProcessor: vi.fn(async () => {
        this.micTrack.processor = undefined;
      }),
    };
    localParticipant = {
      isMicrophoneEnabled: false,
      getTrackPublication: () => ({ audioTrack: this.micTrack }),
      setMicrophoneEnabled: async (enabled: boolean) => {
        this.localParticipant.isMicrophoneEnabled = enabled;
      },
      setAttributes: async (attrs: Record<string, string>) => {
        this.attributes.push(attrs);
      },
    };

    constructor() {
      rooms.push(this);
    }

    on(event: string, handler: () => void): this {
      this.handlers.set(event, handler);
      return this;
    }

    async connect(): Promise<void> {
      this.connected = true;
    }

    async dispose(): Promise<void> {
      this.disposed = true;
      await this.disposeGate;
    }
  }

  return { FakeRoom, rooms, request: vi.fn() };
});

vi.mock('livekit-client', () => ({
  Room: lk.FakeRoom,
  RoomEvent: {
    Reconnecting: 'reconnecting',
    Reconnected: 'reconnected',
    Disconnected: 'disconnected',
    ParticipantConnected: 'participantConnected',
    LocalTrackPublished: 'localTrackPublished',
  },
  Track: { Source: { Microphone: 'microphone' } },
  DisconnectReason: { CLIENT_INITIATED: 1, DUPLICATE_IDENTITY: 2, ROOM_DELETED: 5 },
}));

vi.mock('./noiseFilter', async () => {
  const { processorName } = await import('./noiseSettings');
  return {
    createVoiceProcessor: (settings: Parameters<typeof processorName>[0]) => ({
      name: processorName(settings),
    }),
  };
});

vi.mock('../../lib/api', () => ({ api: { request: lk.request } }));

const LIVEKIT_URL = 'ws://localhost:7880';

function voiceChannel(id: string): ChannelView {
  return { id, serverId: 's1', name: id, type: 'VOICE', position: 0 };
}

/** Prende o `dispose` da sala até o teste soltar. */
function holdDispose(room: { disposeGate: Promise<void> }): () => void {
  let release = () => {};
  room.disposeGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return release;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Pedidos de token feitos, na ordem (um por canal). */
const tokenRequests = () => lk.request.mock.calls.map(([path]) => path as string);

/** Salas conectadas que ninguém fechou. */
const liveRooms = () => lk.rooms.filter((r) => r.connected && !r.disposed);

async function setup() {
  vi.resetModules();
  const { voiceSession } = await import('./voiceSession');
  await voiceSession.join(voiceChannel('x'));
  expect(voiceSession.get()).toMatchObject({ status: 'connected', channel: { id: 'x' } });
  const [roomX] = lk.rooms;
  if (!roomX) throw new Error('sala de x não criada');
  return { voiceSession, roomX };
}

beforeEach(() => {
  lk.rooms.length = 0;
  lk.request.mockReset();
  lk.request.mockImplementation(async () => ({ token: 'token', url: LIVEKIT_URL }));
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  vi.stubGlobal('window', {
    location: { reload: vi.fn() },
    discordia: {
      config: {
        get: async () => ({ apiUrl: 'http://localhost:4000', livekitUrl: LIVEKIT_URL }),
        syncVoiceUrl: async () => ({ url: LIVEKIT_URL, changed: false }),
      },
      voice: {
        setShortcutActive: vi.fn(async () => true),
        onToggleMute: () => () => {},
      },
    },
  });
});

describe('voiceSession.join while the old room is closing', () => {
  it('ignores a second click on the channel it is switching to', async () => {
    const { voiceSession, roomX } = await setup();
    const release = holdDispose(roomX);

    const first = voiceSession.join(voiceChannel('y'));
    const second = voiceSession.join(voiceChannel('y'));
    release();
    await Promise.all([first, second]);
    await settle();

    expect(tokenRequests()).toEqual(['/voice/x/token', '/voice/y/token']);
    expect(lk.rooms).toHaveLength(2);
    expect(liveRooms()).toEqual([voiceSession.get().room]);
    expect(voiceSession.get()).toMatchObject({ status: 'connected', channel: { id: 'y' } });
  });

  it('a third channel clicked during the switch leaves no room behind', async () => {
    const { voiceSession, roomX } = await setup();
    const release = holdDispose(roomX);

    const toY = voiceSession.join(voiceChannel('y'));
    const toZ = voiceSession.join(voiceChannel('z'));
    await toZ;
    release();
    await toY;
    await settle();

    expect(voiceSession.get()).toMatchObject({ status: 'connected', channel: { id: 'z' } });
    expect(liveRooms()).toEqual([voiceSession.get().room]);
    expect(tokenRequests()).not.toContain('/voice/y/token');
  });

  it('a logout during the switch stops the new join', async () => {
    const { voiceSession, roomX } = await setup();
    const release = holdDispose(roomX);

    const toY = voiceSession.join(voiceChannel('y'));
    const logout = voiceSession.leave();
    release();
    await Promise.all([toY, logout]);
    await settle();

    expect(voiceSession.get()).toMatchObject({ status: 'idle', channel: null, room: null });
    expect(tokenRequests()).toEqual(['/voice/x/token']);
    expect(liveRooms()).toEqual([]);
  });
});

describe('voiceSession after the page reload and reconnects', () => {
  it('reloads when the voice URL changed even if the join was overtaken', async () => {
    vi.resetModules();
    const { voiceSession } = await import('./voiceSession');
    lk.request.mockImplementation(async () => ({ token: 'token', url: 'ws://novo:7880' }));
    let finish: (value: { url: string; changed: boolean }) => void = () => {};
    const sync = new Promise<{ url: string; changed: boolean }>((resolve) => {
      finish = resolve;
    });
    window.discordia.config.syncVoiceUrl = () => sync;

    const join = voiceSession.join(voiceChannel('x'));
    await settle();
    const leave = voiceSession.leave();
    finish({ url: 'ws://novo:7880', changed: true });
    await Promise.all([join, leave]);

    expect(window.location.reload).toHaveBeenCalledOnce();
  });

  it('republishes the deafened attribute after a full reconnect', async () => {
    const { voiceSession, roomX } = await setup();
    voiceSession.toggleDeafen();
    await settle();
    roomX.attributes.length = 0;

    roomX.handlers.get('reconnected')?.();

    expect(roomX.attributes).toEqual([{ deafened: '1' }]);
  });
});

describe('voiceSession noise filter', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sets the processor when the mic track is published', async () => {
    const { roomX } = await setup();

    roomX.handlers.get('localTrackPublished')?.();
    await settle();

    expect(roomX.micTrack.setProcessor).toHaveBeenCalledOnce();
    expect(roomX.micTrack.stopProcessor).not.toHaveBeenCalled();
  });

  it('does not rebuild a processor that is already right after a republish', async () => {
    const { roomX } = await setup();
    roomX.handlers.get('localTrackPublished')?.();
    await settle();

    roomX.handlers.get('localTrackPublished')?.();
    await settle();

    expect(roomX.micTrack.setProcessor).toHaveBeenCalledOnce();
  });

  it('stops the processor when the filter and the gate are both off, and sets it again on', async () => {
    const { voiceSession, roomX } = await setup();
    roomX.handlers.get('localTrackPublished')?.();
    await settle();
    vi.useFakeTimers();

    voiceSession.updateNoise({ gateDb: null });
    await vi.advanceTimersByTimeAsync(250);
    expect(roomX.micTrack.setProcessor).toHaveBeenCalledTimes(2);

    voiceSession.toggleNoiseFilter();
    await vi.advanceTimersByTimeAsync(250);
    expect(roomX.micTrack.stopProcessor).toHaveBeenCalledOnce();
    expect(roomX.micTrack.processor).toBeUndefined();
    expect(roomX.micTrack.applyConstraints).toHaveBeenCalledWith({ noiseSuppression: true });

    voiceSession.toggleNoiseFilter();
    await vi.advanceTimersByTimeAsync(250);
    expect(roomX.micTrack.setProcessor).toHaveBeenCalledTimes(3);
    expect(roomX.micTrack.applyConstraints).toHaveBeenLastCalledWith({ noiseSuppression: false });
  });

  it('applies only the last change of a burst', async () => {
    const { voiceSession, roomX } = await setup();
    vi.useFakeTimers();

    voiceSession.updateNoise({ gateDb: -40 });
    voiceSession.updateNoise({ gateDb: -30 });
    await vi.advanceTimersByTimeAsync(250);

    expect(roomX.micTrack.setProcessor).toHaveBeenCalledOnce();
  });

  it('drops the pending change when leaving the call', async () => {
    const { voiceSession, roomX } = await setup();
    vi.useFakeTimers();

    voiceSession.updateNoise({ gateDb: -30 });
    await voiceSession.leave();
    await vi.advanceTimersByTimeAsync(250);

    expect(roomX.micTrack.setProcessor).not.toHaveBeenCalled();
    expect(voiceSession.get().noise.gateDb).toBe(-30);
  });
});
