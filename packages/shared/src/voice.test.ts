import { describe, expect, it } from 'vitest';
import { channelIdFromRoom, voiceRoomName } from './voice';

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
