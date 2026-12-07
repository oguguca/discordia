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

/** Os dois modelos esperam 48 kHz; o contexto do LiveKit segue a taxa da saída (44,1 kHz é comum). */
const SAMPLE_RATE = 48_000;

/** Nome de um processador cuja reconstrução falhou: nunca bate com o pedido, então é refeito. */
export const FAILED_PROCESSOR_NAME = 'voice:failed';

/**
 * Cria o processador. Ele usa um `AudioContext` próprio a 48 kHz (o Chromium reamostra a
 * faixa do microfone na entrada) e o fecha no `destroy`. `onFailure` roda quando uma
 * reconstrução feita pelo LiveKit (troca de microfone) falha; a faixa passa a sair sem
 * processamento e quem chamou deve tentar de novo.
 */
export function createVoiceProcessor(
  settings: NoiseSettings,
  onFailure?: () => void,
): TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> {
  const nodes: AudioNode[] = [];
  const model = settings.enabled ? settings.model : null;
  let ctx: AudioContext | undefined;

  const processor: TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> = {
    name: processorName(settings) ?? 'voice:none',
    processedTrack: undefined,
    async init(opts) {
      try {
        await build(opts.track);
      } catch (err) {
        // o LiveKit não destrói um processador cujo `init` falhou
        await processor.destroy();
        throw err;
      }
    },
    async restart(opts) {
      await processor.destroy();
      try {
        await processor.init(opts);
      } catch (err) {
        // sem `processedTrack` o LiveKit envia a faixa crua, e o nome novo força a refazer
        console.error('Falha ao reconstruir a supressão de ruído', err);
        processor.name = FAILED_PROCESSOR_NAME;
        onFailure?.();
      }
    },
    async destroy() {
      for (const node of nodes) {
        node.disconnect();
        if ('destroy' in node && typeof node.destroy === 'function') node.destroy();
      }
      nodes.length = 0;
      processor.processedTrack?.stop();
      processor.processedTrack = undefined;
      const closing = ctx;
      ctx = undefined;
      await closing?.close().catch(() => {});
    },
  };

  async function build(track: MediaStreamTrack): Promise<void> {
    const context = new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: 'interactive' });
    ctx = context;
    if (context.state !== 'running') await context.resume();
    let last: AudioNode = context.createMediaStreamSource(new MediaStream([track]));
    nodes.push(last);
    if (model) {
      const wasmBinary = await loadWasm(model);
      await addModule(context, model === 'rnnoise' ? rnnoiseWorkletUrl : gtcrnWorkletUrl);
      const node =
        model === 'rnnoise'
          ? new RnnoiseWorkletNode(context, { wasmBinary, maxChannels: 1 })
          : new GtcrnWorkletNode(context, { wasmBinary, maxChannels: 1 });
      last = last.connect(node);
      nodes.push(node);
    }
    if (settings.gateDb !== null) {
      await addModule(context, gateWorkletUrl);
      const gate = new NoiseGateWorkletNode(context, {
        openThreshold: settings.gateDb,
        closeThreshold: settings.gateDb - 6,
        holdMs: 300,
        maxChannels: 1,
      });
      last = last.connect(gate);
      nodes.push(gate);
    }
    const destination = context.createMediaStreamDestination();
    last.connect(destination);
    nodes.push(destination);
    processor.processedTrack = destination.stream.getAudioTracks()[0];
  }

  return processor;
}
