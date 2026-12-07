import type { AudioProcessorOptions } from 'livekit-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FAILED_PROCESSOR_NAME, createVoiceProcessor } from './noiseFilter';
import type { NoiseSettings } from './noiseSettings';

const fake = vi.hoisted(() => {
  class FakeNode {
    disconnect = vi.fn();
    destroyed = false;
    constructor(public label: string) {}
    connect(next: FakeNode): FakeNode {
      fake.links.push(`${this.label}>${next.label}`);
      return next;
    }
  }
  class FakeWorkletNode extends FakeNode {
    constructor(
      public ctx: FakeAudioContext,
      label: string,
      public options: unknown,
    ) {
      super(label);
    }
    destroy() {
      this.destroyed = true;
    }
  }
  class FakeAudioContext {
    state = 'running';
    closed = 0;
    modules: string[] = [];
    audioWorklet = {
      addModule: async (url: string) => {
        this.modules.push(url);
      },
    };
    outputTrack = { stop: vi.fn() };
    constructor(public options: { sampleRate?: number; latencyHint?: string }) {
      fake.contexts.push(this);
    }
    async resume() {}
    async close() {
      this.closed++;
    }
    createMediaStreamSource(): FakeNode {
      const node = new FakeNode('source');
      fake.nodes.push(node);
      return node;
    }
    createMediaStreamDestination() {
      const node = new FakeNode('destination') as FakeNode & {
        stream: { getAudioTracks: () => unknown[] };
      };
      node.stream = { getAudioTracks: () => [this.outputTrack] };
      fake.nodes.push(node);
      return node;
    }
  }
  const fake = {
    FakeNode,
    FakeWorkletNode,
    FakeAudioContext,
    contexts: [] as FakeAudioContext[],
    nodes: [] as FakeNode[],
    links: [] as string[],
    loadGtcrn: vi.fn(async () => new ArrayBuffer(1)),
    loadRnnoise: vi.fn(async () => new ArrayBuffer(1)),
  };
  return fake;
});

vi.mock('@sapphi-red/web-noise-suppressor', () => {
  const make = (label: string) =>
    class extends fake.FakeWorkletNode {
      constructor(ctx: InstanceType<typeof fake.FakeAudioContext>, options: unknown) {
        super(ctx, label, options);
        fake.nodes.push(this);
      }
    };
  return {
    GtcrnWorkletNode: make('gtcrn'),
    RnnoiseWorkletNode: make('rnnoise'),
    NoiseGateWorkletNode: make('gate'),
    loadGtcrn: fake.loadGtcrn,
    loadRnnoise: fake.loadRnnoise,
  };
});

const base: NoiseSettings = { enabled: true, model: 'gtcrn', gateDb: -50, lastGateDb: -50 };

/** O contexto do LiveKit, a 44,1 kHz (a taxa da saída), que o processador não deve usar. */
const livekitContext = { sampleRate: 44_100 };

function options(): AudioProcessorOptions {
  return {
    kind: 'audio',
    track: {} as MediaStreamTrack,
    audioContext: livekitContext as unknown as AudioContext,
  } as AudioProcessorOptions;
}

beforeEach(() => {
  fake.contexts.length = 0;
  fake.nodes.length = 0;
  fake.links.length = 0;
  fake.loadGtcrn.mockClear();
  fake.loadRnnoise.mockClear();
  vi.stubGlobal('AudioContext', fake.FakeAudioContext);
  vi.stubGlobal(
    'MediaStream',
    class {
      constructor(public tracks: unknown[]) {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('createVoiceProcessor', () => {
  it('runs on its own 48 kHz context even when LiveKit runs at 44.1 kHz', async () => {
    const processor = createVoiceProcessor(base);
    await processor.init(options());

    expect(fake.contexts).toHaveLength(1);
    expect(fake.contexts[0]?.options).toEqual({ sampleRate: 48_000, latencyHint: 'interactive' });
    for (const node of fake.nodes) {
      if (node instanceof fake.FakeWorkletNode) expect(node.ctx).toBe(fake.contexts[0]);
    }
    expect(processor.processedTrack).toBe(fake.contexts[0]?.outputTrack);
  });

  it('chains source, model, gate and destination in that order', async () => {
    await createVoiceProcessor(base).init(options());
    expect(fake.links).toEqual(['source>gtcrn', 'gtcrn>gate', 'gate>destination']);
  });

  it('skips the gate when it is off and the model when it is disabled', async () => {
    await createVoiceProcessor({ ...base, model: 'rnnoise', gateDb: null }).init(options());
    expect(fake.links).toEqual(['source>rnnoise', 'rnnoise>destination']);

    fake.links.length = 0;
    await createVoiceProcessor({ ...base, enabled: false }).init(options());
    expect(fake.links).toEqual(['source>gate', 'gate>destination']);
  });

  it('opens the gate at the threshold and closes it 6 dB lower', async () => {
    await createVoiceProcessor({ ...base, enabled: false, gateDb: -40 }).init(options());
    const gate = fake.nodes.find((n) => n.label === 'gate') as InstanceType<
      typeof fake.FakeWorkletNode
    >;
    expect(gate.options).toMatchObject({ openThreshold: -40, closeThreshold: -46 });
  });

  it('cleans up and rethrows when init fails, and a retry loads the model again', async () => {
    // o modelo carregado fica em cache no módulo: começa de um módulo novo
    vi.resetModules();
    const { createVoiceProcessor: create } = await import('./noiseFilter');
    fake.loadGtcrn.mockRejectedValueOnce(new Error('rede'));
    const processor = create(base);

    await expect(processor.init(options())).rejects.toThrow('rede');

    expect(fake.contexts[0]?.closed).toBe(1);
    expect(fake.nodes.every((n) => n.disconnect.mock.calls.length === 1)).toBe(true);
    expect(processor.processedTrack).toBeUndefined();

    await processor.init(options());
    expect(fake.loadGtcrn).toHaveBeenCalledTimes(2);
    expect(processor.processedTrack).toBeDefined();
  });

  it('restart tears the graph down and rebuilds it on a new 48 kHz context', async () => {
    const processor = createVoiceProcessor(base);
    await processor.init(options());
    const [first] = fake.contexts;

    await processor.restart(options());

    expect(first?.closed).toBe(1);
    expect(fake.contexts).toHaveLength(2);
    expect(fake.contexts[1]?.options.sampleRate).toBe(48_000);
    expect(processor.processedTrack).toBe(fake.contexts[1]?.outputTrack);
    expect(processor.name).not.toBe(FAILED_PROCESSOR_NAME);
  });

  it('a failed restart leaves no processed track, renames the processor and reports it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onFailure = vi.fn();
    const processor = createVoiceProcessor(base, onFailure);
    await processor.init(options());
    const healthyName = processor.name;
    // o modelo já está em cache; o que falha é abrir o contexto de áudio
    vi.stubGlobal(
      'AudioContext',
      class extends fake.FakeAudioContext {
        constructor(options: { sampleRate?: number }) {
          super(options);
          throw new Error('sem áudio');
        }
      },
    );

    await expect(processor.restart(options())).resolves.toBeUndefined();

    expect(processor.processedTrack).toBeUndefined();
    expect(processor.name).toBe(FAILED_PROCESSOR_NAME);
    expect(processor.name).not.toBe(healthyName);
    expect(onFailure).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalled();
  });

  it('destroy twice is harmless', async () => {
    const processor = createVoiceProcessor(base);
    await processor.init(options());
    const [ctx] = fake.contexts;

    await processor.destroy();
    await processor.destroy();

    expect(ctx?.closed).toBe(1);
    expect(ctx?.outputTrack.stop).toHaveBeenCalledOnce();
    expect(processor.processedTrack).toBeUndefined();
    expect(fake.nodes.filter((n) => n.label === 'gtcrn')).toHaveLength(1);
  });
});
