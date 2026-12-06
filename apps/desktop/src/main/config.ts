import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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

export function loadConfig(dir: string, defaults: AppConfig): AppConfig {
  try {
    const raw: unknown = JSON.parse(readFileSync(join(dir, FILE_NAME), 'utf8'));
    if (raw && typeof raw === 'object' && 'apiUrl' in raw && typeof raw.apiUrl === 'string') {
      return { apiUrl: normalizeApiUrl(raw.apiUrl) };
    }
  } catch {
    // arquivo ausente, corrompido ou com URL inválida: volta ao padrão
  }
  return { ...defaults };
}

export function saveConfig(dir: string, config: AppConfig): void {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, FILE_NAME);
  // grava num temporário e renomeia, para não deixar o arquivo pela metade
  writeFileSync(`${file}.tmp`, JSON.stringify(config, null, 2));
  renameSync(`${file}.tmp`, file);
}
