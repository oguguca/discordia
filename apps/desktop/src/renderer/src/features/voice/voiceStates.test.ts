import type { VoiceChannelState } from '@discordia/shared';
import { describe, expect, it } from 'vitest';
import { applyVoiceParticipants, voiceUsersOf } from './voiceStates';

const list: VoiceChannelState[] = [
  { channelId: 'geral', userIds: ['ana'] },
  { channelId: 'jogos', userIds: ['bia', 'leo'] },
];

describe('voiceStates', () => {
  it('replaces a channel list', () => {
    expect(applyVoiceParticipants(list, { channelId: 'geral', userIds: ['ana', 'bia'] })).toEqual([
      { channelId: 'geral', userIds: ['ana', 'bia'] },
      { channelId: 'jogos', userIds: ['bia', 'leo'] },
    ]);
    expect(applyVoiceParticipants(list, { channelId: 'musica', userIds: ['nanda'] })).toEqual([
      ...list,
      { channelId: 'musica', userIds: ['nanda'] },
    ]);
  });

  it('removes a channel when it empties', () => {
    expect(applyVoiceParticipants(list, { channelId: 'jogos', userIds: [] })).toEqual([
      { channelId: 'geral', userIds: ['ana'] },
    ]);
    expect(applyVoiceParticipants(list, { channelId: 'vazio', userIds: [] })).toEqual(list);
  });

  it('leaves an unloaded cache alone', () => {
    expect(applyVoiceParticipants(undefined, { channelId: 'geral', userIds: ['ana'] })).toBe(
      undefined,
    );
  });

  it('voiceUsersOf lists who is in a channel', () => {
    expect(voiceUsersOf(list, 'jogos')).toEqual(['bia', 'leo']);
    expect(voiceUsersOf(list, 'vazio')).toEqual([]);
    expect(voiceUsersOf(undefined, 'geral')).toEqual([]);
  });
});
