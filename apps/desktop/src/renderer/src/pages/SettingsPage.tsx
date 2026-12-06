import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../components/Button';
import { Field } from '../components/Field';

export function SettingsPage() {
  const navigate = useNavigate();
  const config = useQuery({ queryKey: ['config'], queryFn: () => window.discordia.config.get() });

  return (
    <main className="flex h-full items-center justify-center bg-night-900 p-8">
      <div className="w-full max-w-md">
        <button
          type="button"
          onClick={() => void navigate(-1)}
          className="flex items-center gap-1.5 text-sm text-chalk-300 hover:text-chalk-100"
        >
          <ArrowLeft size={16} />
          Voltar
        </button>
        <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight">Servidor</h1>
        <p className="mt-2 text-chalk-300">
          Endereço do servidor do Discordia que a sua turma usa. Ao trocar, você sai da conta atual.
        </p>
        {config.data ? (
          <ApiUrlForm initialApiUrl={config.data.apiUrl} />
        ) : (
          <p className="mt-8 text-sm text-chalk-500">Carregando…</p>
        )}
      </div>
    </main>
  );
}

function ApiUrlForm({ initialApiUrl }: { initialApiUrl: string }) {
  const [apiUrl, setApiUrl] = useState(initialApiUrl);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      // o processo main salva, encerra a sessão e recarrega a janela
      await window.discordia.config.setApiUrl(apiUrl);
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-8 space-y-6">
      <Field
        label="URL do servidor"
        type="url"
        value={apiUrl}
        onChange={(e) => setApiUrl(e.target.value)}
        placeholder="https://discordia.exemplo.com"
        error={error ?? undefined}
      />
      <Button type="submit" disabled={saving || apiUrl === initialApiUrl}>
        {saving ? 'Salvando…' : 'Salvar servidor'}
      </Button>
    </form>
  );
}

function errorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  // o Electron prefixa erros de IPC com "Error invoking remote method '...': Error: "
  return raw.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}
