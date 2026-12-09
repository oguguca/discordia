import { SERVER_ICON_MAX_BYTES, createServerInput } from '@discordia/shared';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { Dialog, DialogActions } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { ImagePicker } from '../../components/ImagePicker';
import { errorMessage } from '../../lib/apiClient';
import { fieldErrors } from '../auth/fieldErrors';
import { ServerIcon } from './ServerIcon';
import { useCreateServer, useUploadServerIcon } from './queries';

interface Props {
  open: boolean;
  onClose(): void;
}

export function CreateServerDialog({ open, onClose }: Props) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Criar servidor"
      description="Um lugar para a sua turma conversar. Dá para mudar o nome depois."
    >
      <CreateServerForm onClose={onClose} />
    </Dialog>
  );
}

function CreateServerForm({ onClose }: { onClose(): void }) {
  const navigate = useNavigate();
  const create = useCreateServer();
  const uploadIcon = useUploadServerIcon();
  const [error, setError] = useState<string | undefined>();
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const closeRef = useRef<HTMLDivElement>(null);
  // Escape ou o fundo fecham o diálogo no meio do envio: nesse caso não navega nem avisa
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (iconFailed) closeRef.current?.querySelector('button')?.focus();
  }, [iconFailed]);

  // a prévia é um blob: libera a anterior quando troca ou quando o diálogo fecha
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  function onPick(picked: File) {
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = createServerInput.safeParse({
      name: new FormData(e.currentTarget).get('name'),
    });
    if (!parsed.success) {
      setError(fieldErrors(parsed.error).name);
      return;
    }
    setError(undefined);
    setBusy(true);
    let serverId: string;
    try {
      serverId = (await create.mutateAsync(parsed.data)).id;
    } catch (err) {
      if (!mounted.current) return;
      setError(errorMessage(err, 'Não foi possível criar o servidor.'));
      setBusy(false);
      return;
    }
    if (file) {
      try {
        await uploadIcon.mutateAsync({ serverId, file });
      } catch {
        if (!mounted.current) return;
        // o servidor já existe: leva para ele e avisa aqui, sem criar de novo
        void navigate(`/servers/${serverId}`);
        setIconFailed(true);
        setBusy(false);
        return;
      }
    }
    if (!mounted.current) return;
    onClose();
    void navigate(`/servers/${serverId}`);
  }

  if (iconFailed) {
    return (
      <div ref={closeRef}>
        <p role="alert" className="text-sm text-coral-400">
          O servidor foi criado, mas a imagem não foi enviada. Tente de novo nas configurações do
          servidor.
        </p>
        <DialogActions>
          <Button type="button" onClick={onClose}>
            Fechar
          </Button>
        </DialogActions>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="mb-5 flex items-center gap-5">
        <div className="size-20 shrink-0 rounded-full bg-night-800 text-chalk-300">
          <ServerIcon server={{ name, iconUrl: preview }} size={80} />
        </div>
        <ImagePicker
          label="Imagem do servidor (opcional)"
          hint="PNG, JPEG ou WebP, até 2 MB."
          maxBytes={SERVER_ICON_MAX_BYTES}
          onPick={onPick}
        />
      </div>
      <Field
        label="Nome do servidor"
        name="name"
        maxLength={50}
        error={error}
        onChange={(e) => setName(e.currentTarget.value)}
        data-autofocus
      />
      <DialogActions>
        <Button type="button" variant="quiet" onClick={onClose} disabled={busy}>
          Cancelar
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Criando…' : 'Criar servidor'}
        </Button>
      </DialogActions>
    </form>
  );
}
