import type { ServerSummary } from '@discordia/shared';
import { type KeyboardEvent, useId, useRef, useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { RolesTab } from '../roles/RolesTab';
import { ServerOverviewTab } from './ServerOverviewTab';

interface Props {
  server: ServerSummary;
  open: boolean;
  onClose(): void;
}

const TABS = [
  { key: 'overview', label: 'Visão geral' },
  { key: 'roles', label: 'Cargos' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

/** Só para o dono: imagem, nome, cargos e apagar o servidor. */
export function ServerSettingsDialog({ server, open, onClose }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title="Configurações do servidor" size="lg">
      <ServerSettingsTabs server={server} onClose={onClose} />
    </Dialog>
  );
}

/** Abas no padrão WAI-ARIA: as setas trocam e já mostram a aba, o Tab entra no painel. */
function ServerSettingsTabs({ server, onClose }: { server: ServerSummary; onClose(): void }) {
  const baseId = useId();
  const [active, setActive] = useState<TabKey>('overview');
  const tabRefs = useRef(new Map<TabKey, HTMLButtonElement>());
  const tabId = (key: TabKey) => `${baseId}-tab-${key}`;
  const panelId = (key: TabKey) => `${baseId}-panel-${key}`;

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const index = TABS.findIndex((t) => t.key === active);
    let next: number;
    if (e.key === 'ArrowRight') next = (index + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    else return;
    e.preventDefault();
    const key = TABS[next]?.key;
    if (!key) return;
    setActive(key);
    tabRefs.current.get(key)?.focus();
  }

  return (
    <>
      <div
        role="tablist"
        aria-label="Seções das configurações"
        onKeyDown={onKeyDown}
        className="-mt-1 flex gap-1 border-b border-night-600"
      >
        {TABS.map((tab) => {
          const selected = tab.key === active;
          return (
            <button
              key={tab.key}
              ref={(el) => {
                if (el) tabRefs.current.set(tab.key, el);
                else tabRefs.current.delete(tab.key);
              }}
              type="button"
              role="tab"
              id={tabId(tab.key)}
              aria-selected={selected}
              aria-controls={panelId(tab.key)}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(tab.key)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                selected
                  ? 'border-marigold-400 text-chalk-100'
                  : 'border-transparent text-chalk-300 hover:text-chalk-100'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* os dois painéis ficam montados: trocar de aba não perde o que já foi digitado */}
      <div
        role="tabpanel"
        id={panelId('overview')}
        aria-labelledby={tabId('overview')}
        hidden={active !== 'overview'}
        className="pt-6"
      >
        <ServerOverviewTab server={server} onClose={onClose} />
      </div>
      <div
        role="tabpanel"
        id={panelId('roles')}
        aria-labelledby={tabId('roles')}
        hidden={active !== 'roles'}
        className="pt-6"
      >
        <RolesTab serverId={server.id} />
      </div>
    </>
  );
}
