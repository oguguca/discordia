import { describe, expect, it } from 'vitest';
import { loadDevicePrefs, saveDevicePrefs } from './devicePrefs';

const KEY = 'discordia.voice.devices';

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
  };
}

describe('devicePrefs', () => {
  it('round-trips', () => {
    const storage = memoryStorage();
    expect(loadDevicePrefs(storage)).toEqual({ inputId: null, outputId: null });
    saveDevicePrefs(storage, { inputId: 'mic-usb', outputId: null });
    expect(loadDevicePrefs(storage)).toEqual({ inputId: 'mic-usb', outputId: null });
  });

  it('falls back to nulls on bad JSON', () => {
    expect(loadDevicePrefs(memoryStorage({ [KEY]: '{ não é json' }))).toEqual({
      inputId: null,
      outputId: null,
    });
    expect(loadDevicePrefs(memoryStorage({ [KEY]: '{"inputId":42,"outputId":"fone"}' }))).toEqual({
      inputId: null,
      outputId: 'fone',
    });
  });
});
