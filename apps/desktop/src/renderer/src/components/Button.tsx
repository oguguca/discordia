import type { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'quiet';
}

const styles = {
  primary:
    'bg-marigold-400 text-marigold-950 hover:bg-marigold-300 active:bg-marigold-500 font-semibold',
  quiet: 'bg-night-700 text-chalk-100 hover:bg-night-600 font-medium',
};

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <button
      className={`rounded-md px-4 py-2.5 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
