import { useEffect } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { useSession } from './features/auth/sessionStore';
import { restoreSession } from './features/auth/useAuth';
import { ChannelPage } from './features/messages/ChannelPage';
import { AppLayout } from './features/servers/AppLayout';
import { EmptyState } from './features/servers/EmptyState';
import { InvitePage } from './features/servers/InvitePage';
import { useServers } from './features/servers/queries';
import { ServerIndex } from './features/servers/ServerIndex';
import { SettingsPage } from './pages/SettingsPage';

function SessionGate({ need }: { need: 'authenticated' | 'anonymous' }) {
  const { status } = useSession();
  useEffect(() => {
    void restoreSession();
  }, []);
  if (status === 'loading') {
    return <div className="h-full bg-night-900" aria-busy="true" />;
  }
  if (status !== need) {
    return <Navigate to={need === 'authenticated' ? '/login' : '/'} replace />;
  }
  return <Outlet />;
}

/** `/`: abre o primeiro servidor; sem nenhum, convida a criar ou entrar. */
function Home() {
  const servers = useServers();
  const first = servers.data?.[0];
  if (!servers.data) return null;
  return first ? <Navigate to={`/servers/${first.id}`} replace /> : <EmptyState />;
}

export const router = createBrowserRouter([
  {
    element: <SessionGate need="authenticated" />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/', element: <Home /> },
          { path: '/servers/:serverId', element: <ServerIndex /> },
          { path: '/servers/:serverId/channels/:channelId', element: <ChannelPage /> },
          { path: '/invite/:code', element: <InvitePage /> },
        ],
      },
    ],
  },
  {
    element: <SessionGate need="anonymous" />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },
  { path: '/settings', element: <SettingsPage /> },
  { path: '*', element: <Navigate to="/" replace /> },
]);
