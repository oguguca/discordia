import {
  AVATAR_MAX_BYTES,
  type AuthUser,
  BANNER_MAX_BYTES,
  updateProfileInput,
} from '@discordia/shared';
import { type FormEvent, useEffect, useState } from 'react';
import { Avatar } from '../../components/Avatar';
import { Button } from '../../components/Button';
import { Dialog, DialogActions } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { ImagePicker } from '../../components/ImagePicker';
import { errorMessage } from '../../lib/apiClient';
import { fieldErrors } from '../auth/fieldErrors';
import { useSession } from '../auth/sessionStore';
import {
  useRemoveBanner,
  useUpdateProfile,
  useUploadAvatar,
  useUploadBanner,
} from '../servers/queries';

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
  const uploadBanner = useUploadBanner();
  const removeBanner = useRemoveBanner();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [bannerRemoved, setBannerRemoved] = useState(false);
  const [errors, setErrors] = useState<{ displayName?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  // as prévias são blobs: libera a anterior quando troca ou quando o diálogo fecha
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);
  useEffect(() => {
    if (!bannerPreview) return;
    return () => URL.revokeObjectURL(bannerPreview);
  }, [bannerPreview]);

  function onPickAvatar(picked: File) {
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
  }

  function onPickBanner(picked: File) {
    setBannerFile(picked);
    setBannerPreview(URL.createObjectURL(picked));
    setBannerRemoved(false);
  }

  function onRemoveBanner() {
    setBannerFile(null);
    setBannerPreview(null);
    setBannerRemoved(true);
  }

  const bannerSrc = bannerRemoved ? null : (bannerPreview ?? user.bannerUrl);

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
      if (bannerFile) await uploadBanner.mutateAsync(bannerFile);
      else if (bannerRemoved) await removeBanner.mutateAsync();
      onClose();
    } catch (err) {
      setErrors({ form: errorMessage(err, 'Não foi possível salvar o perfil.') });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <div>
        <div className="h-[120px] overflow-hidden rounded-lg bg-night-600">
          {bannerSrc && <img src={bannerSrc} alt="" className="size-full object-cover" />}
        </div>
        <div className="mt-3 flex flex-wrap items-start gap-3">
          <ImagePicker
            label="Escolher banner"
            hint="PNG, JPEG ou WebP, até 4 MB."
            maxBytes={BANNER_MAX_BYTES}
            onPick={onPickBanner}
          />
          {user.bannerUrl && !bannerRemoved && (
            <Button type="button" variant="quiet" onClick={onRemoveBanner}>
              Remover banner
            </Button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-5">
        <Avatar user={{ ...user, avatarUrl: preview ?? user.avatarUrl }} size={80} />
        <ImagePicker
          label={file ? 'Trocar foto' : 'Escolher foto'}
          hint="PNG, JPEG ou WebP, até 2 MB."
          maxBytes={AVATAR_MAX_BYTES}
          onPick={onPickAvatar}
        />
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
