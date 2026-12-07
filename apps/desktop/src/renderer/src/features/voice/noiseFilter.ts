// SPIKE (descartável): supressão de ruído (RNNoise ou GTCRN) + porta de ruído (sensibilidade de
// entrada) como um processador do LiveKit na faixa do microfone.
import {
  GtcrnWorkletNode,
  loadGtcrn,
  loadRnnoise,
  NoiseGateWorkletNode,
  RnnoiseWorkletNode,
} from '@sapphi-red/web-noise-suppressor';
import gtcrnWorkletUrl from '@sapphi-red/web-noise-suppressor/gtcrnWorklet.js?url';
import gtcrnWasmUrl from '@sapphi-red/web-noise-suppressor/gtcrn.wasm?url';
import gateWorkletUrl from '@sapphi-red/web-noise-suppressor/noiseGateWorklet.js?url';
import rnnoiseWorkletUrl from '@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url';
import rnnoiseWasmUrl from '@sapphi-red/web-noise-suppressor/rnnoise.wasm?url';
import rnnoiseSimdUrl from '@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url';
import type { AudioProcessorOptions, Track, TrackProcessor } from 'livekit-client';

export type NoiseModel = 'rnnoise' | 'gtcrn';

export interface NoiseSettings {
  /** Supressão de ruído ligada (o botão do painel). */
  enabled: boolean;
  model: NoiseModel;
  /** Sensibilidade de entrada em dB; null = porta desligada. */
  gateDb: number | null;
}

const STORAGE_KEY = 'discordia.noiseSettings';
const DEFAULTS: NoiseSettings = { enabled: true, model: 'gtcrn', gateDb: -50 };

export function loadNoiseSettings(): NoiseSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<NoiseSettings>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

export function saveNoiseSettings(settings: NoiseSettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

/** Nome do processador: muda sempre que a configuração muda, para o app saber se recria. */
export function processorName(settings: NoiseSettings): string | null {
  const model = settings.enabled ? settings.model : null;
  if (!model && settings.gateDb === null) return null;
  return `voice:${model ?? 'none'}:${settings.gateDb ?? 'nogate'}`;
}

const wasm = new Map<NoiseModel, Promise<ArrayBuffer>>();
function loadWasm(model: NoiseModel): Promise<ArrayBuffer> {
  let promise = wasm.get(model);
  if (!promise) {
    promise =
      model === 'rnnoise'
        ? loadRnnoise({ url: rnnoiseWasmUrl, simdUrl: rnnoiseSimdUrl })
        : loadGtcrn({ url: gtcrnWasmUrl });
    wasm.set(model, promise);
  }
  return promise;
}

const modules = new WeakMap<BaseAudioContext, Set<string>>();
async function addModule(ctx: BaseAudioContext, url: string): Promise<void> {
  let loaded = modules.get(ctx);
  if (!loaded) modules.set(ctx, (loaded = new Set()));
  if (loaded.has(url)) return;
  await ctx.audioWorklet.addModule(url);
  loaded.add(url);
}

export function createVoiceProcessor(
  settings: NoiseSettings,
): TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> {
  const nodes: AudioNode[] = [];
  const model = settings.enabled ? settings.model : null;

  const processor: TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> = {
    name: processorName(settings) ?? 'voice:none',
    processedTrack: undefined,
    async init({ track, audioContext: ctx }) {
      if (ctx.state !== 'running') await ctx.resume();
      console.info('[spike] voice processor', processor.name, 'sampleRate', ctx.sampleRate);
      let last: AudioNode = ctx.createMediaStreamSource(new MediaStream([track]));
      nodes.push(last);
      if (model) {
        const wasmBinary = await loadWasm(model);
        await addModule(ctx, model === 'rnnoise' ? rnnoiseWorkletUrl : gtcrnWorkletUrl);
        const node =
          model === 'rnnoise'
            ? new RnnoiseWorkletNode(ctx, { wasmBinary, maxChannels: 1 })
            : new GtcrnWorkletNode(ctx, { wasmBinary, maxChannels: 1 });
        last = last.connect(node);
        nodes.push(node);
      }
      if (settings.gateDb !== null) {
        await addModule(ctx, gateWorkletUrl);
        const gate = new NoiseGateWorkletNode(ctx, {
          openThreshold: settings.gateDb,
          closeThreshold: settings.gateDb - 6,
          holdMs: 300,
          maxChannels: 1,
        });
        last = last.connect(gate);
        nodes.push(gate);
      }
      const destination = ctx.createMediaStreamDestination();
      last.connect(destination);
      nodes.push(destination);
      processor.processedTrack = destination.stream.getAudioTracks()[0];
    },
    async restart(opts) {
      await processor.destroy();
      await processor.init(opts);
    },
    async destroy() {
      for (const node of nodes) {
        node.disconnect();
        if ('destroy' in node && typeof node.destroy === 'function') node.destroy();
      }
      nodes.length = 0;
      processor.processedTrack?.stop();
      processor.processedTrack = undefined;
    },
  };
  return processor;
}
