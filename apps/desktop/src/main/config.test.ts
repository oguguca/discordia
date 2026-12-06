import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig, normalizeApiUrl, saveConfig } from './config';

const defaults = { apiUrl: 'http://localhost:4000' };
const tempDir = () => mkdtempSync(join(tmpdir(), 'discordia-config-'));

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
    expect(loadConfig(tempDir(), defaults)).toEqual(defaults);
  });

  it('returns defaults when the file is corrupted', () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'config.json'), '{ isto não é json');
    expect(loadConfig(dir, defaults)).toEqual(defaults);
  });

  it('returns defaults when the saved url is invalid', () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'config.json'), JSON.stringify({ apiUrl: 'ftp://x' }));
    expect(loadConfig(dir, defaults)).toEqual(defaults);
  });

  it('round-trips a saved config', () => {
    const dir = tempDir();
    saveConfig(dir, { apiUrl: 'https://api.exemplo.com' });
    expect(loadConfig(dir, defaults)).toEqual({ apiUrl: 'https://api.exemplo.com' });
  });
});
