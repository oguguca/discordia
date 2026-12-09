import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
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

afterAll(async () => {
  await prisma.$disconnect();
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
