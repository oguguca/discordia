import { createServerInput } from '@discordia/shared';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { Dialog, DialogActions } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { errorMessage } from '../../lib/apiClient';
import { fieldErrors } from '../auth/fieldErrors';
import { useCreateServer } from './queries';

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
  const [error, setError] = useState<string | undefined>();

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
    try {
      const server = await create.mutateAsync(parsed.data);
      onClose();
      void navigate(`/servers/${server.id}`);
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível criar o servidor.'));
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <Field label="Nome do servidor" name="name" maxLength={50} error={error} data-autofocus />
      <DialogActions>
        <Button type="button" variant="quiet" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Criando…' : 'Criar servidor'}
        </Button>
      </DialogActions>
    </form>
  );
}
