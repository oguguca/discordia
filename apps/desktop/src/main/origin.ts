import { app } from 'electron';
import { resolveDevServerUrl } from './devServer';

/** Origem do app em produção (protocolo próprio, ver protocol.ts). */
export const APP_ORIGIN = 'app://discordia';

/** Servidor do Vite em desenvolvimento (definido pelo electron-vite). */
export function devServerUrl(): string | undefined {
  return resolveDevServerUrl(process.env['ELECTRON_RENDERER_URL'], app.isPackaged);
}

export function isAppOrigin(url: string | undefined): boolean {
  if (!url) return false;
  let origin: string;
  try {
    origin = new URL(url).origin;
  } catch {
    return false;
  }
  if (url.startsWith(`${APP_ORIGIN}/`) || url === APP_ORIGIN) return true;
  const dev = devServerUrl();
  return dev !== undefined && origin === new URL(dev).origin;
}

export function isHttpUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}
