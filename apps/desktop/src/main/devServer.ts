/**
 * URL do servidor do Vite em desenvolvimento. Num build empacotado a variável é ignorada:
 * senão, quem abrisse o .exe com ELECTRON_RENDERER_URL definida faria o app carregar
 * qualquer página com acesso ao preload (e à sessão do usuário).
 */
export function resolveDevServerUrl(
  value: string | undefined,
  isPackaged: boolean,
): string | undefined {
  if (isPackaged || !value) return undefined;
  return value;
}
