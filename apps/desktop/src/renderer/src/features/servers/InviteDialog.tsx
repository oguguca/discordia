import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog, DialogActions } from '../../components/Dialog';
import { errorMessage } from '../../lib/apiClient';
import { useCreateInvite } from './queries';

interface Props {
  serverId: string;
  serverName: string;
  open: boolean;
  onClose(): void;
}

/** Cada abertura gera um convite novo, com os padrões da API (7 dias, sem limite de usos). */
export function InviteDialog({ serverId, serverName, open, onClose }: Props) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Convidar pessoas para ${serverName}`}
      description="Mande o código ou o link para quem você quer chamar."
    >
      <InviteBody serverId={serverId} onClose={onClose} />
    </Dialog>
  );
}

function InviteBody({ serverId, onClose }: { serverId: string; onClose(): void }) {
  const invite = useCreateInvite();
  const { mutate } = invite;
  const requested = useRef(false);

  useEffect(() => {
    // um convite por abertura (o StrictMode roda este efeito duas vezes)
    if (requested.current) return;
    requested.current = true;
    mutate({ serverId });
  }, [mutate, serverId]);

  return (
    <>
      {invite.isPending && <p className="text-sm text-chalk-500">Gerando convite…</p>}
      {invite.isError && (
        <div role="alert" className="text-sm text-coral-400">
          {errorMessage(invite.error, 'Não foi possível gerar o convite.')}{' '}
          <button
            type="button"
            onClick={() => mutate({ serverId })}
            className="font-medium text-chalk-100 underline underline-offset-2"
          >
            Tentar de novo
          </button>
        </div>
      )}
      {invite.data && (
        <>
          <dl className="space-y-4">
            <CopyRow label="Código" value={invite.data.code} large />
            <CopyRow label="Link" value={`discordia://invite/${invite.data.code}`} />
          </dl>
          {invite.data.expiresAt && <p className="mt-3 text-sm text-chalk-500">Vale por 7 dias.</p>}
        </>
      )}
      <DialogActions>
        <Button variant="quiet" onClick={onClose} data-autofocus>
          Fechar
        </Button>
      </DialogActions>
    </>
  );
}

function CopyRow({ label, value, large }: { label: string; value: string; large?: boolean }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await window.discordia.clipboard.writeText(value);
      setState('copied');
    } catch {
      setState('failed');
    }
  }

  return (
    <div>
      <dt className="text-sm font-medium text-chalk-300">{label}</dt>
      <dd className="mt-1.5 flex items-center gap-2 rounded-md border border-night-600 bg-night-950 py-1.5 pr-1.5 pl-3">
        <span
          data-selectable
          className={`min-w-0 flex-1 truncate ${large ? 'text-xl font-semibold tracking-[0.18em] tabular-nums' : 'text-sm text-chalk-100'}`}
        >
          {value}
        </span>
        <button
          type="button"
          onClick={() => void copy()}
          aria-label={`Copiar ${label.toLowerCase()}`}
          className="flex shrink-0 items-center gap-1.5 rounded bg-night-700 px-2.5 py-1.5 text-sm font-medium text-chalk-100 hover:bg-night-600"
        >
          {state === 'copied' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
          <span aria-live="polite">
            {state === 'copied' ? 'Copiado' : state === 'failed' ? 'Não copiou' : 'Copiar'}
          </span>
        </button>
      </dd>
    </div>
  );
}
