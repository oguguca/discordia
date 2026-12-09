import { X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { IconButton } from './IconButton';

interface DialogProps {
  open: boolean;
  onClose(): void;
  title: string;
  description?: ReactNode;
  /** `lg` para telas com mais de uma coluna, como as configurações do servidor. */
  size?: 'md' | 'lg';
  children: ReactNode;
}

const widths = {
  md: 'w-[min(28rem,calc(100vw-2rem))]',
  lg: 'w-[min(48rem,calc(100vw-2rem))]',
};

/**
 * `<dialog>` nativo aberto com `showModal()`: o foco fica preso dentro e o Esc fecha. O
 * conteúdo só existe enquanto está aberto, então cada abertura começa do zero. Um elemento
 * com `data-autofocus` recebe o foco inicial.
 */
export function Dialog({ open, onClose, title, description, size = 'md', children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={(e) => {
        // o React propaga o `close` de um diálogo aninhado até este: só o nosso fecha
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className={`m-auto ${widths[size]} rounded-xl border border-night-600 bg-night-800 text-chalk-100 shadow-2xl shadow-black/50 transition-[opacity,scale] duration-150 backdrop:bg-night-950/75 motion-reduce:transition-none starting:open:scale-[0.98] starting:open:opacity-0`}
    >
      {open && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="font-display text-xl font-semibold tracking-tight">
              {title}
            </h2>
            <IconButton label="Fechar" onClick={onClose} className="-mt-1 -mr-2">
              <X size={18} aria-hidden />
            </IconButton>
          </div>
          {description && (
            <p id={descriptionId} className="mt-2 text-sm text-chalk-300">
              {description}
            </p>
          )}
          <div className="mt-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}

/** Rodapé com os botões do diálogo, alinhados à direita. */
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="mt-6 flex justify-end gap-3">{children}</div>;
}
