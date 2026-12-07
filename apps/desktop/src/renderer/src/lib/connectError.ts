export type ConnectErrorAction = 'refresh' | 'retry-later' | 'wait';

/**
 * Decide o que fazer quando o handshake falha. O Socket.IO só tenta de novo sozinho se o socket
 * continua ativo; quando o middleware do servidor recusa (`next(err)`), ele é destruído e a
 * nova tentativa fica por nossa conta.
 */
export function connectErrorAction(message: string, active: boolean): ConnectErrorAction {
  if (message === 'UNAUTHORIZED') return 'refresh';
  return active ? 'wait' : 'retry-later';
}
