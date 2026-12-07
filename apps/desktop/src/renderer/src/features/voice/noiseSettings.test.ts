import { describe, expect, it } from 'vitest';
import {
  DEFAULT_NOISE_SETTINGS,
  loadNoiseSettings,
  type NoiseSettings,
  processorName,
  saveNoiseSettings,
} from './noiseSettings';

const KEY = 'discordia.noiseSettings';
const storageWith = (raw: string | null) => ({ getItem: () => raw });
const loadRaw = (value: unknown) => loadNoiseSettings(storageWith(JSON.stringify(value)));

describe('loadNoiseSettings', () => {
  it('returns the defaults when nothing is saved', () => {
    expect(loadNoiseSettings(storageWith(null))).toEqual({
      enabled: true,
      model: 'gtcrn',
      gateDb: -50,
      lastGateDb: -50,
    });
  });

  it('round-trips valid settings through the saver', () => {
    const saved: Record<string, string> = {};
    const settings: NoiseSettings = {
      enabled: false,
      model: 'rnnoise',
      gateDb: -35,
      lastGateDb: -35,
    };
    saveNoiseSettings({ setItem: (k, v) => (saved[k] = v) }, settings);
    expect(loadNoiseSettings({ getItem: (k) => saved[k] ?? null })).toEqual(settings);
  });

  it('keeps a null gate and the boundary values', () => {
    expect(loadRaw({ gateDb: null }).gateDb).toBeNull();
    expect(loadRaw({ gateDb: -80 }).gateDb).toBe(-80);
    expect(loadRaw({ gateDb: -10 }).gateDb).toBe(-10);
  });

  it.each([['yes'], [1], [null], [undefined]])('rejects enabled = %j', (enabled) => {
    expect(loadRaw({ enabled }).enabled).toBe(DEFAULT_NOISE_SETTINGS.enabled);
  });

  it.each([['krisp'], [1], [null], ['']])('rejects model = %j', (model) => {
    expect(loadRaw({ model }).model).toBe(DEFAULT_NOISE_SETTINGS.model);
  });

  it.each([[-81], [-9], [0], [-50.5], ['-50'], [true]])('rejects gateDb = %j', (gateDb) => {
    expect(loadRaw({ gateDb }).gateDb).toBe(DEFAULT_NOISE_SETTINGS.gateDb);
  });

  it('rejects a gateDb that parses to Infinity', () => {
    expect(loadNoiseSettings(storageWith('{"gateDb":1e999}')).gateDb).toBe(-50);
  });

  it('replaces only the invalid fields', () => {
    expect(loadRaw({ enabled: false, model: 'nope', gateDb: -20 })).toEqual({
      enabled: false,
      model: 'gtcrn',
      gateDb: -20,
      lastGateDb: -50,
    });
  });

  it('keeps a valid lastGateDb and rejects an invalid one', () => {
    expect(loadRaw({ gateDb: null, lastGateDb: -30 }).lastGateDb).toBe(-30);
    expect(loadRaw({ lastGateDb: null }).lastGateDb).toBe(-50);
    expect(loadRaw({ lastGateDb: -90 }).lastGateDb).toBe(-50);
  });

  it.each([['{broken'], ['null'], ['[]'], ['"text"'], ['42']])(
    'falls back to the defaults for %s',
    (raw) => {
      expect(loadNoiseSettings(storageWith(raw))).toEqual(DEFAULT_NOISE_SETTINGS);
    },
  );

  it('falls back to the defaults when the storage throws', () => {
    const storage = {
      getItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadNoiseSettings(storage)).toEqual(DEFAULT_NOISE_SETTINGS);
  });

  it('does not hand out the shared defaults object', () => {
    expect(loadNoiseSettings(storageWith(null))).not.toBe(DEFAULT_NOISE_SETTINGS);
  });

  it('saves under the documented key', () => {
    const calls: [string, string][] = [];
    saveNoiseSettings({ setItem: (k, v) => calls.push([k, v]) }, DEFAULT_NOISE_SETTINGS);
    expect(calls).toEqual([[KEY, JSON.stringify(DEFAULT_NOISE_SETTINGS)]]);
  });
});

describe('processorName', () => {
  const base: NoiseSettings = { enabled: true, model: 'gtcrn', gateDb: -50, lastGateDb: -50 };

  it('is null when both the model and the gate are off', () => {
    expect(processorName({ ...base, enabled: false, gateDb: null })).toBeNull();
  });

  it('is set with only the gate or only the model', () => {
    expect(processorName({ ...base, enabled: false })).not.toBeNull();
    expect(processorName({ ...base, gateDb: null })).not.toBeNull();
  });

  it('changes when the model, the gate or the enabled flag changes', () => {
    const names = [
      processorName(base),
      processorName({ ...base, model: 'rnnoise' }),
      processorName({ ...base, gateDb: -40 }),
      processorName({ ...base, gateDb: null }),
      processorName({ ...base, enabled: false }),
    ];
    expect(new Set(names).size).toBe(names.length);
  });

  it('ignores the model while the filter is off', () => {
    const off = { ...base, enabled: false };
    expect(processorName(off)).toBe(processorName({ ...off, model: 'rnnoise' }));
  });
});
