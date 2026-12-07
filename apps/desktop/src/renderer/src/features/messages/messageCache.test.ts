import type { MessagePage, MessageView } from '@discordia/shared';
import type { InfiniteData } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { addMessage, removeMessage, replaceMessage } from './messageCache';

function message(id: string, content = id): MessageView {
  return {
    id,
    channelId: 'c1',
    authorId: 'u1',
    content,
    createdAt: '2026-12-06T12:00:00.000Z',
    editedAt: null,
  };
}

/** Duas páginas: a primeira com as mais novas (m4, m3), a segunda com as antigas (m2, m1). */
function twoPages(): InfiniteData<MessagePage, string | undefined> {
  return {
    pages: [
      { messages: [message('m4'), message('m3')], hasMore: true },
      { messages: [message('m2'), message('m1')], hasMore: false },
    ],
    pageParams: [undefined, 'm3'],
  };
}

const ids = (data: InfiniteData<MessagePage, string | undefined>) =>
  data.pages.map((p) => p.messages.map((m) => m.id));

describe('messageCache', () => {
  it('addMessage prepends once even if delivered twice', () => {
    const once = addMessage(twoPages(), message('m5'));
    const twice = addMessage(once, message('m5'));
    expect(ids(twice)).toEqual([
      ['m5', 'm4', 'm3'],
      ['m2', 'm1'],
    ]);
    expect(twice).toBe(once);
    expect(addMessage(once, message('m1'))).toBe(once);
  });

  it('replaceMessage updates content and editedAt in any page', () => {
    const edited = { ...message('m2', 'editada'), editedAt: '2026-12-06T12:05:00.000Z' };
    const next = replaceMessage(twoPages(), edited);
    expect(next.pages[1]?.messages[0]).toEqual(edited);
    expect(ids(next)).toEqual(ids(twoPages()));
  });

  it('removeMessage removes from any page', () => {
    expect(ids(removeMessage(twoPages(), 'm4'))).toEqual([['m3'], ['m2', 'm1']]);
    expect(ids(removeMessage(twoPages(), 'm1'))).toEqual([['m4', 'm3'], ['m2']]);
  });
});
