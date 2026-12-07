import type { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'quiet' | 'danger';
}

const styles = {
  primary:
    'bg-marigold-400 text-marigold-950 hover:bg-marigold-300 active:bg-marigold-500 font-semibold',
  quiet: 'bg-night-700 text-chalk-100 hover:bg-night-600 font-medium',
  /** Só para o que apaga de vez (confirmado num ConfirmDialog). */
  danger: 'bg-coral-400 text-night-950 hover:bg-coral-400/85 font-semibold',
};

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <button
      className={`rounded-md px-4 py-2.5 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
