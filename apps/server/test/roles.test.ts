import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeRealtime } from './fakeRealtime';
import {
  addMember,
  bearer,
  createServerAs,
  createTestContext,
  resetDatabase,
  signUp,
} from './helpers';

const { app, prisma, realtime } = createTestContext();

beforeEach(async () => {
  await resetDatabase(prisma);
  resetFakeRealtime(realtime);
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

function createRole(token: string, serverId: string, body: object) {
  return request(app).post(`/servers/${serverId}/roles`).set(bearer(token)).send(body);
}

function listRoles(token: string, serverId: string) {
  return request(app).get(`/servers/${serverId}/roles`).set(bearer(token));
}

function reorder(token: string, serverId: string, roleIds: string[]) {
  return request(app).put(`/servers/${serverId}/roles/order`).set(bearer(token)).send({ roleIds });
}

describe('roles', () => {
  it('owner creates roles; newest is on top', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    resetFakeRealtime(realtime);

    const a = await createRole(ana.token, server.id, { name: 'A' });
    expect(a.status).toBe(201);
    expect(a.body).toEqual({
      id: expect.any(String),
      serverId: server.id,
      name: 'A',
      color: null,
      position: 0,
    });
    const b = await createRole(ana.token, server.id, { name: 'B', color: '#FF0000' });
    expect(b.body).toMatchObject({ name: 'B', color: '#ff0000', position: 1 });

    const list = await listRoles(ana.token, server.id);
    expect(list.status).toBe(200);
    expect(list.body).toEqual([b.body, a.body]);
    expect(realtime.emitted).toEqual([
      {
        serverId: server.id,
        event: 'roles:updated',
        payload: { serverId: server.id, roles: [a.body] },
      },
      {
        serverId: server.id,
        event: 'roles:updated',
        payload: { serverId: server.id, roles: [b.body, a.body] },
      },
    ]);
  });

  it('member can list but not write', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const caio = await signUp(app, 'Caio');
    const server = await createServerAs(app, ana.token);
    await addMember(prisma, server.id, bia.user.id);
    const role = await createRole(ana.token, server.id, { name: 'A' });

    expect((await listRoles(bia.token, server.id)).status).toBe(200);
    const base = `/servers/${server.id}/roles`;
    expect((await createRole(bia.token, server.id, { name: 'X' })).status).toBe(403);
    expect(
      (
        await request(app)
          .patch(`${base}/${role.body.id}`)
          .set(bearer(bia.token))
          .send({ name: 'X' })
      ).status,
    ).toBe(403);
    expect(
      (await request(app).delete(`${base}/${role.body.id}`).set(bearer(bia.token))).status,
    ).toBe(403);
    expect((await reorder(bia.token, server.id, [role.body.id])).status).toBe(403);

    expect((await listRoles(caio.token, server.id)).status).toBe(404);
    expect((await createRole(caio.token, server.id, { name: 'X' })).status).toBe(404);
  });

  it('updates name and color', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const role = await createRole(ana.token, server.id, { name: 'A', color: '#111111' });
    const url = `/servers/${server.id}/roles/${role.body.id}`;
    resetFakeRealtime(realtime);

    const colored = await request(app).patch(url).set(bearer(ana.token)).send({ color: '#ABCDEF' });
    expect(colored.status).toBe(200);
    expect(colored.body).toMatchObject({ name: 'A', color: '#abcdef' });
    expect(realtime.emitted).toEqual([
      {
        serverId: server.id,
        event: 'roles:updated',
        payload: { serverId: server.id, roles: [colored.body] },
      },
    ]);

    const cleared = await request(app).patch(url).set(bearer(ana.token)).send({ color: null });
    expect(cleared.body).toMatchObject({ name: 'A', color: null });
    const renamed = await request(app).patch(url).set(bearer(ana.token)).send({ name: ' Mods ' });
    expect(renamed.body).toMatchObject({ name: 'Mods', color: null });
  });

  it('caps roles at 50', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    await prisma.role.createMany({
      data: Array.from({ length: 50 }, (_, i) => ({
        serverId: server.id,
        name: `R${i}`,
        position: i,
      })),
    });
    const res = await createRole(ana.token, server.id, { name: 'Extra' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'VALIDATION',
      message: 'O servidor pode ter no máximo 50 cargos',
    });
    expect(await prisma.role.count({ where: { serverId: server.id } })).toBe(50);
  });

  it('reorders by full list', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const a = (await createRole(ana.token, server.id, { name: 'A' })).body;
    const b = (await createRole(ana.token, server.id, { name: 'B' })).body;
    const c = (await createRole(ana.token, server.id, { name: 'C' })).body;
    resetFakeRealtime(realtime);

    const res = await reorder(ana.token, server.id, [c.id, a.id, b.id]);
    expect(res.status).toBe(200);
    expect(res.body.map((r: { name: string }) => r.name)).toEqual(['C', 'A', 'B']);
    expect(res.body.map((r: { position: number }) => r.position)).toEqual([2, 1, 0]);
    const list = await listRoles(ana.token, server.id);
    expect(list.body).toEqual(res.body);
    expect(realtime.emitted).toEqual([
      {
        serverId: server.id,
        event: 'roles:updated',
        payload: { serverId: server.id, roles: res.body },
      },
    ]);
  });

  it('rejects partial, duplicated or foreign reorder lists', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    const other = await createServerAs(app, bia.token, 'Outro');
    const a = (await createRole(ana.token, server.id, { name: 'A' })).body;
    const b = (await createRole(ana.token, server.id, { name: 'B' })).body;
    const foreign = (await createRole(bia.token, other.id, { name: 'F' })).body;
    const before = (await listRoles(ana.token, server.id)).body;
    resetFakeRealtime(realtime);

    const partial = await reorder(ana.token, server.id, [a.id]);
    expect(partial.status).toBe(409);
    expect(partial.body.error).toMatchObject({
      code: 'CONFLICT',
      message: 'Os cargos mudaram. Tente de novo.',
    });
    expect((await listRoles(ana.token, server.id)).body).toEqual(before);

    expect((await reorder(ana.token, server.id, [a.id, a.id, b.id])).status).toBe(400);
    expect((await listRoles(ana.token, server.id)).body).toEqual(before);

    expect((await reorder(ana.token, server.id, [a.id, foreign.id])).status).toBe(409);
    expect((await listRoles(ana.token, server.id)).body).toEqual(before);
    expect(realtime.emitted).toEqual([]);
  });

  it('role ids from another server are 404', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    const other = await createServerAs(app, bia.token, 'Outro');
    const foreign = (await createRole(bia.token, other.id, { name: 'F' })).body;
    const url = `/servers/${server.id}/roles/${foreign.id}`;

    const patch = await request(app).patch(url).set(bearer(ana.token)).send({ name: 'X' });
    expect(patch.status).toBe(404);
    expect(patch.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Cargo não encontrado' });
    expect((await request(app).delete(url).set(bearer(ana.token))).status).toBe(404);
    expect((await listRoles(bia.token, other.id)).body).toEqual([foreign]);
  });

  it('deleting a role removes its assignments', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    await addMember(prisma, server.id, bia.user.id);
    const role = (await createRole(ana.token, server.id, { name: 'A' })).body;
    await prisma.roleAssignment.create({
      data: { serverId: server.id, userId: bia.user.id, roleId: role.id },
    });
    const members = async () =>
      (await request(app).get(`/servers/${server.id}/members`).set(bearer(ana.token))).body;
    const biaOf = (list: { user: { id: string }; roleIds: string[] }[]) =>
      list.find((m) => m.user.id === bia.user.id);
    expect(biaOf(await members())?.roleIds).toEqual([role.id]);
    resetFakeRealtime(realtime);

    const del = await request(app)
      .delete(`/servers/${server.id}/roles/${role.id}`)
      .set(bearer(ana.token));
    expect(del.status).toBe(204);
    expect(biaOf(await members())?.roleIds).toEqual([]);
    expect(realtime.emitted).toEqual([
      { serverId: server.id, event: 'roles:updated', payload: { serverId: server.id, roles: [] } },
    ]);
  });

  it('deleting the server deletes its roles', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    await createRole(ana.token, server.id, { name: 'A' });
    const del = await request(app).delete(`/servers/${server.id}`).set(bearer(ana.token));
    expect(del.status).toBe(204);
    expect(await prisma.role.count({ where: { serverId: server.id } })).toBe(0);
  });

  it('reorders 50 roles in one go', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    await prisma.role.createMany({
      data: Array.from({ length: 50 }, (_, i) => ({
        serverId: server.id,
        name: `R${i}`,
        position: i,
      })),
    });
    const ids = (await listRoles(ana.token, server.id)).body.map((r: { id: string }) => r.id);
    const reversed = [...ids].reverse();
    const res = await reorder(ana.token, server.id, reversed);
    expect(res.status).toBe(200);
    expect(res.body.map((r: { id: string }) => r.id)).toEqual(reversed);
    expect(res.body.map((r: { position: number }) => r.position)).toEqual(
      Array.from({ length: 50 }, (_, i) => 49 - i),
    );
    expect((await listRoles(ana.token, server.id)).body).toEqual(res.body);
  });

  it('concurrent creates never exceed 50 roles', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    await prisma.role.createMany({
      data: Array.from({ length: 49 }, (_, i) => ({
        serverId: server.id,
        name: `R${i}`,
        position: i,
      })),
    });
    const results = await Promise.all(
      [1, 2, 3, 4].map((n) => createRole(ana.token, server.id, { name: `N${n}` })),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 400)).toHaveLength(3);
    expect(await prisma.role.count({ where: { serverId: server.id } })).toBe(50);
  });

  it('non-members get 404 on update, delete and reorder', async () => {
    const ana = await signUp(app, 'Ana');
    const caio = await signUp(app, 'Caio');
    const server = await createServerAs(app, ana.token);
    const role = (await createRole(ana.token, server.id, { name: 'A' })).body;
    const url = `/servers/${server.id}/roles/${role.id}`;
    expect((await request(app).patch(url).set(bearer(caio.token)).send({ name: 'X' })).status).toBe(
      404,
    );
    expect((await request(app).delete(url).set(bearer(caio.token))).status).toBe(404);
    expect((await reorder(caio.token, server.id, [role.id])).status).toBe(404);
  });

  describe('assignments', () => {
    const roleUrl = (serverId: string, userId: string, roleId: string) =>
      `/servers/${serverId}/members/${userId}/roles/${roleId}`;
    const give = (token: string, serverId: string, userId: string, roleId: string) =>
      request(app)
        .put(roleUrl(serverId, userId, roleId))
        .set(bearer(token));
    const take = (token: string, serverId: string, userId: string, roleId: string) =>
      request(app)
        .delete(roleUrl(serverId, userId, roleId))
        .set(bearer(token));

    it('owner gives several roles; ids come highest first', async () => {
      const ana = await signUp(app, 'Ana');
      const bia = await signUp(app, 'Bia');
      const server = await createServerAs(app, ana.token);
      await addMember(prisma, server.id, bia.user.id);
      const a = (await createRole(ana.token, server.id, { name: 'A' })).body;
      const b = (await createRole(ana.token, server.id, { name: 'B' })).body;
      resetFakeRealtime(realtime);

      expect((await give(ana.token, server.id, bia.user.id, a.id)).status).toBe(200);
      const res = await give(ana.token, server.id, bia.user.id, b.id);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ userId: bia.user.id, roleIds: [b.id, a.id] });

      const members = await request(app)
        .get(`/servers/${server.id}/members`)
        .set(bearer(ana.token));
      const biaView = members.body.find((m: { user: { id: string } }) => m.user.id === bia.user.id);
      expect(biaView.roleIds).toEqual([b.id, a.id]);
      expect(realtime.emitted.at(-1)).toEqual({
        serverId: server.id,
        event: 'member:roles',
        payload: { serverId: server.id, userId: bia.user.id, roleIds: [b.id, a.id] },
      });
    });

    it('owner can give roles to themself', async () => {
      const ana = await signUp(app, 'Ana');
      const server = await createServerAs(app, ana.token);
      const a = (await createRole(ana.token, server.id, { name: 'A' })).body;
      const res = await give(ana.token, server.id, ana.user.id, a.id);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ userId: ana.user.id, roleIds: [a.id] });
    });

    it('giving twice or removing twice is harmless', async () => {
      const ana = await signUp(app, 'Ana');
      const bia = await signUp(app, 'Bia');
      const server = await createServerAs(app, ana.token);
      await addMember(prisma, server.id, bia.user.id);
      const a = (await createRole(ana.token, server.id, { name: 'A' })).body;

      await give(ana.token, server.id, bia.user.id, a.id);
      const again = await give(ana.token, server.id, bia.user.id, a.id);
      expect(again.status).toBe(200);
      expect(again.body.roleIds).toEqual([a.id]);

      expect((await take(ana.token, server.id, bia.user.id, a.id)).body.roleIds).toEqual([]);
      const twice = await take(ana.token, server.id, bia.user.id, a.id);
      expect(twice.status).toBe(200);
      expect(twice.body).toEqual({ userId: bia.user.id, roleIds: [] });
    });

    it('member cannot give roles; outsiders and foreign roles get 404', async () => {
      const ana = await signUp(app, 'Ana');
      const bia = await signUp(app, 'Bia');
      const caio = await signUp(app, 'Caio');
      const server = await createServerAs(app, ana.token);
      const other = await createServerAs(app, ana.token, 'Outro');
      await addMember(prisma, server.id, bia.user.id);
      const a = (await createRole(ana.token, server.id, { name: 'A' })).body;
      const foreign = (await createRole(ana.token, other.id, { name: 'F' })).body;

      expect((await give(bia.token, server.id, bia.user.id, a.id)).status).toBe(403);
      expect((await take(bia.token, server.id, bia.user.id, a.id)).status).toBe(403);

      const noMember = await give(ana.token, server.id, caio.user.id, a.id);
      expect(noMember.status).toBe(404);
      expect(noMember.body.error.message).toBe('Membro não encontrado');

      const noRole = await give(ana.token, server.id, bia.user.id, foreign.id);
      expect(noRole.status).toBe(404);
      expect(noRole.body.error.message).toBe('Cargo não encontrado');
      expect((await take(ana.token, server.id, bia.user.id, foreign.id)).status).toBe(404);
    });

    it('a member who leaves loses their roles', async () => {
      const ana = await signUp(app, 'Ana');
      const bia = await signUp(app, 'Bia');
      const server = await createServerAs(app, ana.token);
      await addMember(prisma, server.id, bia.user.id);
      const a = (await createRole(ana.token, server.id, { name: 'A' })).body;
      await give(ana.token, server.id, bia.user.id, a.id);

      await prisma.member.delete({
        where: { serverId_userId: { serverId: server.id, userId: bia.user.id } },
      });
      await addMember(prisma, server.id, bia.user.id);
      const members = await request(app)
        .get(`/servers/${server.id}/members`)
        .set(bearer(ana.token));
      const biaView = members.body.find((m: { user: { id: string } }) => m.user.id === bia.user.id);
      expect(biaView.roleIds).toEqual([]);
    });

    it('a role or member deleted during the assign is a 404, not a 500', async () => {
      const ana = await signUp(app, 'Ana');
      const bia = await signUp(app, 'Bia');
      const server = await createServerAs(app, ana.token);
      await addMember(prisma, server.id, bia.user.id);
      const a = (await createRole(ana.token, server.id, { name: 'A' })).body;
      const b = (await createRole(ana.token, server.id, { name: 'B' })).body;
      const createMany = prisma.roleAssignment.createMany.bind(prisma.roleAssignment);
      const spy = vi.spyOn(prisma.roleAssignment, 'createMany');

      // Apagados entre a checagem de acesso e a escrita.
      spy.mockImplementationOnce((async (args: Parameters<typeof createMany>[0]) => {
        await prisma.role.delete({ where: { id: a.id } });
        return createMany(args);
      }) as never);
      const roleGone = await give(ana.token, server.id, bia.user.id, a.id);
      expect(roleGone.status).toBe(404);
      expect(roleGone.body.error.message).toBe('Cargo não encontrado');

      spy.mockImplementationOnce((async (args: Parameters<typeof createMany>[0]) => {
        await prisma.member.delete({
          where: { serverId_userId: { serverId: server.id, userId: bia.user.id } },
        });
        return createMany(args);
      }) as never);
      const memberGone = await give(ana.token, server.id, bia.user.id, b.id);
      expect(memberGone.status).toBe(404);
      expect(memberGone.body.error.message).toBe('Membro não encontrado');
    });
  });

  it('a role deleted during an edit or delete is a 404, not a 500', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const role = (await createRole(ana.token, server.id, { name: 'A' })).body;
    const url = `/servers/${server.id}/roles/${role.id}`;
    const update = prisma.role.update.bind(prisma.role);
    const remove = prisma.role.delete.bind(prisma.role);
    vi.spyOn(prisma.role, 'update').mockImplementationOnce((async (
      args: Parameters<typeof update>[0],
    ) => {
      await remove({ where: { id: role.id } });
      return update(args);
    }) as never);
    const edited = await request(app).patch(url).set(bearer(ana.token)).send({ name: 'X' });
    expect(edited.status).toBe(404);
    expect(edited.body.error.message).toBe('Cargo não encontrado');

    const other = (await createRole(ana.token, server.id, { name: 'B' })).body;
    vi.spyOn(prisma.role, 'delete').mockImplementationOnce((async (
      args: Parameters<typeof remove>[0],
    ) => {
      await remove(args);
      return remove(args);
    }) as never);
    const deleted = await request(app)
      .delete(`/servers/${server.id}/roles/${other.id}`)
      .set(bearer(ana.token));
    expect(deleted.status).toBe(404);
    expect(deleted.body.error.message).toBe('Cargo não encontrado');
  });
});
