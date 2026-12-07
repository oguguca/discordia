import type { ClientToServerEvents, ServerToClientEvents } from '@discordia/shared';
import { useEffect, useEffectEvent } from 'react';
import { io, type Socket } from 'socket.io-client';
import { sessionStore } from '../features/auth/sessionStore';
import { api, loadedApiUrl } from './api';
import { ApiError } from './apiClient';
import { connectErrorAction } from './connectError';
import { queryClient } from './queryClient';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Espera para tentar de novo quando o refresh falha por falta de conexão. */
const OFFLINE_RETRY_MS = 5000;
/** Espera para tentar de novo quando o handshake é recusado e o Socket.IO desiste do socket. */
const HANDSHAKE_RETRY_MS = 5000;

let socket: AppSocket | null = null;

/** Abre a conexão em tempo real da sessão atual (chamadas seguintes devolvem a mesma). */
export function connectSocket(): AppSocket {
  if (socket) return socket;

  const s: AppSocket = io(loadedApiUrl(), {
    transports: ['websocket'],
    // lido a cada tentativa: depois de um refresh, a reconexão já leva o token novo
    auth: (cb) => cb({ token: sessionStore.get().accessToken }),
  });
  socket = s;
  const isCurrent = () => socket === s;

  let connectedBefore = false;
  let refreshedSinceConnect = false;

  s.on('connect', () => {
    // eventos perdidos enquanto a conexão caiu: recarrega o que está em cache
    if (connectedBefore) void queryClient.invalidateQueries();
    connectedBefore = true;
    refreshedSinceConnect = false;
  });

  s.on('connect_error', (err) => {
    const action = connectErrorAction(err.message, s.active);
    // socket ativo (API fora do ar): o próprio Socket.IO tenta de novo
    if (action === 'wait') return;
    if (action === 'retry-later') {
      // handshake recusado: o Socket.IO destruiu o socket e não tenta mais; reabrimos nós
      // após disconnectSocket() (logout) o socket deixa de ser o atual e nada reconecta
      setTimeout(() => {
        if (isCurrent()) s.connect();
      }, HANDSHAKE_RETRY_MS);
      return;
    }
    if (refreshedSinceConnect) {
      // nem o token recém-renovado passou
      sessionStore.signOut('Sua sessão expirou. Entre de novo.');
      return;
    }
    refreshedSinceConnect = true;
    api.refresh().then(
      () => {
        if (isCurrent()) s.connect();
      },
      (refreshErr: unknown) => {
        if (refreshErr instanceof ApiError && refreshErr.code === 'NETWORK') {
          refreshedSinceConnect = false;
          setTimeout(() => {
            if (isCurrent()) s.connect();
          }, OFFLINE_RETRY_MS);
          return;
        }
        sessionStore.signOut('Sua sessão expirou. Entre de novo.');
      },
    );
  });

  return s;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
}

/** Assina um evento do servidor enquanto o componente estiver montado. */
export function useSocketEvent<E extends keyof ServerToClientEvents>(
  event: E,
  handler: ServerToClientEvents[E],
): void {
  const onEvent = useEffectEvent(handler as (...args: unknown[]) => void);
  useEffect(() => {
    // os tipos do Socket.IO não resolvem o listener de um evento genérico `E`; a assinatura
    // pública deste hook já garante que `handler` combina com `event`
    const s = connectSocket() as unknown as Socket;
    const name: string = event;
    const listener = (...args: unknown[]) => onEvent(...args);
    s.on(name, listener);
    return () => {
      s.off(name, listener);
    };
  }, [event]);
}
