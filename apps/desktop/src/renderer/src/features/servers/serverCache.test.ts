import type { ChannelView, MemberView, ServerDetail } from '@discordia/shared';
import { describe, expect, it } from 'vitest';
import {
  pruneRoleIds,
  removeChannel,
  removeRoleId,
  setMemberRoles,
  setPresence,
  sortMembers,
  upsertChannel,
  upsertMember,
} from './serverCache';

function member(id: string, displayName: string, online: boolean): MemberView {
  return {
    user: { id, displayName, avatarUrl: null, bannerUrl: null },
    role: 'MEMBER',
    joinedAt: '2026-12-06T12:00:00.000Z',
    online,
    roleIds: [],
  };
}

function channel(id: string, type: ChannelView['type'], position: number): ChannelView {
  return { id, serverId: 's1', name: id, type, position };
}

const detail: ServerDetail = {
  id: 's1',
  name: 'Turma',
  ownerId: 'u1',
  iconUrl: null,
  channels: [channel('geral', 'TEXT', 0), channel('voz', 'VOICE', 0)],
};

describe('serverCache', () => {
  it('setPresence flips only the matching user', () => {
    const list = [member('u1', 'Ana', false), member('u2', 'Bia', false)];
    const next = setPresence(list, 'u2', true);
    expect(next.map((m) => m.online)).toEqual([false, true]);
    expect(next[0]).toBe(list[0]);
  });

  it('upsertMember does not duplicate', () => {
    const list = [member('u1', 'Ana', true)];
    const once = upsertMember(list, member('u2', 'Bia', true));
    const twice = upsertMember(once, member('u2', 'Bia Souza', false));
    expect(twice.map((m) => m.user.id)).toEqual(['u1', 'u2']);
    expect(twice[1]).toMatchObject({ user: { displayName: 'Bia Souza' }, online: false });
  });

  it('sortMembers puts online first then by name', () => {
    const list = [
      member('u1', 'Léo', false),
      member('u2', 'bia', true),
      member('u3', 'Ana', false),
      member('u4', 'Ágata', true),
    ];
    expect(sortMembers(list).map((m) => m.user.displayName)).toEqual([
      'Ágata',
      'bia',
      'Ana',
      'Léo',
    ]);
    expect(list[0]?.user.displayName).toBe('Léo');
  });

  it('removeChannel drops the channel', () => {
    const next = removeChannel(detail, 'geral');
    expect(next.channels.map((c) => c.id)).toEqual(['voz']);
    expect(detail.channels).toHaveLength(2);
  });

  it('upsertChannel adds a new channel in position order and replaces an existing one', () => {
    const added = upsertChannel(detail, channel('memes', 'TEXT', 1));
    expect(added.channels.map((c) => c.id)).toEqual(['geral', 'memes', 'voz']);
    const renamed = upsertChannel(added, { ...channel('memes', 'TEXT', 1), name: 'zoeira' });
    expect(renamed.channels.map((c) => c.name)).toEqual(['geral', 'zoeira', 'voz']);
  });
});

describe('role ids', () => {
  const withRoles = (id: string, roleIds: string[]): MemberView => ({
    ...member(id, id, false),
    roleIds,
  });
  const list = [withRoles('a', ['r1', 'r2']), withRoles('b', ['r2'])];

  it('sets the roles of only the target member', () => {
    const next = setMemberRoles(list, 'a', ['r3']);
    expect(next[0]?.roleIds).toEqual(['r3']);
    expect(next[1]).toBe(list[1]);
  });

  it('prunes deleted role ids', () => {
    const next = pruneRoleIds(list, new Set(['r2']));
    expect(next[0]?.roleIds).toEqual(['r2']);
    expect(next[1]).toBe(list[1]);
  });

  it('removes only the deleted role id', () => {
    const next = removeRoleId(list, 'r1');
    expect(next[0]?.roleIds).toEqual(['r2']);
    expect(next[1]).toBe(list[1]);
  });
});
