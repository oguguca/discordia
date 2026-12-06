import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';

export function SettingsPage() {
  const config = useQuery({ queryKey: ['config'], queryFn: () => window.discordia.config.get() });

  return (
    <main className="flex h-full items-center justify-center bg-ink-900 p-8">
      <div className="w-full max-w-md rounded-2xl border border-ink-700 bg-ink-850 p-8 shadow-2xl shadow-black/40">
        <h1 className="font-display text-2xl font-semibold tracking-tight">Configurações</h1>
        <p className="mt-1 text-sm text-ink-300">Endereço do servidor do Discordia.</p>
        {config.data ? (
          <ApiUrlForm initialApiUrl={config.data.apiUrl} />
        ) : (
          <p className="mt-6 text-sm text-ink-400">Carregando…</p>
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
      // a janela recarrega depois de salvar
      await window.discordia.config.setApiUrl(apiUrl);
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <label
        htmlFor="api-url"
        className="mt-6 block text-xs font-semibold uppercase tracking-wider text-ink-300"
      >
        URL do servidor
      </label>
      <input
        id="api-url"
        type="url"
        value={apiUrl}
        onChange={(e) => setApiUrl(e.target.value)}
        placeholder="https://discordia.exemplo.com"
        className="mt-2 w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2.5 text-ink-100 placeholder:text-ink-400 focus:border-ember-400 focus:outline-none"
        required
      />
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger-400">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={saving}
        className="mt-6 w-full rounded-lg bg-ember-500 px-4 py-2.5 font-semibold text-white transition hover:bg-ember-400 disabled:opacity-50"
      >
        {saving ? 'Salvando…' : 'Salvar'}
      </button>
    </form>
  );
}

function errorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  // o Electron prefixa erros de IPC com "Error invoking remote method '...': Error: "
  return raw.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}
