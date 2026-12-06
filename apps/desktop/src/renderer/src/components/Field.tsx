import { type InputHTMLAttributes, useId } from 'react';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export function Field({ label, hint, error, ...input }: FieldProps) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-chalk-300">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="mt-1.5 w-full rounded-md border border-night-600 bg-night-950 px-3 py-2.5 text-chalk-100 placeholder:text-chalk-500 hover:border-night-500 focus:border-marigold-400 focus:ring-3 focus:ring-marigold-400/20 focus-visible:outline-none aria-invalid:border-coral-400"
        {...input}
      />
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
