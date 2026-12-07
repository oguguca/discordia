import { Eye, EyeOff } from 'lucide-react';
import { type InputHTMLAttributes, useId, useState } from 'react';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export function Field({ label, hint, error, ...input }: FieldProps) {
  const id = useId();
  const [revealed, setRevealed] = useState(false);
  const isPassword = input.type === 'password';
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-chalk-300">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`w-full rounded-md border border-night-400 bg-night-950 px-3 py-2.5 text-chalk-100 placeholder:text-chalk-500 hover:border-chalk-500 focus:border-marigold-400 focus:ring-3 focus:ring-marigold-400/20 focus-visible:outline-none aria-invalid:border-coral-400 ${isPassword ? 'pr-11' : ''}`}
          {...input}
          type={isPassword && revealed ? 'text' : input.type}
        />
        {isPassword && (
          // Como o "olho" das telas de senha do Windows: confere o que foi digitado sem apagar.
          <button
            type="button"
            aria-label="Mostrar senha"
            aria-pressed={revealed}
            onClick={() => setRevealed((r) => !r)}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-chalk-500 hover:text-chalk-100 focus-visible:-outline-offset-2"
          >
            {revealed ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-coral-400">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-chalk-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
