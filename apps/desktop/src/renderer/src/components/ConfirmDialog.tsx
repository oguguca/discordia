import { type ReactNode, useState } from 'react';
import { errorMessage } from '../lib/apiClient';
import { Button } from './Button';
import { Dialog, DialogActions } from './Dialog';

interface ConfirmDialogProps {
  open: boolean;
  onClose(): void;
  /** Pergunta que nomeia o que será apagado, ex.: "Apagar #geral?". */
  title: string;
  /** As consequências, em uma ou duas frases. */
  children: ReactNode;
  confirmLabel: string;
  /** Fecha sozinho quando termina; se falhar, mostra o erro e continua aberto. */
  onConfirm(): Promise<unknown>;
}

/** Confirmação para tudo que apaga. O foco começa em "Cancelar". */
export function ConfirmDialog({ open, onClose, title, children, ...rest }: ConfirmDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <ConfirmBody onClose={onClose} {...rest}>
        {children}
      </ConfirmBody>
    </Dialog>
  );
}

function ConfirmBody({
  onClose,
  children,
  confirmLabel,
  onConfirm,
}: Omit<ConfirmDialogProps, 'open' | 'title'>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível apagar. Tente de novo.'));
      setBusy(false);
    }
  }

  return (
    <>
      <div className="text-sm text-chalk-300">{children}</div>
      {error && (
        <p role="alert" className="mt-4 text-sm text-coral-400">
          {error}
        </p>
      )}
      <DialogActions>
        <Button variant="quiet" onClick={onClose} data-autofocus>
          Cancelar
        </Button>
        <Button variant="danger" onClick={() => void confirm()} disabled={busy}>
          {busy ? 'Apagando…' : confirmLabel}
        </Button>
      </DialogActions>
    </>
  );
}
