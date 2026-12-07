import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_MUTE_SHORTCUT, isMuteAccelerator } from '@discordia/shared';
import type { AppConfig } from '../common/ipc';

const FILE_NAME = 'config.json';

/** Aceita só http(s); remove espaços e a barra final. */
export function normalizeApiUrl(input: string): string {
  const trimmed = input.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('URL inválida');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('A URL precisa começar com http:// ou https://');
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

/** URL do LiveKit: só ws(s); qualquer outra coisa vira `null`. */
export function parseLivekitUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  try {
    const { protocol } = new URL(trimmed);
    return protocol === 'ws:' || protocol === 'wss:' ? trimmed : null;
  } catch {
    return null;
  }
}

function readApiUrl(raw: Record<string, unknown>, fallback: string): string {
  if (typeof raw['apiUrl'] !== 'string') return fallback;
  try {
    return normalizeApiUrl(raw['apiUrl']);
  } catch {
    return fallback;
  }
}

/** Cada campo é validado por si: um valor ruim volta ao padrão sem levar os outros. */
export function loadConfig(dir: string, defaults: Pick<AppConfig, 'apiUrl'>): AppConfig {
  let raw: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(dir, FILE_NAME), 'utf8'));
    if (parsed && typeof parsed === 'object') raw = parsed as Record<string, unknown>;
  } catch {
    // arquivo ausente ou corrompido: tudo volta ao padrão
  }
  const muteShortcut = raw['muteShortcut'];
  return {
    apiUrl: readApiUrl(raw, defaults.apiUrl),
    livekitUrl: parseLivekitUrl(raw['livekitUrl']),
    muteShortcut:
      typeof muteShortcut === 'string' && isMuteAccelerator(muteShortcut)
        ? muteShortcut
        : DEFAULT_MUTE_SHORTCUT,
  };
}

export function saveConfig(dir: string, config: AppConfig): void {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, FILE_NAME);
  // grava num temporário e renomeia, para não deixar o arquivo pela metade
  writeFileSync(`${file}.tmp`, JSON.stringify(config, null, 2));
  renameSync(`${file}.tmp`, file);
}
