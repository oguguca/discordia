import type { ChannelView, MessagePage } from '@discordia/shared';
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

/** Ana é dona, Bia é membro, Caio não participa. */
async function setup() {
  const ana = await signUp(app, 'Ana');
  const bia = await signUp(app, 'Bia');
  const caio = await signUp(app, 'Caio');
  const server = await createServerAs(app, ana.token);
  await addMember(prisma, server.id, bia.user.id);
  const text = server.channels.find((c) => c.type === 'TEXT') as ChannelView;
  const voice = server.channels.find((c) => c.type === 'VOICE') as ChannelView;
  resetFakeRealtime(realtime);
  return { ana, bia, caio, server, text, voice };
}

function send(token: string, channelId: string, content: string) {
  return request(app).post(`/channels/${channelId}/messages`).set(bearer(token)).send({ content });
}

async function page(token: string, channelId: string, query: Record<string, string | number>) {
  const res = await request(app)
    .get(`/channels/${channelId}/messages`)
    .query(query)
    .set(bearer(token));
  expect(res.status).toBe(200);
  return res.body as MessagePage;
}

async function seed(channelId: string, authorId: string, createdAt: (i: number) => Date) {
  await prisma.message.createMany({
    data: Array.from({ length: 120 }, (_, i) => ({
      channelId,
      authorId,
      content: `mensagem ${i}`,
      createdAt: createdAt(i),
    })),
  });
}

describe('messages', () => {
  it('sends a message and emits message:created', async () => {
    const { bia, server, text } = await setup();

    const res = await send(bia.token, text.id, '  oi, gente  ');
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      channelId: text.id,
      authorId: bia.user.id,
      content: 'oi, gente',
      createdAt: expect.any(String),
      editedAt: null,
    });
    expect(realtime.emitted).toEqual([
      { serverId: server.id, event: 'message:created', payload: { message: res.body } },
    ]);

    expect((await send(bia.token, text.id, '   ')).status).toBe(400);
    expect((await send(bia.token, text.id, 'x'.repeat(2001))).status).toBe(400);
    expect((await send(bia.token, text.id, 'x'.repeat(2000))).status).toBe(201);
  });

  it('rejects messages in voice channels', async () => {
    const { bia, voice } = await setup();

    const res = await send(bia.token, voice.id, 'alô');
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({
      code: 'VALIDATION',
      message: 'Canal de voz não tem mensagens',
    });
    const list = await request(app).get(`/channels/${voice.id}/messages`).set(bearer(bia.token));
    expect(list.status).toBe(400);
    expect(realtime.emitted).toEqual([]);
  });

  it('paginates 50 at a time with hasMore', async () => {
    const { ana, bia, text } = await setup();
    const base = Date.now() - 60 * 60 * 1000;
    await seed(text.id, ana.user.id, (i) => new Date(base + i * 1000));

    const first = await page(bia.token, text.id, {});
    expect(first.messages).toHaveLength(50);
    expect(first.hasMore).toBe(true);
    expect(first.messages[0]?.content).toBe('mensagem 119');
    expect(first.messages[49]?.content).toBe('mensagem 70');

    const second = await page(bia.token, text.id, { before: first.messages[49]?.id ?? '' });
    expect(second.messages.map((m) => m.content)).toEqual(
      Array.from({ length: 50 }, (_, i) => `mensagem ${69 - i}`),
    );
    expect(second.hasMore).toBe(true);

    const last = await page(bia.token, text.id, { before: second.messages[49]?.id ?? '' });
    expect(last.messages).toHaveLength(20);
    expect(last.messages[19]?.content).toBe('mensagem 0');
    expect(last.hasMore).toBe(false);

    const small = await page(bia.token, text.id, { limit: 10 });
    expect(small.messages).toHaveLength(10);

    const unknownCursor = await request(app)
      .get(`/channels/${text.id}/messages`)
      .query({ before: 'nao-existe' })
      .set(bearer(bia.token));
    expect(unknownCursor.status).toBe(400);
    const other = await prisma.channel.create({
      data: { serverId: text.serverId, name: 'outro', type: 'TEXT', position: 1 },
    });
    const foreignCursor = await request(app)
      .get(`/channels/${other.id}/messages`)
      .query({ before: first.messages[0]?.id ?? '' })
      .set(bearer(bia.token));
    expect(foreignCursor.status).toBe(400);
  });

  it('paginates without gaps when createdAt ties', async () => {
    const { ana, bia, text } = await setup();
    const sameInstant = new Date();
    await seed(text.id, ana.user.id, () => sameInstant);

    const seen: string[] = [];
    let before: string | undefined;
    for (let i = 0; i < 5; i++) {
      const result = await page(bia.token, text.id, before ? { limit: 50, before } : { limit: 50 });
      seen.push(...result.messages.map((m) => m.id));
      if (!result.hasMore) break;
      before = result.messages.at(-1)?.id;
    }

    expect(seen).toHaveLength(120);
    expect(new Set(seen).size).toBe(120);
    const all = await prisma.message.findMany({ where: { channelId: text.id } });
    expect(new Set(seen)).toEqual(new Set(all.map((m) => m.id)));
  });

  it('only the author edits (sets editedAt) or deletes', async () => {
    const { ana, bia, server, text } = await setup();
    const sent = (await send(bia.token, text.id, 'original')).body;
    resetFakeRealtime(realtime);

    const byOwner = [
      await request(app)
        .patch(`/messages/${sent.id}`)
        .set(bearer(ana.token))
        .send({ content: 'da dona' }),
      await request(app).delete(`/messages/${sent.id}`).set(bearer(ana.token)),
    ];
    for (const res of byOwner) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
    expect(realtime.emitted).toEqual([]);

    const edited = await request(app)
      .patch(`/messages/${sent.id}`)
      .set(bearer(bia.token))
      .send({ content: ' editada ' });
    expect(edited.status).toBe(200);
    expect(edited.body).toEqual({ ...sent, content: 'editada', editedAt: expect.any(String) });

    const deleted = await request(app).delete(`/messages/${sent.id}`).set(bearer(bia.token));
    expect(deleted.status).toBe(204);
    expect(await prisma.message.findUnique({ where: { id: sent.id } })).toBeNull();

    expect(realtime.emitted).toEqual([
      { serverId: server.id, event: 'message:updated', payload: { message: edited.body } },
      {
        serverId: server.id,
        event: 'message:deleted',
        payload: { channelId: text.id, messageId: sent.id },
      },
    ]);
  });

  it('non-members get 404', async () => {
    const { bia, caio, text } = await setup();
    const sent = (await send(bia.token, text.id, 'segredo')).body;
    resetFakeRealtime(realtime);
    const asCaio = bearer(caio.token);

    const channelCalls = [
      await request(app).get(`/channels/${text.id}/messages`).set(asCaio),
      await send(caio.token, text.id, 'intruso'),
      await request(app).get('/channels/nao-existe/messages').set(bearer(bia.token)),
    ];
    for (const res of channelCalls) {
      expect(res.status).toBe(404);
      expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: 'Canal não encontrado' });
    }

    const messageCalls = [
      await request(app).patch(`/messages/${sent.id}`).set(asCaio).send({ content: 'x' }),
      await request(app).delete(`/messages/${sent.id}`).set(asCaio),
    ];
    for (const res of messageCalls) {
      expect(res.status).toBe(404);
      expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: 'Mensagem não encontrada' });
    }
    expect(realtime.emitted).toEqual([]);
  });
});
