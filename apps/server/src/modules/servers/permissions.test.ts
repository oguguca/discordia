import { describe, expect, it } from 'vitest';
import { canEditMessage, canManageChannels, canManageServer } from './permissions';

describe('permissions', () => {
  it('only OWNER manages server and channels', () => {
    expect(canManageServer('OWNER')).toBe(true);
    expect(canManageServer('MEMBER')).toBe(false);
    expect(canManageChannels('OWNER')).toBe(true);
    expect(canManageChannels('MEMBER')).toBe(false);
  });

  it('only the author edits a message', () => {
    expect(canEditMessage('user_1', 'user_1')).toBe(true);
    expect(canEditMessage('user_1', 'user_2')).toBe(false);
  });
});
