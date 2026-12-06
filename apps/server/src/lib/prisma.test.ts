import { describe, expect, it } from 'vitest';
import { strictSslUrl } from './prisma';

describe('strictSslUrl', () => {
  it('upgrades sslmode=require to verify-full', () => {
    const url = strictSslUrl('postgresql://u:p@host/db?sslmode=require&channel_binding=require');
    const params = new URL(url).searchParams;
    expect(params.get('sslmode')).toBe('verify-full');
    expect(params.get('channel_binding')).toBe('require');
  });

  it('keeps urls without sslmode untouched', () => {
    expect(strictSslUrl('postgresql://u:p@localhost:5432/db')).toBe(
      'postgresql://u:p@localhost:5432/db',
    );
  });
});
