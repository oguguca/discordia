/** Microfone e saída escolhidos (`null` = padrão do sistema). Ficam só neste PC. */
export interface DevicePrefs {
  inputId: string | null;
  outputId: string | null;
}

const KEY = 'discordia.voice.devices';

const idOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);

export function loadDevicePrefs(storage: Pick<Storage, 'getItem'>): DevicePrefs {
  try {
    const raw: unknown = JSON.parse(storage.getItem(KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      const { inputId, outputId } = raw as Record<string, unknown>;
      return { inputId: idOrNull(inputId), outputId: idOrNull(outputId) };
    }
  } catch {
    // JSON corrompido: volta ao padrão do sistema
  }
  return { inputId: null, outputId: null };
}

export function saveDevicePrefs(storage: Pick<Storage, 'setItem'>, prefs: DevicePrefs): void {
  storage.setItem(KEY, JSON.stringify(prefs));
}
