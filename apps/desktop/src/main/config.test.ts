import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_MUTE_SHORTCUT } from '@discordia/shared';
import { describe, expect, it } from 'vitest';
import { loadConfig, normalizeApiUrl, saveConfig } from './config';

const defaults = { apiUrl: 'http://localhost:4000' };
const fresh = { ...defaults, livekitUrl: null, muteShortcut: DEFAULT_MUTE_SHORTCUT };
const tempDir = () => mkdtempSync(join(tmpdir(), 'discordia-config-'));

function write(dir: string, content: unknown): void {
  writeFileSync(join(dir, 'config.json'), JSON.stringify(content));
}

describe('normalizeApiUrl', () => {
  it('removes the trailing slash', () => {
    expect(normalizeApiUrl('http://localhost:4000/')).toBe('http://localhost:4000');
    expect(normalizeApiUrl('  https://api.exemplo.com/discordia/ ')).toBe(
      'https://api.exemplo.com/discordia',
    );
  });

  it('rejects urls without http or https', () => {
    expect(() => normalizeApiUrl('localhost:4000')).toThrow();
    expect(() => normalizeApiUrl('ftp://x')).toThrow();
    expect(() => normalizeApiUrl('')).toThrow();
  });
});

describe('loadConfig', () => {
  it('returns defaults when the file does not exist', () => {
    expect(loadConfig(tempDir(), defaults)).toEqual(fresh);
  });

  it('returns defaults when the file is corrupted', () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'config.json'), '{ isto não é json');
    expect(loadConfig(dir, defaults)).toEqual(fresh);
  });

  it('returns defaults when the saved url is invalid', () => {
    const dir = tempDir();
    write(dir, { apiUrl: 'ftp://x' });
    expect(loadConfig(dir, defaults)).toEqual(fresh);
  });

  it('defaults livekitUrl to null and muteShortcut to Ctrl+Shift+M', () => {
    const dir = tempDir();
    write(dir, { apiUrl: 'https://api.exemplo.com', muteShortcut: '' });
    expect(loadConfig(dir, defaults)).toEqual({
      apiUrl: 'https://api.exemplo.com',
      livekitUrl: null,
      muteShortcut: 'CommandOrControl+Shift+M',
    });
  });

  it('falls back to the default when the saved muteShortcut is not a valid accelerator', () => {
    const dir = tempDir();
    write(dir, { apiUrl: 'https://api.exemplo.com', muteShortcut: 'Enter' });
    expect(loadConfig(dir, defaults).muteShortcut).toBe(DEFAULT_MUTE_SHORTCUT);
  });

  it('drops a livekitUrl that is not ws or wss', () => {
    const dir = tempDir();
    write(dir, { apiUrl: 'https://api.exemplo.com', livekitUrl: 'https://voz.exemplo.com' });
    expect(loadConfig(dir, defaults).livekitUrl).toBeNull();
    write(dir, { apiUrl: 'https://api.exemplo.com', livekitUrl: 'wss://voz.exemplo.com' });
    expect(loadConfig(dir, defaults).livekitUrl).toBe('wss://voz.exemplo.com');
  });

  it('round-trips a saved config', () => {
    const dir = tempDir();
    const config = {
      apiUrl: 'https://api.exemplo.com',
      livekitUrl: 'ws://localhost:7880',
      muteShortcut: 'CommandOrControl+Alt+M',
    };
    saveConfig(dir, config);
    expect(loadConfig(dir, defaults)).toEqual(config);
  });
});
