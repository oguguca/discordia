import { describe, expect, it } from 'vitest';
import { acceleratorFromKey, formatAccelerator } from './accelerator';

const none = { ctrlKey: false, shiftKey: false, altKey: false, metaKey: false };

describe('accelerator', () => {
  it('Ctrl+Shift+M becomes CommandOrControl+Shift+M', () => {
    expect(
      acceleratorFromKey({ ...none, key: 'M', code: 'KeyM', ctrlKey: true, shiftKey: true }),
    ).toBe('CommandOrControl+Shift+M');
    // pelo `code`: o mesmo resultado em qualquer layout de teclado
    expect(acceleratorFromKey({ ...none, key: '!', code: 'Digit1', altKey: true })).toBe('Alt+1');
    expect(acceleratorFromKey({ ...none, key: 'F13', code: 'F13', ctrlKey: true })).toBe(
      'CommandOrControl+F13',
    );
    expect(
      acceleratorFromKey({ ...none, key: 'k', code: 'KeyK', ctrlKey: true, altKey: true }),
    ).toBe('CommandOrControl+Alt+K');
  });

  it('rejects keys without Ctrl or Alt and lone modifiers', () => {
    expect(acceleratorFromKey({ ...none, key: 'm', code: 'KeyM' })).toBeNull();
    expect(acceleratorFromKey({ ...none, key: 'M', code: 'KeyM', shiftKey: true })).toBeNull();
    expect(
      acceleratorFromKey({ ...none, key: 'Control', code: 'ControlLeft', ctrlKey: true }),
    ).toBeNull();
    expect(
      acceleratorFromKey({
        ...none,
        key: 'Shift',
        code: 'ShiftLeft',
        ctrlKey: true,
        shiftKey: true,
      }),
    ).toBeNull();
    expect(acceleratorFromKey({ ...none, key: ' ', code: 'Space', ctrlKey: true })).toBeNull();
  });

  it('rejects combinations with the Windows key', () => {
    expect(
      acceleratorFromKey({ ...none, key: 'm', code: 'KeyM', ctrlKey: true, metaKey: true }),
    ).toBeNull();
  });

  it('formats CommandOrControl as Ctrl', () => {
    expect(formatAccelerator('CommandOrControl+Shift+M')).toBe('Ctrl+Shift+M');
    expect(formatAccelerator('Alt+1')).toBe('Alt+1');
  });
});
