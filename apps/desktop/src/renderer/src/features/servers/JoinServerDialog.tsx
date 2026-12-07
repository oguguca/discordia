import { INVITE_CODE_LENGTH } from '@discordia/shared';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { Dialog, DialogActions } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { errorMessage } from '../../lib/apiClient';
import { parseInviteCode } from './parseInviteCode';
import { useJoinServer } from './queries';

interface Props {
  open: boolean;
  onClose(): void;
}

export function JoinServerDialog({ open, onClose }: Props) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Entrar em servidor"
      description="Cole o código ou o link do convite que te mandaram."
    >
      <JoinServerForm onClose={onClose} />
    </Dialog>
  );
}

function JoinServerForm({ onClose }: { onClose(): void }) {
  const navigate = useNavigate();
  const join = useJoinServer();
  const [error, setError] = useState<string | undefined>();

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = parseInviteCode(String(new FormData(e.currentTarget).get('invite') ?? ''));
    if (!code) {
      setError(`Confira o convite: o código tem ${INVITE_CODE_LENGTH} letras e números.`);
      return;
    }
    setError(undefined);
    try {
      const server = await join.mutateAsync(code);
      onClose();
      void navigate(`/servers/${server.id}`);
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível entrar no servidor.'));
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <Field
        label="Código ou link do convite"
        name="invite"
        hint="Ex.: K7QM2XPA ou discordia://invite/K7QM2XPA"
        autoComplete="off"
        spellCheck={false}
        error={error}
        data-autofocus
      />
      <DialogActions>
        <Button type="button" variant="quiet" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={join.isPending}>
          {join.isPending ? 'Entrando…' : 'Entrar'}
        </Button>
      </DialogActions>
    </form>
  );
}
