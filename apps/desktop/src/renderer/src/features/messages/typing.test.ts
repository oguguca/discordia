import { TYPING_THROTTLE_MS, TYPING_TTL_MS } from '@discordia/shared';
import { describe, expect, it, vi } from 'vitest';
import { createTypingTracker, shouldEmitTyping, typingText } from './typing';

function setup() {
  let time = 0;
  const tracker = createTypingTracker(() => time);
  return {
    tracker,
    at(ms: number) {
      time = ms;
    },
  };
}

describe('typing', () => {
  it('expires a typist after 5 s', () => {
    const { tracker, at } = setup();
    tracker.add('c1', 'bia');
    at(TYPING_TTL_MS - 1);
    expect(tracker.active('c1')).toEqual(['bia']);
    expect(tracker.active('c2')).toEqual([]);
    at(TYPING_TTL_MS);
    expect(tracker.active('c1')).toEqual([]);
  });

  it('remove clears a typist immediately', () => {
    const { tracker } = setup();
    tracker.add('c1', 'bia');
    tracker.add('c1', 'leo');
    tracker.remove('c1', 'bia');
    expect(tracker.active('c1')).toEqual(['leo']);
  });

  it('notifies subscribers on add and remove', () => {
    const { tracker } = setup();
    const listener = vi.fn();
    const unsubscribe = tracker.subscribe(listener);
    tracker.add('c1', 'bia');
    tracker.remove('c1', 'bia');
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    tracker.add('c1', 'bia');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('typingText for 1, 2 and 3+ names', () => {
    expect(typingText([])).toBeNull();
    expect(typingText(['Bia'])).toBe('Bia está digitando…');
    expect(typingText(['Bia', 'Léo'])).toBe('Bia e Léo estão digitando…');
    expect(typingText(['Bia', 'Léo', 'Nanda'])).toBe('Várias pessoas estão digitando…');
  });

  it('shouldEmitTyping throttles to 3 s', () => {
    expect(shouldEmitTyping(null, 0)).toBe(true);
    expect(shouldEmitTyping(1000, 1000 + TYPING_THROTTLE_MS - 1)).toBe(false);
    expect(shouldEmitTyping(1000, 1000 + TYPING_THROTTLE_MS)).toBe(true);
  });
});
