import { createBrowserRouter, Navigate } from 'react-router';
import { SettingsPage } from './pages/SettingsPage';

export const router = createBrowserRouter([
  { path: '/settings', element: <SettingsPage /> },
  { path: '*', element: <Navigate to="/settings" replace /> },
]);
