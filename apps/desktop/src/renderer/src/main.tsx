import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { sessionStore } from './features/auth/sessionStore';
import { voiceSession } from './features/voice/voiceSession';
import { queryClient } from './lib/queryClient';
import { disconnectSocket } from './lib/socket';
import { router } from './router';
import '@fontsource-variable/bricolage-grotesque';
import './index.css';

// Ao sair (ou perder a sessão), nada do usuário anterior fica na chamada, no cache nem no socket.
let previousStatus = sessionStore.get().status;
sessionStore.subscribe(() => {
  const { status } = sessionStore.get();
  if (status === 'anonymous' && previousStatus === 'authenticated') {
    void voiceSession.leave();
    disconnectSocket();
    queryClient.clear();
  }
  previousStatus = status;
});

const root = document.getElementById('root');
if (!root) throw new Error('#root não encontrado');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
