import type { RoleView } from '@discordia/shared';
import { MutationObserver, QueryClient } from '@tanstack/query-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { qk } from '../../lib/queryClient';
import { reorderRolesOptions } from './queries';

vi.mock('../../lib/api', () => ({ api: { request: vi.fn() } }));

const role = (id: string, position: number): RoleView => ({
  id,
  serverId: 's1',
  name: id,
  color: null,
  position,
});

/** Lista na ordem dada, com as posições que a API devolveria. */
const ordered = (...ids: string[]) => ids.map((id, i) => role(id, ids.length - 1 - i));

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const ids = (client: QueryClient) =>
  client.getQueryData<RoleView[]>(qk.roles('s1'))?.map((r) => r.id);

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('reorder roles', () => {
  const request = vi.mocked(api.request);
  let client: QueryClient;

  beforeEach(() => {
    request.mockReset();
    client = new QueryClient();
    client.setQueryData(qk.roles('s1'), ordered('a', 'b', 'c'));
  });

  function reorder(roleIds: string[]) {
    const observer = new MutationObserver(client, reorderRolesOptions(client));
    return observer.mutate({ serverId: 's1', roleIds }).catch(() => undefined);
  }

  it('sends one reorder at a time and keeps the newest order on screen', async () => {
    const first = deferred<RoleView[]>();
    const second = deferred<RoleView[]>();
    request.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    const one = reorder(['b', 'a', 'c']);
    const two = reorder(['b', 'c', 'a']);
    await flush();
    expect(ids(client)).toEqual(['b', 'c', 'a']);
    // o segundo pedido espera o primeiro terminar
    expect(request).toHaveBeenCalledTimes(1);

    first.resolve(ordered('b', 'a', 'c'));
    await one;
    await flush();
    // a resposta do primeiro não volta a lista para uma ordem velha
    expect(ids(client)).toEqual(['b', 'c', 'a']);
    expect(request).toHaveBeenCalledTimes(2);

    second.resolve(ordered('b', 'c', 'a'));
    await two;
    expect(ids(client)).toEqual(['b', 'c', 'a']);
  });

  it('a failed reorder does not overwrite newer data with its snapshot', async () => {
    const pending = deferred<RoleView[]>();
    request.mockReturnValueOnce(pending.promise);
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    const done = reorder(['c', 'b', 'a']);
    await flush();
    // chega pelo socket uma mudança feita em outro lugar
    client.setQueryData(qk.roles('s1'), ordered('a', 'b', 'c', 'd'));
    pending.reject(new Error('409'));
    await done;

    expect(ids(client)).toEqual(['a', 'b', 'c', 'd']);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: qk.roles('s1') });
  });
});
