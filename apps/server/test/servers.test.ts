import { existsSync } from 'node:fs';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetFakeRealtime } from './fakeRealtime';
import {
  addMember,
  bearer,
  createServerAs,
  createTestContext,
  resetDatabase,
  signUp,
} from './helpers';

const { app, env, prisma, realtime } = createTestContext();

beforeEach(async () => {
  await resetDatabase(prisma);
  resetFakeRealtime(realtime);
});

afterAll(async () => {
  await prisma.$disconnect();
  await rm(env.UPLOADS_DIR, { recursive: true, force: true });
});

describe('servers', () => {
  it('creates a server with default channels and owner membership', async () => {
    const ana = await signUp(app, 'Ana');
    const res = await request(app)
      .post('/servers')
      .set(bearer(ana.token))
      .send({ name: '  Amigos  ' });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      name: 'Amigos',
      ownerId: ana.user.id,
      iconUrl: null,
      channels: [
        { id: expect.any(String), serverId: res.body.id, name: 'geral', type: 'TEXT', position: 0 },
        {
          id: expect.any(String),
          serverId: res.body.id,
          name: 'Geral',
          type: 'VOICE',
          position: 0,
        },
      ],
    });
    const member = await prisma.member.findUnique({
      where: { serverId_userId: { serverId: res.body.id, userId: ana.user.id } },
    });
    expect(member?.role).toBe('OWNER');
    expect(realtime.joined).toEqual([[ana.user.id, res.body.id]]);

    const invalid = await request(app).post('/servers').set(bearer(ana.token)).send({ name: ' ' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION');
    expect((await request(app).post('/servers').send({ name: 'X' })).status).toBe(401);
  });

  it('lists only servers the user belongs to', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const first = await createServerAs(app, ana.token, 'Primeiro');
    await createServerAs(app, bia.token, 'Da Bia');
    const second = await createServerAs(app, ana.token, 'Segundo');

    const res = await request(app).get('/servers').set(bearer(ana.token));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { id: first.id, name: 'Primeiro', ownerId: ana.user.id, iconUrl: null },
      { id: second.id, name: 'Segundo', ownerId: ana.user.id, iconUrl: null },
    ]);
  });

  it('hides a server from non-members with 404', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    const asBia = bearer(bia.token);

    const responses = await Promise.all([
      request(app).get(`/servers/${server.id}`).set(asBia),
      request(app).get(`/servers/${server.id}/members`).set(asBia),
      request(app).patch(`/servers/${server.id}`).set(asBia).send({ name: 'Meu' }),
      request(app).delete(`/servers/${server.id}`).set(asBia),
      request(app).post(`/servers/${server.id}/invites`).set(asBia).send({}),
      request(app).get('/servers/nao-existe').set(asBia),
    ]);
    for (const res of responses) {
      expect(res.status).toBe(404);
      expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: 'Servidor não encontrado' });
    }

    const own = await request(app).get(`/servers/${server.id}`).set(bearer(ana.token));
    expect(own.status).toBe(200);
    expect(own.body.channels.map((c: { name: string }) => c.name)).toEqual(['geral', 'Geral']);
  });

  it('lets only the owner rename and delete (403 for members)', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    await addMember(prisma, server.id, bia.user.id);

    const forbidden = [
      await request(app).patch(`/servers/${server.id}`).set(bearer(bia.token)).send({ name: 'X' }),
      await request(app).delete(`/servers/${server.id}`).set(bearer(bia.token)),
    ];
    for (const res of forbidden) {
      expect(res.status).toBe(403);
      expect(res.body.error).toEqual({
        code: 'FORBIDDEN',
        message: 'Só o dono do servidor pode fazer isso',
      });
    }

    const renamed = await request(app)
      .patch(`/servers/${server.id}`)
      .set(bearer(ana.token))
      .send({ name: 'Novo nome' });
    expect(renamed.status).toBe(200);
    expect(renamed.body).toEqual({
      id: server.id,
      name: 'Novo nome',
      ownerId: ana.user.id,
      iconUrl: null,
    });
    expect(realtime.emitted).toEqual([
      { serverId: server.id, event: 'server:updated', payload: { server: renamed.body } },
    ]);

    const deleted = await request(app).delete(`/servers/${server.id}`).set(bearer(ana.token));
    expect(deleted.status).toBe(204);
    expect((await request(app).get(`/servers/${server.id}`).set(bearer(ana.token))).status).toBe(
      404,
    );
  });

  it('delete emits server:deleted and closes the room', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);

    await request(app).delete(`/servers/${server.id}`).set(bearer(ana.token)).expect(204);

    expect(realtime.emitted).toEqual([
      { serverId: server.id, event: 'server:deleted', payload: { serverId: server.id } },
    ]);
    expect(realtime.closed).toEqual([server.id]);
    expect(await prisma.channel.count({ where: { serverId: server.id } })).toBe(0);
  });

  it('lists members with the online flag', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    await addMember(prisma, server.id, bia.user.id);
    realtime.online.add(bia.user.id);

    const res = await request(app).get(`/servers/${server.id}/members`).set(bearer(bia.token));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        user: { id: ana.user.id, displayName: 'Ana', avatarUrl: null, bannerUrl: null },
        role: 'OWNER',
        joinedAt: expect.any(String),
        online: false,
        roleIds: [],
      },
      {
        user: { id: bia.user.id, displayName: 'Bia', avatarUrl: null, bannerUrl: null },
        role: 'MEMBER',
        joinedAt: expect.any(String),
        online: true,
        roleIds: [],
      },
    ]);
  });
});

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('resto do png'),
]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('resto do jpeg')]);

function putIcon(token: string, serverId: string, bytes: Buffer, contentType = 'image/png') {
  return request(app)
    .put(`/servers/${serverId}/icon`)
    .set(bearer(token))
    .set('Content-Type', contentType)
    .send(bytes);
}

async function iconFiles(): Promise<string[]> {
  return readdir(join(env.UPLOADS_DIR, 'icons')).catch(() => []);
}

function fileOf(url: string) {
  return join(env.UPLOADS_DIR, url.slice(`${env.PUBLIC_URL}/uploads/`.length));
}

describe('server icon', () => {
  it('owner sets, replaces and removes the server icon', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token, 'Amigos');

    const res = await putIcon(ana.token, server.id, PNG);
    expect(res.status).toBe(200);
    const first = res.body.iconUrl;
    expect(first).toMatch(
      new RegExp(`^${env.PUBLIC_URL}/uploads/icons/${server.id}-[0-9a-f]{8}\\.png$`),
    );
    expect(existsSync(fileOf(first))).toBe(true);
    expect(realtime.emitted).toEqual([
      {
        serverId: server.id,
        event: 'server:updated',
        payload: {
          server: { id: server.id, name: 'Amigos', ownerId: ana.user.id, iconUrl: first },
        },
      },
    ]);

    const again = await putIcon(ana.token, server.id, JPEG, 'image/jpeg');
    expect(again.status).toBe(200);
    const second = again.body.iconUrl;
    expect(second).toMatch(/\.jpeg$/);
    expect(existsSync(fileOf(second))).toBe(true);
    expect(existsSync(fileOf(first))).toBe(false);
    expect(realtime.emitted).toHaveLength(2);

    const list = await request(app).get('/servers').set(bearer(ana.token));
    expect(list.body[0].iconUrl).toBe(second);

    const removed = await request(app).delete(`/servers/${server.id}/icon`).set(bearer(ana.token));
    expect(removed.status).toBe(200);
    expect(removed.body.iconUrl).toBeNull();
    expect(existsSync(fileOf(second))).toBe(false);
    expect(realtime.emitted).toHaveLength(3);
    expect(realtime.emitted[2]).toMatchObject({
      event: 'server:updated',
      payload: { server: { iconUrl: null } },
    });
  });

  it('member cannot change the icon, non-member gets 404', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const caio = await signUp(app, 'Caio');
    const server = await createServerAs(app, ana.token);
    await addMember(prisma, server.id, bia.user.id);

    expect((await putIcon(bia.token, server.id, PNG)).status).toBe(403);
    expect(
      (await request(app).delete(`/servers/${server.id}/icon`).set(bearer(bia.token))).status,
    ).toBe(403);
    expect((await putIcon(caio.token, server.id, PNG)).status).toBe(404);
    expect(
      (await request(app).delete(`/servers/${server.id}/icon`).set(bearer(caio.token))).status,
    ).toBe(404);
  });

  it('rejects a 2 MB + 1 icon', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const big = Buffer.alloc(2 * 1024 * 1024 + 1);
    PNG.copy(big);

    const res = await putIcon(ana.token, server.id, big);
    expect(res.status).toBe(413);
    expect(res.body.error.message).toBe('Arquivo grande demais (máximo de 2 MB)');
  });

  it('deleting the server deletes its icon file', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const url = (await putIcon(ana.token, server.id, PNG)).body.iconUrl;
    expect(existsSync(fileOf(url))).toBe(true);

    const res = await request(app).delete(`/servers/${server.id}`).set(bearer(ana.token));
    expect(res.status).toBe(204);
    expect(existsSync(fileOf(url))).toBe(false);
  });

  it('concurrent icon uploads and removals leave no orphan file', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const results = await Promise.all([
      ...Array.from({ length: 6 }, () => putIcon(ana.token, server.id, PNG)),
      request(app).delete(`/servers/${server.id}/icon`).set(bearer(ana.token)),
      request(app).delete(`/servers/${server.id}/icon`).set(bearer(ana.token)),
    ]);
    expect(results.every((r) => r.status === 200)).toBe(true);

    const row = await prisma.server.findUniqueOrThrow({ where: { id: server.id } });
    const files = (await iconFiles()).filter((f) => f.startsWith(`${server.id}-`));
    expect(files.map((f) => `icons/${f}`)).toEqual(row.iconPath ? [row.iconPath] : []);
  });

  it('a server deleted by another request during the delete is a 404, not a 500', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const remove = prisma.server.delete.bind(prisma.server);
    const spy = vi.spyOn(prisma.server, 'delete').mockImplementationOnce((async (
      args: Parameters<typeof remove>[0],
    ) => {
      await remove(args);
      return remove(args);
    }) as never);

    const res = await request(app).delete(`/servers/${server.id}`).set(bearer(ana.token));
    spy.mockRestore();
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Servidor não encontrado');
  });

  it('icon uploads racing the server delete leave no file', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const results = await Promise.all([
      ...Array.from({ length: 4 }, () => putIcon(ana.token, server.id, PNG)),
      request(app).delete(`/servers/${server.id}`).set(bearer(ana.token)),
      ...Array.from({ length: 4 }, () => putIcon(ana.token, server.id, PNG)),
    ]);
    expect(results.every((r) => [200, 204, 404].includes(r.status))).toBe(true);
    expect((await iconFiles()).filter((f) => f.startsWith(`${server.id}-`))).toEqual([]);
  });

  it('still succeeds when the old icon file cannot be deleted', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    // Um diretório não vazio faz o rm falhar.
    await mkdir(join(env.UPLOADS_DIR, 'icons', 'stuck'), { recursive: true });
    await writeFile(join(env.UPLOADS_DIR, 'icons', 'stuck', 'x'), 'x');
    await prisma.server.update({ where: { id: server.id }, data: { iconPath: 'icons/stuck' } });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(app).delete(`/servers/${server.id}/icon`).set(bearer(ana.token));
    expect(res.status).toBe(200);
    expect(res.body.iconUrl).toBeNull();
    expect(realtime.emitted).toHaveLength(1);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
