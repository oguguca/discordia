import { voiceConfig } from '@discordia/shared';
import { parseLivekitUrl } from './config';

/** Espera máxima: a janela só abre depois desta busca. */
const DEFAULT_TIMEOUT_MS = 3000;

/**
 * URL do LiveKit informada pela API (`GET /voice/config`), para pôr no CSP. `null` se a API
 * não respondeu a tempo, respondeu erro ou mandou algo que não é ws(s).
 */
export async function fetchVoiceUrl(
  apiUrl: string,
  fetch: typeof globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<string | null> {
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const res = await fetch(`${apiUrl}/voice/config`, { signal });
    if (!res.ok) return null;
    const parsed = voiceConfig.safeParse(await res.json());
    return parsed.success ? parseLivekitUrl(parsed.data.url) : null;
  } catch {
    return null;
  }
}
