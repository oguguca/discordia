import { describe, expect, it } from 'vitest';
import { buildCsp } from './csp';

function directive(csp: string, name: string): string[] {
  const found = csp
    .split(';')
    .map((d) => d.trim().split(/\s+/))
    .find(([n]) => n === name);
  return found ? found.slice(1) : [];
}

describe('buildCsp', () => {
  it.each([false, true])('allows WebAssembly in script-src (dev: %s)', (dev) => {
    const csp = buildCsp({
      apiUrl: 'http://localhost:4000',
      mediaUrls: [],
      dev,
      devServerUrl: 'http://localhost:5180',
    });
    expect(directive(csp, 'script-src')).toContain("'wasm-unsafe-eval'");
  });

  it('allows api http and ws origins', () => {
    const csp = buildCsp({ apiUrl: 'http://localhost:4000', mediaUrls: [], dev: false });
    expect(directive(csp, 'connect-src')).toEqual(
      expect.arrayContaining(['http://localhost:4000', 'ws://localhost:4000']),
    );
  });

  it('maps https api to wss and allows media urls', () => {
    const csp = buildCsp({
      apiUrl: 'https://api.exemplo.com/base',
      mediaUrls: ['wss://voz.exemplo.com'],
      dev: false,
    });
    const connect = directive(csp, 'connect-src');
    expect(connect).toEqual(
      expect.arrayContaining([
        'https://api.exemplo.com',
        'wss://api.exemplo.com',
        'wss://voz.exemplo.com',
      ]),
    );
    expect(directive(csp, 'img-src')).toContain('https://api.exemplo.com');
  });

  it('allows ws and http origins of the LiveKit URL', () => {
    const csp = buildCsp({
      apiUrl: 'http://localhost:4000',
      mediaUrls: ['wss://voz.exemplo.com'],
      dev: false,
    });
    expect(directive(csp, 'connect-src')).toEqual(
      expect.arrayContaining(['wss://voz.exemplo.com', 'https://voz.exemplo.com']),
    );
  });

  it('prod has no unsafe-inline scripts', () => {
    const csp = buildCsp({ apiUrl: 'http://localhost:4000', mediaUrls: [], dev: false });
    expect(directive(csp, 'script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
    expect(directive(csp, 'object-src')).toEqual(["'none'"]);
  });

  it('dev allows the vite dev server', () => {
    const csp = buildCsp({
      apiUrl: 'http://localhost:4000',
      mediaUrls: [],
      dev: true,
      devServerUrl: 'http://localhost:5320',
    });
    expect(directive(csp, 'script-src')).toEqual(
      expect.arrayContaining(['http://localhost:5320', "'unsafe-inline'"]),
    );
    expect(directive(csp, 'connect-src')).toEqual(
      expect.arrayContaining(['http://localhost:5320', 'ws://localhost:5320']),
    );
  });
});
