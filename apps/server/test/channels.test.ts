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

function createChannel(token: string, serverId: string, body: object) {
  return request(app).post(`/servers/${serverId}/channels`).set(bearer(token)).send(body);
}

describe('channels', () => {
  it('owner creates, renames and deletes channels with events', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    resetFakeRealtime(realtime);

    const memes = await createChannel(ana.token, server.id, { name: ' memes ', type: 'TEXT' });
    expect(memes.status).toBe(201);
    expect(memes.body).toEqual({
      id: expect.any(String),
      serverId: server.id,
      name: 'memes',
      type: 'TEXT',
      position: 1,
    });
    const games = await createChannel(ana.token, server.id, { name: 'Jogos', type: 'VOICE' });
    expect(games.body).toMatchObject({ type: 'VOICE', position: 1 });
    expect(realtime.emitted).toEqual([
      { serverId: server.id, event: 'channel:created', payload: { channel: memes.body } },
      { serverId: server.id, event: 'channel:created', payload: { channel: games.body } },
    ]);

    const detail = await request(app).get(`/servers/${server.id}`).set(bearer(ana.token));
    expect(detail.body.channels.map((c: { name: string }) => c.name)).toEqual([
      'geral',
      'memes',
      'Geral',
      'Jogos',
    ]);

    resetFakeRealtime(realtime);
    const renamed = await request(app)
      .patch(`/channels/${memes.body.id}`)
      .set(bearer(ana.token))
      .send({ name: 'memes-2' });
    expect(renamed.status).toBe(200);
    expect(renamed.body).toEqual({ ...memes.body, name: 'memes-2' });

    const deleted = await request(app).delete(`/channels/${memes.body.id}`).set(bearer(ana.token));
    expect(deleted.status).toBe(204);
    expect(await prisma.channel.findUnique({ where: { id: memes.body.id } })).toBeNull();

    expect(realtime.emitted).toEqual([
      { serverId: server.id, event: 'channel:updated', payload: { channel: renamed.body } },
      {
        serverId: server.id,
        event: 'channel:deleted',
        payload: { serverId: server.id, channelId: memes.body.id },
      },
    ]);

    const invalid = await createChannel(ana.token, server.id, { name: '', type: 'TEXT' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION');
  });

  it('members cannot manage channels (403)', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const caio = await signUp(app, 'Caio');
    const server = await createServerAs(app, ana.token);
    await addMember(prisma, server.id, bia.user.id);
    const [general] = server.channels;
    resetFakeRealtime(realtime);

    const asMember = [
      await createChannel(bia.token, server.id, { name: 'meu', type: 'TEXT' }),
      await request(app)
        .patch(`/channels/${general?.id}`)
        .set(bearer(bia.token))
        .send({ name: 'meu' }),
      await request(app).delete(`/channels/${general?.id}`).set(bearer(bia.token)),
    ];
    for (const res of asMember) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    const notMemberServer = await createChannel(caio.token, server.id, {
      name: 'meu',
      type: 'TEXT',
    });
    expect(notMemberServer.status).toBe(404);
    expect(notMemberServer.body.error.message).toBe('Servidor não encontrado');
    const notMemberChannel = [
      await request(app)
        .patch(`/channels/${general?.id}`)
        .set(bearer(caio.token))
        .send({ name: 'meu' }),
      await request(app).delete(`/channels/${general?.id}`).set(bearer(caio.token)),
      await request(app).delete('/channels/nao-existe').set(bearer(ana.token)),
    ];
    for (const res of notMemberChannel) {
      expect(res.status).toBe(404);
      expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: 'Canal não encontrado' });
    }

    expect(realtime.emitted).toEqual([]);
    expect(await prisma.channel.count({ where: { serverId: server.id } })).toBe(2);
  });
});
