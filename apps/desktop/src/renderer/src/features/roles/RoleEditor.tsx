import { type MemberView, type RoleView, updateRoleInput } from '@discordia/shared';
import { type FormEvent, useId, useState } from 'react';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Field } from '../../components/Field';
import { errorMessage } from '../../lib/apiClient';
import { fieldErrors } from '../auth/fieldErrors';
import { ColorPicker } from './ColorPicker';
import { RoleMembers } from './RoleMembers';
import { useDeleteRole, useUpdateRole } from './queries';

interface Props {
  serverId: string;
  role: RoleView;
  /** Quantas pessoas têm o cargo, para o aviso de apagar. */
  memberCount: number;
  members: MemberView[] | undefined;
  /** A lista de membros não carregou. */
  membersFailed: boolean;
  /** Cargo recém-criado: o nome já vem com o foco e selecionado, pronto para trocar. */
  justCreated: boolean;
  onDeleted(): void;
}

/** Coluna da direita da aba Cargos: nome, cor, membros e apagar o cargo escolhido. */
export function RoleEditor({
  serverId,
  role,
  memberCount,
  members,
  membersFailed,
  justCreated,
  onDeleted,
}: Props) {
  const update = useUpdateRole();
  const remove = useDeleteRole();
  const [name, setName] = useState(role.name);
  const [hex, setHex] = useState(role.color ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const deleteHeadingId = useId();

  const color = hex.trim() === '' ? null : hex.trim();
  const dirty = name.trim() !== role.name || color?.toLowerCase() !== (role.color ?? undefined);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = updateRoleInput.safeParse({ name, color });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    try {
      await update.mutateAsync({ serverId, roleId: role.id, ...parsed.data });
      if (parsed.data.name !== undefined) setName(parsed.data.name);
    } catch (err) {
      setErrors({ form: errorMessage(err, 'Não foi possível salvar o cargo.') });
    }
  }

  return (
    <div>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Field
          label="Nome do cargo"
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          maxLength={32}
          autoComplete="off"
          error={errors.name}
          autoFocus={justCreated}
          onFocus={justCreated ? (e) => e.currentTarget.select() : undefined}
        />
        <ColorPicker
          value={hex}
          onChange={(value) => {
            setHex(value);
            setErrors(({ color: _, ...rest }) => rest);
          }}
          sample={name.trim() || role.name}
          error={errors.color}
        />
        {errors.form && (
          <p role="alert" className="text-sm text-coral-400">
            {errors.form}
          </p>
        )}
        <div className="flex items-center justify-end gap-3">
          <p role="status" className="text-sm text-chalk-500">
            {update.isSuccess && !dirty ? 'Alterações salvas.' : ''}
          </p>
          <Button type="submit" disabled={update.isPending || !dirty}>
            {update.isPending ? 'Salvando…' : 'Salvar alterações'}
          </Button>
        </div>
      </form>

      <RoleMembers serverId={serverId} role={role} members={members} failed={membersFailed} />

      <section aria-labelledby={deleteHeadingId} className="mt-8 border-t border-night-600 pt-6">
        <h3 id={deleteHeadingId} className="font-semibold">
          Apagar cargo
        </h3>
        <p className="mt-1 text-sm text-chalk-300">Some do perfil de todo mundo que o tem.</p>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="mt-4 rounded-md border border-coral-400/60 px-4 py-2 text-sm font-semibold text-coral-400 transition-colors hover:bg-coral-400/10"
        >
          Apagar cargo
        </button>
      </section>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Apagar ${role.name}?`}
        confirmLabel="Apagar cargo"
        onConfirm={async () => {
          await remove.mutateAsync({ serverId, roleId: role.id });
          onDeleted();
        }}
      >
        {members === undefined
          ? 'Ele some para todo mundo.'
          : memberCount === 0
            ? 'Ninguém tem este cargo ainda.'
            : `${memberCount} pessoa(s) têm este cargo. Ele some para todo mundo.`}
      </ConfirmDialog>
    </div>
  );
}
