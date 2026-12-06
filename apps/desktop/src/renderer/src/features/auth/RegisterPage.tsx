import { registerInput } from '@discordia/shared';
import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { AuthLayout } from './AuthLayout';
import { fieldErrors } from './fieldErrors';
import { ServerFooter } from './ServerFooter';
import { useAuth } from './useAuth';

export function RegisterPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const parsed = registerInput.safeParse({
      displayName: data.get('displayName'),
      email: data.get('email'),
      password: data.get('password'),
    });
    setFormError(null);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await auth.register(parsed.data);
      void navigate('/', { replace: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível criar a conta');
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <h2 className="font-display text-3xl font-semibold tracking-tight">Criar conta</h2>
      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
        <Field
          label="Nome de exibição"
          name="displayName"
          autoComplete="nickname"
          autoFocus
          hint="É como a turma vai te ver."
          error={errors.displayName}
        />
        <Field label="E-mail" name="email" type="email" autoComplete="email" error={errors.email} />
        <Field
          label="Senha"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="Pelo menos 8 caracteres."
          error={errors.password}
        />
        {formError && (
          <p role="alert" className="text-sm text-coral-400">
            {formError}
          </p>
        )}
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? 'Criando conta…' : 'Criar conta'}
        </Button>
      </form>
      <p className="mt-6 text-sm text-chalk-300">
        Já tem conta?{' '}
        <Link to="/login" className="font-medium text-marigold-400 hover:text-marigold-300">
          Entrar
        </Link>
      </p>
      <ServerFooter />
    </AuthLayout>
  );
}
