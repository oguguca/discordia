import { loginInput } from '@discordia/shared';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { AuthLayout } from './AuthLayout';
import { fieldErrors } from './fieldErrors';
import { ServerFooter } from './ServerFooter';
import { useAuth } from './useAuth';

export function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const parsed = loginInput.safeParse({
      email: data.get('email'),
      password: data.get('password'),
      rememberMe: data.get('rememberMe') === 'on',
    });
    setFormError(null);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await auth.login(parsed.data);
      void navigate('/', { replace: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível entrar');
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <h2 className="font-display text-3xl font-semibold tracking-tight">Entrar</h2>
      {auth.notice && (
        <p
          role="status"
          className="mt-4 rounded-md bg-marigold-400/10 px-3 py-2 text-sm text-marigold-300"
        >
          {auth.notice}
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
        <Field
          label="E-mail"
          name="email"
          type="email"
          autoComplete="email"
          autoFocus
          error={errors.email}
        />
        <Field
          label="Senha"
          name="password"
          type="password"
          autoComplete="current-password"
          error={errors.password}
        />
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-chalk-300">
          <input name="rememberMe" type="checkbox" className="size-4 accent-marigold-400" />
          Lembrar de mim
        </label>
        {formError && (
          <p role="alert" className="text-sm text-coral-400">
            {formError}
          </p>
        )}
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
      <p className="mt-6 text-sm text-chalk-300">
        Primeira vez aqui?{' '}
        <Link to="/register" className="font-medium text-marigold-400 hover:text-marigold-300">
          Criar conta
        </Link>
      </p>
      <ServerFooter />
    </AuthLayout>
  );
}
