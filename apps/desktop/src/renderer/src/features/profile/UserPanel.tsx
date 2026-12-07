import { LogOut, Settings } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { IconButton } from '../../components/IconButton';
import { useAuth } from '../auth/useAuth';
import { ProfileDialog } from './ProfileDialog';

/** Canto inferior esquerdo: quem está usando o app, editar perfil e sair. */
export function UserPanel() {
  const auth = useAuth();
  const [editing, setEditing] = useState(false);
  if (!auth.user) return null;

  return (
    <div className="flex items-center gap-2.5 border-t border-night-950/60 bg-night-900/70 px-3 py-2.5">
      <Avatar user={auth.user} size={32} />
      <p className="min-w-0 flex-1 truncate text-sm font-semibold" title={auth.user.displayName}>
        {auth.user.displayName}
      </p>
      <IconButton label="Editar perfil" onClick={() => setEditing(true)}>
        <Settings size={18} aria-hidden />
      </IconButton>
      <IconButton label="Sair" onClick={() => void auth.logout()}>
        <LogOut size={18} aria-hidden />
      </IconButton>
      <ProfileDialog open={editing} onClose={() => setEditing(false)} />
    </div>
  );
}
