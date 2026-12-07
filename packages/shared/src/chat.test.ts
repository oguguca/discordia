import { describe, expect, it } from 'vitest';
import { channelName } from './channels';
import { MESSAGE_MAX_LENGTH, messageContent, messagesQuery } from './messages';
import { createInviteInput, serverName } from './servers';

describe('messageContent', () => {
  it('trims and rejects whitespace-only', () => {
    expect(messageContent.parse('  oi  ')).toBe('oi');
    expect(messageContent.safeParse('   ').success).toBe(false);
  });

  it('accepts 2000 chars and rejects 2001', () => {
    expect(messageContent.safeParse('a'.repeat(MESSAGE_MAX_LENGTH)).success).toBe(true);
    expect(messageContent.safeParse('a'.repeat(MESSAGE_MAX_LENGTH + 1)).success).toBe(false);
  });
});

describe('createInviteInput', () => {
  it('defaults to 7 days and unlimited uses', () => {
    expect(createInviteInput.parse({})).toEqual({ expiresInDays: 7, maxUses: null });
  });

  it('rejects expiresInDays 0 and 31', () => {
    expect(createInviteInput.safeParse({ expiresInDays: 0 }).success).toBe(false);
    expect(createInviteInput.safeParse({ expiresInDays: 31 }).success).toBe(false);
  });
});

describe('serverName', () => {
  it('rejects empty and accepts 50 chars', () => {
    expect(serverName.safeParse('').success).toBe(false);
    expect(serverName.safeParse('a'.repeat(50)).success).toBe(true);
  });
});

describe('channelName', () => {
  it('trims and rejects 33 chars', () => {
    expect(channelName.parse('  geral  ')).toBe('geral');
    expect(channelName.safeParse('a'.repeat(33)).success).toBe(false);
  });
});

describe('messagesQuery', () => {
  it('coerces limit and defaults to 50', () => {
    expect(messagesQuery.parse({ limit: '20' }).limit).toBe(20);
    expect(messagesQuery.parse({}).limit).toBe(50);
  });
});
