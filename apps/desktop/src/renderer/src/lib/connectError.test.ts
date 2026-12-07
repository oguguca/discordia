import { describe, expect, it } from 'vitest';
import { connectErrorAction } from './connectError';

describe('connectErrorAction', () => {
  it('renova o token quando o servidor recusa com UNAUTHORIZED, com o socket ativo ou não', () => {
    expect(connectErrorAction('UNAUTHORIZED', true)).toBe('refresh');
    expect(connectErrorAction('UNAUTHORIZED', false)).toBe('refresh');
  });

  it('agenda nova tentativa quando o socket foi destruído pela recusa', () => {
    expect(connectErrorAction('server error', false)).toBe('retry-later');
  });

  it('deixa o Socket.IO tentar de novo quando o socket continua ativo', () => {
    expect(connectErrorAction('websocket error', true)).toBe('wait');
  });
});
