interface KeyPress {
  key: string;
  code: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

/** Tecla física → nome no accelerator do Electron (letras, números e F1 a F24). */
function keyName(code: string): string | null {
  const letterOrDigit = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(code);
  if (letterOrDigit) return letterOrDigit[1] ?? letterOrDigit[2] ?? null;
  return /^F(?:[1-9]|1[0-9]|2[0-4])$/.test(code) ? code : null;
}

/**
 * Accelerator do Electron para a combinação apertada, ou `null` se não serve como atalho
 * global. Usa o `code` (a posição da tecla), então o resultado não depende do layout.
 * Exige Ctrl ou Alt, para não roubar teclas que a pessoa digita em outros programas; com a
 * tecla Windows, não (o sistema reserva quase todas essas combinações).
 */
export function acceleratorFromKey(e: KeyPress): string | null {
  if ((!e.ctrlKey && !e.altKey) || e.metaKey) return null;
  const key = keyName(e.code);
  if (!key) return null;
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('CommandOrControl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

/** Para mostrar na tela: CommandOrControl+Shift+M → Ctrl+Shift+M. */
export function formatAccelerator(accelerator: string): string {
  return accelerator
    .split('+')
    .map((part) => (part === 'CommandOrControl' || part === 'CmdOrCtrl' ? 'Ctrl' : part))
    .join('+');
}
