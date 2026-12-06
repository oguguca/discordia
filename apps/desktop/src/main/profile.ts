const PROFILE_PATTERN = /^[a-z0-9-]{1,20}$/;

/**
 * Pasta de dados do app. Em desenvolvimento, DISCORDIA_PROFILE=b usa uma pasta separada,
 * o que permite abrir duas instâncias (dois usuários) no mesmo PC: o lock de instância
 * única do Electron é por pasta de dados.
 */
export function resolveUserDataDir(
  baseDir: string,
  profile: string | undefined,
  isPackaged: boolean,
): string {
  if (isPackaged || !profile) return baseDir;
  if (!PROFILE_PATTERN.test(profile)) {
    throw new Error(`DISCORDIA_PROFILE inválido: "${profile}" (use a-z, 0-9 e -, até 20)`);
  }
  return `${baseDir}-${profile}`;
}
