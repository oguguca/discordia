import type { MessageView } from '@discordia/shared';
import { describe, expect, it } from 'vitest';
import { formatClock, formatMessageTime, isGroupStart } from './messageFormat';

function message(authorId: string, createdAt: Date): MessageView {
  return {
    id: `${authorId}-${createdAt.getTime()}`,
    channelId: 'c1',
    authorId,
    content: 'oi',
    createdAt: createdAt.toISOString(),
    editedAt: null,
  };
}

// datas no fuso local, para o teste valer em qualquer máquina
const at = (day: number, hour: number, minute: number, second = 0) =>
  new Date(2026, 11, day, hour, minute, second);

describe('messageFormat', () => {
  it('groups messages from the same author within 5 minutes', () => {
    const first = message('bia', at(6, 14, 0));
    expect(isGroupStart(undefined, first)).toBe(true);
    expect(isGroupStart(first, message('bia', at(6, 14, 5)))).toBe(false);
    expect(isGroupStart(first, message('bia', at(6, 14, 5, 1)))).toBe(true);
    expect(isGroupStart(first, message('leo', at(6, 14, 1)))).toBe(true);
  });

  it('formats today, yesterday and older dates', () => {
    const now = at(6, 18, 0);
    expect(formatMessageTime(at(6, 14, 32).toISOString(), now)).toBe('hoje às 14:32');
    expect(formatMessageTime(at(5, 9, 5).toISOString(), now)).toBe('ontem às 09:05');
    expect(formatMessageTime(at(3, 23, 59).toISOString(), now)).toBe('03/12/2026 às 23:59');
    expect(formatClock(at(6, 7, 4).toISOString())).toBe('07:04');
  });
});
