import type { ButtonHTMLAttributes } from 'react';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Nome do botão para leitores de tela e dica ao passar o mouse. */
  label: string;
}

/** Botão só com ícone: o rótulo vai em `aria-label` e `title`. */
export function IconButton({ label, className = '', ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid size-8 shrink-0 place-items-center rounded-md text-chalk-300 transition-colors hover:bg-night-700 hover:text-chalk-100 ${className}`}
      {...props}
    />
  );
}
