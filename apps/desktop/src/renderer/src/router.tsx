import { useEffect } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { useSession } from './features/auth/sessionStore';
import { restoreSession } from './features/auth/useAuth';
import { HomePage } from './pages/HomePage';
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

export const router = createBrowserRouter([
  {
    element: <SessionGate need="authenticated" />,
    children: [{ path: '/', element: <HomePage /> }],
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
