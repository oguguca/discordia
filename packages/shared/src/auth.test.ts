import { describe, expect, it } from 'vitest';
import { loginInput, registerInput } from './auth';

const valid = { email: 'ana@email.com', password: 'segredo123', displayName: 'Ana' };

describe('registerInput', () => {
  it('normalizes email case and whitespace', () => {
    expect(registerInput.parse({ ...valid, email: ' Ana@Email.COM ' }).email).toBe('ana@email.com');
  });

  it('rejects password shorter than 8', () => {
    expect(registerInput.safeParse({ ...valid, password: '1234567' }).success).toBe(false);
  });

  it('rejects password longer than 72 UTF-8 bytes', () => {
    expect(registerInput.safeParse({ ...valid, password: 'é'.repeat(37) }).success).toBe(false);
    expect(registerInput.safeParse({ ...valid, password: 'a'.repeat(72) }).success).toBe(true);
  });

  it('trims displayName and requires 2-32 chars', () => {
    expect(registerInput.parse({ ...valid, displayName: '  Ana  ' }).displayName).toBe('Ana');
    expect(registerInput.safeParse({ ...valid, displayName: ' A ' }).success).toBe(false);
    expect(registerInput.safeParse({ ...valid, displayName: 'x'.repeat(33) }).success).toBe(false);
  });
});

describe('loginInput', () => {
  it('defaults rememberMe to false', () => {
    expect(loginInput.parse({ email: 'ana@email.com', password: 'x' }).rememberMe).toBe(false);
  });
});
