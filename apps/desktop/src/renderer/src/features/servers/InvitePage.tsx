import { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button } from '../../components/Button';
import { errorMessage } from '../../lib/apiClient';
import { parseInviteCode } from './parseInviteCode';
import { useJoinServer } from './queries';

/** `/invite/:code`: entra no servidor pelo convite e abre o servidor. */
export function InvitePage() {
  const { code: raw = '' } = useParams();
  const navigate = useNavigate();
  const join = useJoinServer();
  const { mutate } = join;
  const code = parseInviteCode(raw);
  const started = useRef(false);

  useEffect(() => {
    // entra uma vez só (o StrictMode roda este efeito duas vezes)
    if (!code || started.current) return;
    started.current = true;
    mutate(code, {
      onSuccess: (server) => void navigate(`/servers/${server.id}`, { replace: true }),
    });
  }, [code, mutate, navigate]);

  const error = !code
    ? 'Convite inválido'
    : join.isError
      ? errorMessage(join.error, 'Não foi possível entrar no servidor.')
      : null;

  return (
    <div className="flex h-full items-center justify-center p-10">
      {error ? (
        <div className="max-w-sm">
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            Não deu para entrar
          </h1>
          <p role="alert" className="mt-3 text-chalk-300">
            {error}
          </p>
          <Button
            variant="quiet"
            className="mt-6"
            onClick={() => void navigate('/', { replace: true })}
          >
            Voltar
          </Button>
        </div>
      ) : (
        <p role="status" className="text-chalk-300">
          Entrando no servidor…
        </p>
      )}
    </div>
  );
}
