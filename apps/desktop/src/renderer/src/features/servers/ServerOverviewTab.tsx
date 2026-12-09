import { SERVER_ICON_MAX_BYTES, type ServerSummary, updateServerInput } from '@discordia/shared';
import { type FormEvent, useId, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DialogActions } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { ImagePicker } from '../../components/ImagePicker';
import { errorMessage } from '../../lib/apiClient';
import { fieldErrors } from '../auth/fieldErrors';
import { ServerIcon } from './ServerIcon';
import {
  useDeleteServer,
  useRemoveServerIcon,
  useUpdateServer,
  useUploadServerIcon,
} from './queries';

interface Props {
  server: ServerSummary;
  onClose(): void;
}

/** Aba "Visão geral": imagem, nome e apagar o servidor. */
export function ServerOverviewTab({ server, onClose }: Props) {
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
      <ServerImageSection server={server} />

      <form onSubmit={onSubmit} noValidate className="mt-8">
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

/** Imagem do servidor: a escolhida sobe na hora, sem esperar o "Salvar nome". */
function ServerImageSection({ server }: { server: ServerSummary }) {
  const upload = useUploadServerIcon();
  const removeIcon = useRemoveServerIcon();
  const headingId = useId();
  const [error, setError] = useState<string | null>(null);
  const busy = upload.isPending || removeIcon.isPending;
  const pickerInput = useRef<HTMLInputElement>(null);

  async function onPick(file: File) {
    setError(null);
    try {
      await upload.mutateAsync({ serverId: server.id, file });
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível enviar a imagem.'));
    }
  }

  async function onRemove() {
    setError(null);
    try {
      await removeIcon.mutateAsync(server.id);
      // o botão some junto com a imagem: o foco vai para o seletor, dentro do diálogo
      pickerInput.current?.focus();
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível remover a imagem.'));
    }
  }

  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="font-semibold">
        Imagem do servidor
      </h3>
      <div className="mt-3 flex items-center gap-5">
        <div className="size-20 shrink-0 rounded-full bg-night-700 text-chalk-300">
          <ServerIcon server={server} size={80} />
        </div>
        <div className="flex min-w-0 flex-wrap items-start gap-3">
          <ImagePicker
            label={
              upload.isPending ? 'Enviando…' : server.iconUrl ? 'Trocar imagem' : 'Escolher imagem'
            }
            hint="PNG, JPEG ou WebP, até 2 MB."
            maxBytes={SERVER_ICON_MAX_BYTES}
            onPick={(file) => void onPick(file)}
            disabled={busy}
            inputRef={pickerInput}
          />
          {server.iconUrl && (
            <button
              type="button"
              onClick={() => void onRemove()}
              disabled={busy}
              className="rounded-md bg-night-700 px-4 py-2 text-sm font-medium text-chalk-100 transition-colors hover:bg-night-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {removeIcon.isPending ? 'Removendo…' : 'Remover imagem'}
            </button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-coral-400">
          {error}
        </p>
      )}
    </section>
  );
}
