import { randomInt } from 'node:crypto';
import { INVITE_CODE_LENGTH } from '@discordia/shared';

/** Sem O, 0, I e 1, que se confundem ao ditar ou copiar à mão. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateInviteCode(): string {
  let code = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += ALPHABET[randomInt(ALPHABET.length)];
  }
  return code;
}
