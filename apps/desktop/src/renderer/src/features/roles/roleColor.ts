import type { MemberView, RoleView } from '@discordia/shared';

/** night-800, o fundo em que os nomes aparecem. */
const BACKGROUND = '#1e1a28';
const MIN_CONTRAST = 4.5;

/** Primeiro cargo de `roles` (já em ordem, o mais alto primeiro) que a pessoa tem e tem cor. */
export function nameColor(roleIds: readonly string[], roles: readonly RoleView[]): string | null {
  for (const role of roles) {
    if (role.color && roleIds.includes(role.id)) return role.color;
  }
  return null;
}

function parse(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(rgb: readonly number[]): string {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste WCAG 2 entre duas cores `#rrggbb`. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Clareia em direção ao branco, de 5% em 5%, até dar contraste legível sobre o fundo escuro. */
export function legibleOnDark(hex: string): string {
  const base = parse(hex);
  let result = toHex(base);
  for (let step = 1; step <= 20 && contrastRatio(result, BACKGROUND) < MIN_CONTRAST; step++) {
    const mix = step * 0.05;
    result = toHex(base.map((c) => c + (255 - c) * mix));
  }
  return result;
}

/** userId para cor já legível; quem não tem cor fica de fora. */
export function nameColorMap(
  members: readonly MemberView[],
  roles: readonly RoleView[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of members) {
    const color = nameColor(m.roleIds, roles);
    if (color) map.set(m.user.id, legibleOnDark(color));
  }
  return map;
}
