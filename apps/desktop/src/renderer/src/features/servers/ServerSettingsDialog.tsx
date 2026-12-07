import { type ServerSummary, updateServerInput } from '@discordia/shared';
import { type FormEvent, useId, useState } from 'react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Dialog, DialogActions } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { errorMessage } from '../../lib/apiClient';
import { fieldErrors } from '../auth/fieldErrors';
import { useDeleteServer, useUpdateServer } from './queries';

interface Props {
  server: ServerSummary;
  open: boolean;
  onClose(): void;
}

/** Só para o dono: renomear e apagar o servidor. */
export function ServerSettingsDialog({ server, open, onClose }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title="Configurações do servidor">
      <ServerSettingsBody server={server} onClose={onClose} />
    </Dialog>
  );
}

function ServerSettingsBody({ server, onClose }: { server: ServerSummary; onClose(): void }) {
  const update = useUpdateServer();
  const remove = useDeleteServer();
  const [error, setError] = useState<string | undefined>();
  const [confirming, setConfirming] = useState(false);
  const deleteHeadingId = useId();

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = updateServerInput.safeParse({
      name: new FormData(e.currentTarget).get('name'),
    });
    if (!parsed.success) {
      setError(fieldErrors(parsed.error).name);
      return;
    }
    setError(undefined);
    try {
      await update.mutateAsync({ serverId: server.id, ...parsed.data });
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível renomear o servidor.'));
    }
  }

  return (
    <>
      <form onSubmit={onSubmit} noValidate>
        <Field
          label="Nome do servidor"
          name="name"
          defaultValue={server.name}
          maxLength={50}
          error={error}
          data-autofocus
        />
        <DialogActions>
          <Button type="button" variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={update.isPending}>
            {update.isPending ? 'Salvando…' : 'Salvar nome'}
          </Button>
        </DialogActions>
      </form>

      <section aria-labelledby={deleteHeadingId} className="mt-8 border-t border-night-600 pt-6">
        <h3 id={deleteHeadingId} className="font-semibold">
          Apagar servidor
        </h3>
        <p className="mt-1 text-sm text-chalk-300">
          Some para todo mundo, com os canais e todas as mensagens.
        </p>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="mt-4 rounded-md border border-coral-400/60 px-4 py-2 text-sm font-semibold text-coral-400 transition-colors hover:bg-coral-400/10"
        >
          Apagar servidor
        </button>
      </section>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Apagar ${server.name}?`}
        confirmLabel="Apagar servidor"
        onConfirm={() => remove.mutateAsync(server.id)}
      >
        Os canais e todas as mensagens de <strong className="text-chalk-100">{server.name}</strong>{' '}
        serão apagados para todo mundo, e ninguém mais vai conseguir entrar nele. Não dá para
        desfazer.
      </ConfirmDialog>
    </>
  );
}
