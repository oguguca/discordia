import { describe, expect, it, vi } from 'vitest';
import { createMuteShortcut } from './muteShortcut';

const OLD = 'CommandOrControl+Shift+M';
const NEW = 'CommandOrControl+Alt+M';

/** Atalhos "do sistema": `taken` já pertencem a outro programa. */
function setup(taken: string[] = []) {
  const registered = new Set<string>();
  let accelerator = OLD;
  const onPress = vi.fn();
  const deps = {
    register: vi.fn((acc: string, _onPress: () => void) => {
      if (taken.includes(acc) || registered.has(acc)) return false;
      registered.add(acc);
      return true;
    }),
    unregister: vi.fn((acc: string) => {
      registered.delete(acc);
    }),
    getAccelerator: () => accelerator,
    onPress,
  };
  const shortcut = createMuteShortcut(deps);
  return {
    shortcut,
    deps,
    registered,
    /** O que o ipc.ts faz quando a troca dá certo: grava o novo no config. */
    save(acc: string) {
      accelerator = acc;
    },
  };
}

describe('createMuteShortcut', () => {
  it('activates once and deactivates', () => {
    const { shortcut, deps, registered } = setup();
    expect(shortcut.activate()).toBe(true);
    expect(shortcut.activate()).toBe(true);
    expect(deps.register).toHaveBeenCalledTimes(1);
    expect(deps.register).toHaveBeenCalledWith(OLD, deps.onPress);
    expect([...registered]).toEqual([OLD]);

    shortcut.deactivate();
    expect(deps.unregister).toHaveBeenCalledWith(OLD);
    expect(registered.size).toBe(0);
  });

  it('reports a shortcut taken by another program', () => {
    const { shortcut, deps } = setup([OLD]);
    expect(shortcut.activate()).toBe(false);
    shortcut.deactivate();
    expect(deps.unregister).not.toHaveBeenCalled();
  });

  it('change swaps the registered shortcut', () => {
    const { shortcut, registered, save } = setup();
    shortcut.activate();
    expect(shortcut.change(NEW)).toEqual({ ok: true });
    save(NEW);
    expect([...registered]).toEqual([NEW]);

    shortcut.deactivate();
    expect(registered.size).toBe(0);
  });

  it('change keeps the old shortcut when the new one fails', () => {
    const { shortcut, registered } = setup([NEW]);
    shortcut.activate();
    expect(shortcut.change(NEW)).toEqual({
      ok: false,
      message: 'Esse atalho está em uso por outro programa ou não é válido.',
    });
    expect([...registered]).toEqual([OLD]);
  });

  it('change checks the new shortcut even while inactive, leaving nothing registered', () => {
    const { shortcut, deps, registered } = setup([NEW]);
    expect(shortcut.change(NEW)).toMatchObject({ ok: false });
    expect(shortcut.change('CommandOrControl+Alt+K')).toEqual({ ok: true });
    expect(deps.register).toHaveBeenCalledWith('CommandOrControl+Alt+K', deps.onPress);
    expect(registered.size).toBe(0);
  });
});
