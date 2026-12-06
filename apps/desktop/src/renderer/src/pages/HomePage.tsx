import { Button } from '../components/Button';
import { useAuth } from '../features/auth/useAuth';

/** Provisória: os servidores e canais chegam no próximo plano. */
export function HomePage() {
  const auth = useAuth();
  return (
    <main className="flex h-full flex-col items-center justify-center gap-6">
      <h1 className="font-display text-4xl font-semibold tracking-tight">
        Olá, {auth.user?.displayName}
      </h1>
      <Button variant="quiet" onClick={() => void auth.logout()}>
        Sair
      </Button>
    </main>
  );
}
