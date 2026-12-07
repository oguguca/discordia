import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Room } from 'livekit-client';
import { type KeyboardEvent, useEffect, useId, useState } from 'react';
import type { AppConfig } from '../../../../common/ipc';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { acceleratorFromKey, formatAccelerator } from './accelerator';
import { loadDevicePrefs } from './devicePrefs';
import { GATE_MAX_DB, GATE_MIN_DB, type NoiseModel } from './noiseSettings';
import { useVoiceSession, voiceSession } from './voiceSession';

const CONFIG_KEY = ['config'] as const;
const MODIFIER_KEYS = ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'];

interface Props {
  open: boolean;
  onClose(): void;
}

export function VoiceSettingsDialog({ open, onClose }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title="Configurações de voz">
      <div className="space-y-6">
        <DeviceSelect
          kind="audioinput"
          label="Microfone"
          failure="Não foi possível trocar o microfone."
          onPick={voiceSession.setInputDevice}
        />
        <DeviceSelect
          kind="audiooutput"
          label="Saída de áudio"
          failure="Não foi possível trocar a saída de áudio."
          onPick={voiceSession.setOutputDevice}
        />
        <NoiseControls />
        <ShortcutField />
      </div>
    </Dialog>
  );
}

/** Com permissão, os dispositivos vêm com nome; sem microfone, a lista vem sem nomes. */
async function listDevices(kind: MediaDeviceKind): Promise<MediaDeviceInfo[]> {
  try {
    return await Room.getLocalDevices(kind);
  } catch {
    return Room.getLocalDevices(kind, false);
  }
}

function DeviceSelect({
  kind,
  label,
  failure,
  onPick,
}: {
  kind: 'audioinput' | 'audiooutput';
  label: string;
  failure: string;
  onPick(deviceId: string | null): Promise<void>;
}) {
  const id = useId();
  const [devices, setDevices] = useState<MediaDeviceInfo[] | null>(null);
  const [selected, setSelected] = useState(() => {
    const prefs = loadDevicePrefs(localStorage);
    return (kind === 'audioinput' ? prefs.inputId : prefs.outputId) ?? '';
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    listDevices(kind).then(
      (list) => {
        // "default" já é a opção "Padrão do sistema"
        if (active) setDevices(list.filter((d) => d.deviceId !== 'default'));
      },
      () => {
        if (active) setError('Não foi possível listar os dispositivos.');
      },
    );
    return () => {
      active = false;
    };
  }, [kind]);

  async function onChange(deviceId: string) {
    setError(null);
    setBusy(true);
    try {
      await onPick(deviceId === '' ? null : deviceId);
      setSelected(deviceId);
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  // dispositivo salvo que sumiu (desconectado): mostra o padrão
  const value = devices?.some((d) => d.deviceId === selected) ? selected : '';

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-chalk-300">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={!devices || busy}
        onChange={(e) => void onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="mt-1.5 w-full rounded-md border border-night-400 bg-night-950 px-3 py-2.5 text-chalk-100 hover:border-chalk-500 focus:border-marigold-400 focus:ring-3 focus:ring-marigold-400/20 focus-visible:outline-none disabled:opacity-60 aria-invalid:border-coral-400"
      >
        <option value="">Padrão do sistema</option>
        {devices?.map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || `Dispositivo ${i + 1}`}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-coral-400">
          {error}
        </p>
      )}
    </div>
  );
}

function ShortcutField() {
  const client = useQueryClient();
  const config = useQuery({ queryKey: CONFIG_KEY, queryFn: () => window.discordia.config.get() });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(accelerator: string) {
    setError(null);
    setSaving(true);
    try {
      const result = await window.discordia.voice.setMuteShortcut(accelerator);
      if (result.ok) {
        client.setQueryData<AppConfig>(
          CONFIG_KEY,
          (c) => c && { ...c, muteShortcut: result.value },
        );
      } else {
        setError(result.error.message);
      }
    } catch {
      setError('Não foi possível salvar o atalho.');
    } finally {
      setSaving(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    // Tab e Esc continuam navegando e fechando o diálogo
    if (e.key === 'Escape' || (e.key === 'Tab' && !e.ctrlKey && !e.altKey)) return;
    e.preventDefault();
    if (e.repeat || saving || MODIFIER_KEYS.includes(e.key)) return;
    const accelerator = acceleratorFromKey(e);
    if (accelerator) void save(accelerator);
    else setError('Use Ctrl ou Alt junto com uma letra, um número ou uma tecla de F1 a F24.');
  }

  return (
    <Field
      label="Atalho para mutar"
      readOnly
      value={config.data ? formatAccelerator(config.data.muteShortcut) : ''}
      placeholder={config.isError ? 'Não foi possível carregar' : 'Carregando…'}
      onKeyDown={onKeyDown}
      hint={
        saving
          ? 'Salvando…'
          : 'Clique aqui e aperte a nova combinação. Funciona com o app minimizado.'
      }
      error={error ?? undefined}
    />
  );
}

/** Escolha do modelo de supressão de ruído e da sensibilidade de entrada. */
function NoiseControls() {
  const { noise } = useVoiceSession();
  const modelId = useId();
  const gateId = useId();
  const gateOn = noise.gateDb !== null;
  const select =
    'mt-1.5 w-full rounded-md border border-night-400 bg-night-950 px-3 py-2.5 text-chalk-100 hover:border-chalk-500 focus:border-marigold-400 focus-visible:outline-none';
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={modelId} className="block text-sm font-medium text-chalk-300">
          Supressão de ruído
        </label>
        <select
          id={modelId}
          className={select}
          value={noise.enabled ? noise.model : 'off'}
          onChange={(e) => {
            const v = e.target.value;
            if (v === 'off') voiceSession.updateNoise({ enabled: false });
            else voiceSession.updateNoise({ enabled: true, model: v as NoiseModel });
          }}
        >
          <option value="off">Desligada (filtro básico do navegador)</option>
          <option value="rnnoise">RNNoise</option>
          <option value="gtcrn">GTCRN (recomendado)</option>
        </select>
      </div>
      <div>
        <div className="flex items-center justify-between">
          <label htmlFor={gateId} className="block text-sm font-medium text-chalk-300">
            Sensibilidade de entrada
          </label>
          <label className="flex items-center gap-2 text-sm text-chalk-400">
            <input
              type="checkbox"
              checked={gateOn}
              onChange={(e) =>
                voiceSession.updateNoise({ gateDb: e.target.checked ? noise.lastGateDb : null })
              }
            />
            Ligada
          </label>
        </div>
        <input
          id={gateId}
          type="range"
          min={GATE_MIN_DB}
          max={GATE_MAX_DB}
          step={1}
          disabled={!gateOn}
          aria-valuetext={`${noise.gateDb ?? noise.lastGateDb} dB`}
          value={noise.gateDb ?? noise.lastGateDb}
          onChange={(e) => voiceSession.updateNoise({ gateDb: Number(e.target.value) })}
          className="mt-2 w-full disabled:opacity-50"
        />
        <p className="mt-1 text-xs text-chalk-500">
          {gateOn
            ? `${noise.gateDb} dB: sons abaixo disso não são enviados. Aumente até o ruído de fundo parar de passar.`
            : 'Desligada: tudo que o microfone capta é enviado.'}
        </p>
        <p className="mt-1 text-xs text-chalk-500">
          Funciona separada do botão de supressão de ruído do painel.
        </p>
      </div>
    </div>
  );
}
