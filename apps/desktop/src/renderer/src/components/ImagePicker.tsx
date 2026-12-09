import { imageFileError } from '@discordia/shared';
import { type ChangeEvent, useId, useState } from 'react';

interface Props {
  label: string;
  hint: string;
  maxBytes: number;
  onPick(file: File): void;
  /** Erro vindo de fora (envio recusado, por exemplo); a checagem local tem prioridade. */
  error?: string;
}

/** Botão de escolher imagem com a checagem de tipo e tamanho e o texto de ajuda. */
export function ImagePicker({ label, hint, maxBytes, onPick, error }: Props) {
  const hintId = useId();
  const [pickError, setPickError] = useState<string | null>(null);
  const message = pickError ?? error;

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!picked) return;
    const problem = imageFileError(picked, maxBytes);
    setPickError(problem);
    if (!problem) onPick(picked);
  }

  return (
    <div className="min-w-0">
      <label className="inline-flex cursor-pointer rounded-md bg-night-700 px-4 py-2 text-sm font-medium text-chalk-100 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-marigold-400 hover:bg-night-600">
        {label}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={onChange}
          aria-describedby={hintId}
          className="sr-only"
        />
      </label>
      <p
        id={hintId}
        aria-live="polite"
        className={`mt-2 text-sm ${message ? 'text-coral-400' : 'text-chalk-500'}`}
      >
        {message ?? hint}
      </p>
    </div>
  );
}
