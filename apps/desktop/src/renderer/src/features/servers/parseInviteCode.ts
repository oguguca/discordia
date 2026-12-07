import { INVITE_CODE_ALPHABET, INVITE_CODE_LENGTH } from '@discordia/shared';

/** Mesmo alfabeto da API: sem O, 0, I e 1, que se confundem. */
const CODE = new RegExp(`^[${INVITE_CODE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`);
const LINK = /^discordia:\/\/invite\/([^/]*)\/?$/i;

/** Aceita o código puro ou o link `discordia://invite/<código>`; devolve o código em maiúsculas. */
export function parseInviteCode(input: string): string | null {
  const trimmed = input.trim();
  const code = (LINK.exec(trimmed)?.[1] ?? trimmed).toUpperCase();
  return CODE.test(code) ? code : null;
}
