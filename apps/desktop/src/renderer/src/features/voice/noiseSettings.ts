export type NoiseModel = 'rnnoise' | 'gtcrn';

export interface NoiseSettings {
  /** Supressão de ruído por modelo ligada (o botão do painel). */
  enabled: boolean;
  model: NoiseModel;
  /** Sensibilidade de entrada em dB; `null` = sem porta de ruído. */
  gateDb: number | null;
  /** Último valor da sensibilidade, para religar a porta onde ela estava. */
  lastGateDb: number;
}

export const GATE_MIN_DB = -80;
export const GATE_MAX_DB = -10;
export const DEFAULT_GATE_DB = -50;

export const DEFAULT_NOISE_SETTINGS: NoiseSettings = {
  enabled: true,
  model: 'gtcrn',
  gateDb: DEFAULT_GATE_DB,
  lastGateDb: DEFAULT_GATE_DB,
};

const KEY = 'discordia.noiseSettings';

const isModel = (value: unknown): value is NoiseModel => value === 'rnnoise' || value === 'gtcrn';

const isGateValue = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= GATE_MIN_DB &&
  value <= GATE_MAX_DB;

const isGateDb = (value: unknown): value is number | null => value === null || isGateValue(value);

/** O que está salvo é não confiável: cada campo inválido volta ao padrão. */
export function loadNoiseSettings(storage: Pick<Storage, 'getItem'>): NoiseSettings {
  const defaults = DEFAULT_NOISE_SETTINGS;
  try {
    const raw: unknown = JSON.parse(storage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      const { enabled, model, gateDb, lastGateDb } = raw as Record<string, unknown>;
      return {
        enabled: typeof enabled === 'boolean' ? enabled : defaults.enabled,
        model: isModel(model) ? model : defaults.model,
        gateDb: isGateDb(gateDb) ? gateDb : defaults.gateDb,
        lastGateDb: isGateValue(lastGateDb) ? lastGateDb : defaults.lastGateDb,
      };
    }
  } catch {
    // JSON corrompido: volta ao padrão
  }
  return { ...defaults };
}

export function saveNoiseSettings(
  storage: Pick<Storage, 'setItem'>,
  settings: NoiseSettings,
): void {
  storage.setItem(KEY, JSON.stringify(settings));
}

/** Nome do processador: muda sempre que a configuração muda, para o app saber se recria. */
export function processorName(settings: NoiseSettings): string | null {
  const model = settings.enabled ? settings.model : null;
  if (!model && settings.gateDb === null) return null;
  return `voice:${model ?? 'none'}:${settings.gateDb ?? 'nogate'}`;
}
