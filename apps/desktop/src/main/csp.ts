export interface CspOptions {
  /** URL da API configurada (http ou https). */
  apiUrl: string;
  /** URLs extras de mídia (LiveKit), ex.: wss://voz.exemplo.com */
  mediaUrls: string[];
  dev: boolean;
  /** Servidor do Vite em desenvolvimento, ex.: http://localhost:5180 */
  devServerUrl?: string;
}

function wsOrigin(origin: string): string {
  return origin.replace(/^http/, 'ws');
}

function httpOrigin(origin: string): string {
  return origin.replace(/^ws/, 'http');
}

export function buildCsp({ apiUrl, mediaUrls, dev, devServerUrl }: CspOptions): string {
  const api = new URL(apiUrl).origin;
  // o LiveKit usa WebSocket para a sinalização e http(s) na mesma origem (ex.: /rtc/validate)
  const media = mediaUrls.flatMap((u) => {
    const origin = new URL(u).origin;
    return [wsOrigin(origin), httpOrigin(origin)];
  });
  const devOrigin = dev && devServerUrl ? new URL(devServerUrl).origin : undefined;

  // os modelos de ruído rodam em WebAssembly dentro de um AudioWorklet
  const script = ["'self'", "'wasm-unsafe-eval'"];
  const connect = ["'self'", api, wsOrigin(api), ...media];
  if (devOrigin) {
    // o Vite injeta um preâmbulo inline do React Refresh e usa WebSocket para HMR
    script.push(devOrigin, "'unsafe-inline'");
    connect.push(devOrigin, wsOrigin(devOrigin));
  }

  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': script,
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', api],
    'media-src': ["'self'", 'blob:', 'mediastream:'],
    'font-src': ["'self'", 'data:'],
    'connect-src': [...new Set(connect)],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'none'"],
    'frame-ancestors': ["'none'"],
  };

  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}
