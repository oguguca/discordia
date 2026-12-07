import { describe, expect, it } from 'vitest';
import { createPresence } from './presence';

describe('presence', () => {
  it('reports online only on the first connection', () => {
    const presence = createPresence();
    expect(presence.isOnline('ana')).toBe(false);
    expect(presence.connect('ana')).toBe(true);
    expect(presence.connect('ana')).toBe(false);
    expect(presence.isOnline('ana')).toBe(true);
    expect(presence.isOnline('bia')).toBe(false);
  });

  it('reports offline only when the last connection closes', () => {
    const presence = createPresence();
    presence.connect('ana');
    presence.connect('ana');
    expect(presence.disconnect('ana')).toBe(false);
    expect(presence.isOnline('ana')).toBe(true);
    expect(presence.disconnect('ana')).toBe(true);
    expect(presence.isOnline('ana')).toBe(false);
    expect(presence.disconnect('ana')).toBe(false);
    expect(presence.connect('ana')).toBe(true);
  });
});
