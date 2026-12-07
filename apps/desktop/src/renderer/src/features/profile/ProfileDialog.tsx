import { type AuthUser, updateProfileInput } from '@discordia/shared';
import { type ChangeEvent, type FormEvent, useEffect, useId, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { Dialog, DialogActions } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { errorMessage } from '../../lib/apiClient';
import { fieldErrors } from '../auth/fieldErrors';
import { useSession } from '../auth/sessionStore';
import { useUpdateProfile, useUploadAvatar } from '../servers/queries';

/** Os mesmos limites da API, para avisar antes de enviar. */
const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

interface Props {
  open: boolean;
  onClose(): void;
}

export function ProfileDialog({ open, onClose }: Props) {
  const { user } = useSession();
  return (
    <Dialog open={open} onClose={onClose} title="Seu perfil">
      {user && <ProfileForm user={user} onClose={onClose} />}
    </Dialog>
  );
}

function ProfileForm({ user, onClose }: { user: AuthUser; onClose(): void }) {
  const updateProfile = useUpdateProfile();
  const uploadAvatar = useUploadAvatar();
  const photoHintId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ displayName?: string; photo?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  // a prévia é um blob: libera a anterior quando troca ou quando o diálogo fecha
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!picked) return;
    if (!AVATAR_TYPES.includes(picked.type)) {
      setErrors({ photo: 'Use uma imagem PNG, JPEG ou WebP' });
      return;
    }
    if (picked.size > AVATAR_MAX_BYTES) {
      setErrors({ photo: 'Arquivo grande demais (máximo de 2 MB)' });
      return;
    }
    setErrors({});
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = updateProfileInput.safeParse({
      displayName: new FormData(e.currentTarget).get('displayName'),
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      if (parsed.data.displayName !== user.displayName) {
        await updateProfile.mutateAsync(parsed.data);
      }
      if (file) await uploadAvatar.mutateAsync(file);
      onClose();
    } catch (err) {
      setErrors({ form: errorMessage(err, 'Não foi possível salvar o perfil.') });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <div className="flex items-center gap-5">
        <Avatar user={{ ...user, avatarUrl: preview ?? user.avatarUrl }} size={80} />
        <div className="min-w-0">
          <label className="inline-flex cursor-pointer rounded-md bg-night-700 px-4 py-2 text-sm font-medium text-chalk-100 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-marigold-400 hover:bg-night-600">
            {file ? 'Trocar foto' : 'Escolher foto'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={onPick}
              aria-describedby={photoHintId}
              className="sr-only"
            />
          </label>
          <p
            id={photoHintId}
            aria-live="polite"
            className={`mt-2 text-sm ${errors.photo ? 'text-coral-400' : 'text-chalk-500'}`}
          >
            {errors.photo ?? 'PNG, JPEG ou WebP, até 2 MB.'}
          </p>
        </div>
      </div>
      <Field
        label="Nome de exibição"
        name="displayName"
        defaultValue={user.displayName}
        maxLength={32}
        autoComplete="nickname"
        error={errors.displayName}
        data-autofocus
      />
      {errors.form && (
        <p role="alert" className="text-sm text-coral-400">
          {errors.form}
        </p>
      )}
      <DialogActions>
        <Button type="button" variant="quiet" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Salvando…' : 'Salvar'}
        </Button>
      </DialogActions>
    </form>
  );
}
