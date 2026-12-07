import { type ChannelType, type ChannelView, channelName } from '@discordia/shared';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { Dialog, DialogActions } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { errorMessage } from '../../lib/apiClient';
import { useCreateChannel, useUpdateChannel } from '../servers/queries';

/** Criar um canal de um tipo, ou renomear um que já existe. */
export type ChannelDialogMode =
  | { kind: 'create'; serverId: string; type: ChannelType }
  | { kind: 'rename'; channel: ChannelView };

interface Props {
  mode: ChannelDialogMode | null;
  onClose(): void;
}

function titleFor(mode: ChannelDialogMode | null): string {
  if (mode?.kind === 'rename') return 'Renomear canal';
  return mode?.type === 'VOICE' ? 'Criar canal de voz' : 'Criar canal de texto';
}

export function ChannelDialog({ mode, onClose }: Props) {
  return (
    <Dialog open={mode !== null} onClose={onClose} title={titleFor(mode)}>
      {mode && <ChannelForm mode={mode} onClose={onClose} />}
    </Dialog>
  );
}

function ChannelForm({ mode, onClose }: { mode: ChannelDialogMode; onClose(): void }) {
  const navigate = useNavigate();
  const create = useCreateChannel();
  const update = useUpdateChannel();
  const [error, setError] = useState<string | undefined>();
  const pending = create.isPending || update.isPending;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = channelName.safeParse(new FormData(e.currentTarget).get('name'));
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    try {
      if (mode.kind === 'rename') {
        await update.mutateAsync({ channelId: mode.channel.id, name: parsed.data });
        onClose();
        return;
      }
      const channel = await create.mutateAsync({
        serverId: mode.serverId,
        type: mode.type,
        name: parsed.data,
      });
      onClose();
      if (channel.type === 'TEXT') {
        void navigate(`/servers/${channel.serverId}/channels/${channel.id}`);
      }
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível salvar o canal.'));
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <Field
        label="Nome do canal"
        name="name"
        defaultValue={mode.kind === 'rename' ? mode.channel.name : ''}
        maxLength={32}
        autoComplete="off"
        error={error}
        data-autofocus
      />
      <DialogActions>
        <Button type="button" variant="quiet" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? 'Salvando…' : mode.kind === 'rename' ? 'Salvar' : 'Criar canal'}
        </Button>
      </DialogActions>
    </form>
  );
}
