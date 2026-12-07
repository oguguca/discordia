// Supressão de ruído (RNNoise ou GTCRN) e porta de ruído (sensibilidade de entrada) como um
// processador do LiveKit na faixa do microfone.
import {
  GtcrnWorkletNode,
  loadGtcrn,
  loadRnnoise,
  NoiseGateWorkletNode,
  RnnoiseWorkletNode,
} from '@sapphi-red/web-noise-suppressor';
import gtcrnWorkletUrl from '@sapphi-red/web-noise-suppressor/gtcrnWorklet.js?url&no-inline';
import gtcrnWasmUrl from '@sapphi-red/web-noise-suppressor/gtcrn.wasm?url&no-inline';
import gateWorkletUrl from '@sapphi-red/web-noise-suppressor/noiseGateWorklet.js?url&no-inline';
import rnnoiseWorkletUrl from '@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url&no-inline';
import rnnoiseWasmUrl from '@sapphi-red/web-noise-suppressor/rnnoise.wasm?url&no-inline';
import rnnoiseSimdUrl from '@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url&no-inline';
import type { AudioProcessorOptions, Track, TrackProcessor } from 'livekit-client';
import { type NoiseModel, type NoiseSettings, processorName } from './noiseSettings';

const wasm = new Map<NoiseModel, Promise<ArrayBuffer>>();
function loadWasm(model: NoiseModel): Promise<ArrayBuffer> {
  let promise = wasm.get(model);
  if (!promise) {
    promise =
      model === 'rnnoise'
        ? loadRnnoise({ url: rnnoiseWasmUrl, simdUrl: rnnoiseSimdUrl })
        : loadGtcrn({ url: gtcrnWasmUrl });
    wasm.set(model, promise);
    // uma falha não fica guardada: a próxima tentativa baixa de novo
    promise.catch(() => wasm.delete(model));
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
    async init(opts) {
      try {
        await build(opts);
      } catch (err) {
        // o LiveKit não destrói um processador cujo `init` falhou
        await processor.destroy();
        throw err;
      }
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

  async function build({ track, audioContext: ctx }: AudioProcessorOptions): Promise<void> {
    if (ctx.state !== 'running') await ctx.resume();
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
  }

  return processor;
}
