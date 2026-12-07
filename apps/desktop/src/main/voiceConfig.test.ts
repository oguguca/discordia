import { describe, expect, it, vi } from 'vitest';
import { fetchVoiceUrl } from './voiceConfig';

const API = 'http://localhost:4000';

function respondWith(body: unknown, status = 200): typeof fetch {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

/** Nunca responde; só falha quando o pedido é abortado. */
const hangingFetch: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
  });

describe('fetchVoiceUrl', () => {
  it('returns the url from /voice/config', async () => {
    const fetch = respondWith({ url: 'wss://voz.exemplo.com' });
    await expect(fetchVoiceUrl(API, fetch)).resolves.toBe('wss://voz.exemplo.com');
    expect(fetch).toHaveBeenCalledWith(`${API}/voice/config`, expect.anything());
  });

  it('returns null on error, timeout or a non-ws url', async () => {
    const offline: typeof fetch = async () => {
      throw new TypeError('fetch failed');
    };
    await expect(fetchVoiceUrl(API, offline)).resolves.toBeNull();
    await expect(fetchVoiceUrl(API, respondWith({ error: {} }, 500))).resolves.toBeNull();
    await expect(fetchVoiceUrl(API, respondWith({ nada: true }))).resolves.toBeNull();
    await expect(fetchVoiceUrl(API, hangingFetch, 10)).resolves.toBeNull();
    await expect(
      fetchVoiceUrl(API, respondWith({ url: 'https://voz.exemplo.com' })),
    ).resolves.toBeNull();
  });
});
