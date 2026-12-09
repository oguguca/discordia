/** Nova ordem com o item de `from` levado para `to`; não altera a lista recebida. */
export function moveRole(ids: readonly string[], from: number, to: number): string[] {
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return [...ids];
  next.splice(to, 0, moved);
  return next;
}
