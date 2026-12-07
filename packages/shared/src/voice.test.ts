import { describe, expect, it } from 'vitest';
import { channelIdFromRoom, isMuteAccelerator, voiceRoomName } from './voice';

describe('voice rooms', () => {
  it('voiceRoomName and channelIdFromRoom round-trip', () => {
    expect(channelIdFromRoom(voiceRoomName('abc'))).toBe('abc');
  });

  it('channelIdFromRoom rejects other rooms', () => {
    expect(channelIdFromRoom('server:abc')).toBeNull();
    expect(channelIdFromRoom('channel:')).toBeNull();
    expect(channelIdFromRoom('')).toBeNull();
  });
});

describe('isMuteAccelerator', () => {
  it('accepts what the renderer can produce', () => {
    for (const v of [
      'CommandOrControl+Shift+M',
      'CommandOrControl+Alt+M',
      'CommandOrControl+Alt+Shift+5',
      'Alt+F1',
      'CommandOrControl+F24',
      'Alt+Shift+Z',
    ]) {
      expect(isMuteAccelerator(v)).toBe(true);
    }
  });

  it('rejects the rest', () => {
    for (const v of [
      'A',
      'Enter',
      'Shift+A',
      'F5',
      'CommandOrControl+',
      '',
      'CommandOrControl+F25',
      'CommandOrControl+a',
      'Shift+CommandOrControl+M',
      'CommandOrControl+Enter',
      'CommandOrControl+MM',
    ]) {
      expect(isMuteAccelerator(v)).toBe(false);
    }
  });
});
