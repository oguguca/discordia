interface MuteShortcutDeps {
  /** false: em uso por outro programa ou accelerator inválido. */
  register(accelerator: string, onPress: () => void): boolean;
  unregister(accelerator: string): void;
  /** Atalho salvo no config. */
  getAccelerator(): string;
  onPress(): void;
}

export type ChangeShortcutResult = { ok: true } | { ok: false; message: string };

const UNAVAILABLE = 'Esse atalho está em uso por outro programa ou não é válido.';

/**
 * Atalho global de mutar. Fica registrado só enquanto o usuário está numa chamada: fora
 * dela, a combinação continua livre para os outros programas.
 */
export function createMuteShortcut(deps: MuteShortcutDeps) {
  /** O accelerator registrado agora (`null` quando inativo). */
  let registered: string | null = null;

  return {
    /** Já ativo → true sem registrar de novo. */
    activate(): boolean {
      if (registered !== null) return true;
      const accelerator = deps.getAccelerator();
      if (!deps.register(accelerator, deps.onPress)) return false;
      registered = accelerator;
      return true;
    },

    deactivate(): void {
      if (registered === null) return;
      deps.unregister(registered);
      registered = null;
    },

    /** Quem chama grava o novo accelerator no config quando dá certo. */
    change(accelerator: string): ChangeShortcutResult {
      const previous = registered;
      if (previous === null) {
        // inativo: registra e solta na hora, só para conferir se a combinação está livre
        if (!deps.register(accelerator, deps.onPress)) return { ok: false, message: UNAVAILABLE };
        deps.unregister(accelerator);
        return { ok: true };
      }
      deps.unregister(previous);
      if (deps.register(accelerator, deps.onPress)) {
        registered = accelerator;
        return { ok: true };
      }
      registered = deps.register(previous, deps.onPress) ? previous : null;
      return { ok: false, message: UNAVAILABLE };
    },
  };
}

export type MuteShortcut = ReturnType<typeof createMuteShortcut>;
