import { createHash } from 'node:crypto';
import type { ServerDetail } from '@discordia/shared';
import { AccessToken } from 'livekit-server-sdk';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/env';
import { resetFakeLiveKit } from './fakeLiveKit';
import { resetFakeRealtime } from './fakeRealtime';
import {
  addMember,
  bearer,
  createServerAs,
  createTestContext,
  resetDatabase,
  signUp,
} from './helpers';

const { app, env, prisma, realtime, livekit, voice } = createTestContext();

beforeEach(async () => {
  await resetDatabase(prisma);
  resetFakeRealtime(realtime);
  resetFakeLiveKit(livekit);
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

/** Como o LiveKit assina: JWT da chave da API com o sha256 (base64) do corpo. */
async function signedWebhook(
  keys: Pick<Env, 'LIVEKIT_API_KEY' | 'LIVEKIT_API_SECRET'>,
  payload: object,
) {
  const body = JSON.stringify(payload);
  const token = new AccessToken(keys.LIVEKIT_API_KEY, keys.LIVEKIT_API_SECRET);
  token.sha256 = createHash('sha256').update(body).digest('base64');
  return { body, authorization: await token.toJwt() };
}

function postWebhook(hook: { body: string; authorization?: string }) {
  const req = request(app).post('/voice/webhook').set('Content-Type', 'application/webhook+json');
  if (hook.authorization !== undefined) req.set('Authorization', hook.authorization);
  return req.send(hook.body);
}

async function sendEvent(payload: object) {
  const res = await postWebhook(await signedWebhook(env, payload));
  expect(res.status).toBe(200);
}

/** Os sids do LiveKit são únicos; o estado de voz dura o arquivo inteiro. */
let sidCount = 0;
const newSid = () => `PA_${++sidCount}`;

const room = (channelId: string) => ({ name: `channel:${channelId}`, sid: `RM_${channelId}` });

const joined = (channelId: string, userId: string, sid: string) =>
  sendEvent({
    event: 'participant_joined',
    room: room(channelId),
    participant: { identity: userId, sid },
  });

const left = (channelId: string, userId: string, sid: string) =>
  sendEvent({
    event: 'participant_left',
    room: room(channelId),
    participant: { identity: userId, sid },
  });

const finished = (channelId: string) =>
  sendEvent({ event: 'room_finished', room: room(channelId) });

function voiceChannel(server: ServerDetail) {
  const channel = server.channels.find((c) => c.type === 'VOICE');
  if (!channel) throw new Error('servidor sem canal de voz');
  return channel;
}

async function createVoiceChannel(token: string, serverId: string, name: string) {
  const res = await request(app)
    .post(`/servers/${serverId}/channels`)
    .set(bearer(token))
    .send({ name, type: 'VOICE' });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

function voiceStates(token: string, serverId: string) {
  return request(app).get(`/servers/${serverId}/voice`).set(bearer(token));
}

function participantsEvent(serverId: string, channelId: string, userIds: string[]) {
  return { serverId, event: 'voice:participants', payload: { serverId, channelId, userIds } };
}

describe('voice webhooks', () => {
  it('participant_joined adds the user and emits voice:participants', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    await addMember(prisma, server.id, bia.user.id);
    const channelId = voiceChannel(server).id;
    resetFakeRealtime(realtime);

    const anaSid = newSid();
    await joined(channelId, ana.user.id, anaSid);
    await joined(channelId, bia.user.id, newSid());
    // Repetido: nada muda, nada sai.
    await joined(channelId, ana.user.id, anaSid);

    expect(realtime.emitted).toEqual([
      participantsEvent(server.id, channelId, [ana.user.id]),
      participantsEvent(server.id, channelId, [ana.user.id, bia.user.id]),
    ]);
    const res = await voiceStates(bia.token, server.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ channelId, userIds: [ana.user.id, bia.user.id] }]);
  });

  it('participant_left and room_finished remove users', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const channelId = voiceChannel(server).id;
    const anaSid = newSid();
    await joined(channelId, ana.user.id, anaSid);
    await joined(channelId, 'outro-usuario', newSid());
    resetFakeRealtime(realtime);

    await left(channelId, ana.user.id, anaSid);
    expect((await voiceStates(ana.token, server.id)).body).toEqual([
      { channelId, userIds: ['outro-usuario'] },
    ]);
    await finished(channelId);
    expect((await voiceStates(ana.token, server.id)).body).toEqual([]);

    expect(realtime.emitted).toEqual([
      participantsEvent(server.id, channelId, ['outro-usuario']),
      participantsEvent(server.id, channelId, []),
    ]);
  });

  it('rejects webhooks with a bad signature', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const channelId = voiceChannel(server).id;
    const anaSid = newSid();
    await joined(channelId, ana.user.id, anaSid);
    resetFakeRealtime(realtime);
    // Forjado: tiraria a Ana do canal e poria outra pessoa.
    const forgedLeft = {
      event: 'participant_left',
      room: room(channelId),
      participant: { identity: ana.user.id, sid: anaSid },
    };
    const forgedJoin = {
      event: 'participant_joined',
      room: room(channelId),
      participant: { identity: 'intruso', sid: newSid() },
    };

    const wrongSecret = await signedWebhook(
      { LIVEKIT_API_KEY: env.LIVEKIT_API_KEY, LIVEKIT_API_SECRET: 'outro-segredo' },
      forgedLeft,
    );
    // Assinatura válida de outro corpo.
    const valid = await signedWebhook(env, forgedJoin);
    const tampered = { authorization: valid.authorization, body: JSON.stringify(forgedLeft) };
    const unsigned = { body: JSON.stringify(forgedLeft) };

    for (const hook of [wrongSecret, tampered, unsigned]) {
      const res = await postWebhook(hook);
      expect(res.status).toBe(401);
      expect(res.body.error).toEqual({ code: 'UNAUTHORIZED', message: 'Webhook inválido' });
    }
    expect((await voiceStates(ana.token, server.id)).body).toEqual([
      { channelId, userIds: [ana.user.id] },
    ]);
    expect(realtime.emitted).toEqual([]);
  });

  it('ignores rooms that are not voice channels', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const text = server.channels.find((c) => c.type === 'TEXT');
    if (!text) throw new Error('servidor sem canal de texto');
    resetFakeRealtime(realtime);

    const participant = { identity: ana.user.id, sid: newSid() };
    for (const name of ['sala-qualquer', `channel:${text.id}`, 'channel:nao-existe', 'channel:']) {
      await sendEvent({ event: 'participant_joined', room: { name }, participant });
    }

    expect(realtime.emitted).toEqual([]);
    expect((await voiceStates(ana.token, server.id)).body).toEqual([]);
  });
});

describe('voice states', () => {
  it('members list voice states; non-members get 404', async () => {
    const ana = await signUp(app, 'Ana');
    const caio = await signUp(app, 'Caio');
    const server = await createServerAs(app, ana.token);
    const geral = voiceChannel(server).id;
    const jogos = await createVoiceChannel(ana.token, server.id, 'Jogos');
    await createVoiceChannel(ana.token, server.id, 'Vazio');
    await joined(jogos, ana.user.id, newSid());
    await joined(geral, 'outro-usuario', newSid());

    const res = await voiceStates(ana.token, server.id);
    expect(res.status).toBe(200);
    // Na ordem dos canais, só os que têm alguém.
    expect(res.body).toEqual([
      { channelId: geral, userIds: ['outro-usuario'] },
      { channelId: jogos, userIds: [ana.user.id] },
    ]);

    const foreign = await voiceStates(caio.token, server.id);
    expect(foreign.status).toBe(404);
    expect(foreign.body.error.code).toBe('NOT_FOUND');
    expect((await voiceStates(caio.token, 'nao-existe')).status).toBe(404);
  });

  it('sync replaces lists with LiveKit participants and emits only changes', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const geral = voiceChannel(server).id;
    const jogos = await createVoiceChannel(ana.token, server.id, 'Jogos');
    const musica = await createVoiceChannel(ana.token, server.id, 'Música');
    const igual = await createVoiceChannel(ana.token, server.id, 'Igual');
    const text = server.channels.find((c) => c.type === 'TEXT');
    if (!text) throw new Error('servidor sem canal de texto');

    const u3Sid = newSid();
    await joined(geral, 'u1', newSid());
    await joined(jogos, 'u2', newSid());
    await joined(igual, 'u3', u3Sid);
    resetFakeRealtime(realtime);

    // geral: o u1 saiu sem webhook e o u4 entrou; jogos: a sala sumiu (LiveKit reiniciado);
    // musica: gente que a API não viu entrar; igual: nada mudou.
    livekit.rooms.set(`channel:${geral}`, [
      { identity: 'u4', sid: newSid() },
      { identity: 'u5', sid: newSid() },
    ]);
    livekit.rooms.set(`channel:${musica}`, [{ identity: 'u6', sid: newSid() }]);
    livekit.rooms.set(`channel:${igual}`, [{ identity: 'u3', sid: u3Sid }]);
    livekit.rooms.set(`channel:${text.id}`, [{ identity: 'u7', sid: newSid() }]);
    livekit.rooms.set('channel:nao-existe', [{ identity: 'u8', sid: newSid() }]);
    livekit.rooms.set('sala-qualquer', [{ identity: 'u9', sid: newSid() }]);

    await voice.sync();

    expect(realtime.emitted).toHaveLength(3);
    expect(realtime.emitted).toEqual(
      expect.arrayContaining([
        participantsEvent(server.id, geral, ['u4', 'u5']),
        participantsEvent(server.id, jogos, []),
        participantsEvent(server.id, musica, ['u6']),
      ]),
    );
    expect((await voiceStates(ana.token, server.id)).body).toEqual([
      { channelId: geral, userIds: ['u4', 'u5'] },
      { channelId: musica, userIds: ['u6'] },
      { channelId: igual, userIds: ['u3'] },
    ]);

    // De novo, sem mudanças: nada sai.
    resetFakeRealtime(realtime);
    await voice.sync();
    expect(realtime.emitted).toEqual([]);

    // LiveKit fora do ar: registra no log e mantém o estado.
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(livekit, 'listRooms').mockRejectedValueOnce(new Error('LiveKit fora do ar'));
    await voice.sync();
    expect(error).toHaveBeenCalled();
    vi.spyOn(livekit, 'listParticipants').mockRejectedValueOnce(new Error('LiveKit fora do ar'));
    livekit.rooms.delete(`channel:${musica}`);
    await voice.sync();
    expect(error).toHaveBeenCalledTimes(2);
    expect(realtime.emitted).toEqual([]);
    expect((await voiceStates(ana.token, server.id)).body).toHaveLength(3);
  });

  it('sync keeps participants who join while it is running', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    // geral: vazio, sem sala no LiveKit quando o sync lista as salas.
    const geral = voiceChannel(server).id;
    // jogos: a sala aparece na listagem com a foto de antes da entrada do caio.
    const jogos = await createVoiceChannel(ana.token, server.id, 'Jogos');
    const biaSid = newSid();
    await joined(jogos, 'bia', biaSid);
    livekit.rooms.set(`channel:${jogos}`, [{ identity: 'bia', sid: biaSid }]);
    resetFakeRealtime(realtime);

    // Segura o LiveKit no meio do sync; os webhooks chegam enquanto isso.
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const listParticipants = livekit.listParticipants.bind(livekit);
    vi.spyOn(livekit, 'listParticipants').mockImplementationOnce(async (name) => {
      await gate;
      return listParticipants(name);
    });
    const syncing = voice.sync();
    const anaSid = newSid();
    const caioSid = newSid();
    await joined(geral, ana.user.id, anaSid);
    await joined(jogos, 'caio', caioSid);
    release();
    await syncing;

    expect(realtime.emitted).toEqual([
      participantsEvent(server.id, geral, [ana.user.id]),
      participantsEvent(server.id, jogos, ['bia', 'caio']),
    ]);
    const expected = [
      { channelId: geral, userIds: [ana.user.id] },
      { channelId: jogos, userIds: ['bia', 'caio'] },
    ];
    expect((await voiceStates(ana.token, server.id)).body).toEqual(expected);

    // O sync seguinte, já com o LiveKit em dia, continua listando os dois.
    livekit.rooms.set(`channel:${geral}`, [{ identity: ana.user.id, sid: anaSid }]);
    livekit.rooms.set(`channel:${jogos}`, [
      { identity: 'bia', sid: biaSid },
      { identity: 'caio', sid: caioSid },
    ]);
    resetFakeRealtime(realtime);
    await voice.sync();
    expect(realtime.emitted).toEqual([]);
    expect((await voiceStates(ana.token, server.id)).body).toEqual(expected);
  });
});

describe('closing voice rooms', () => {
  it('deleting a voice channel closes its LiveKit room and clears it', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const channelId = voiceChannel(server).id;
    const text = server.channels.find((c) => c.type === 'TEXT');
    if (!text) throw new Error('servidor sem canal de texto');
    const anaSid = newSid();
    await joined(channelId, ana.user.id, anaSid);
    livekit.rooms.set(`channel:${channelId}`, [{ identity: ana.user.id, sid: anaSid }]);
    resetFakeRealtime(realtime);

    const res = await request(app).delete(`/channels/${channelId}`).set(bearer(ana.token));
    expect(res.status).toBe(204);
    expect(livekit.deleted).toEqual([`channel:${channelId}`]);
    expect(realtime.emitted).toEqual([
      {
        serverId: server.id,
        event: 'channel:deleted',
        payload: { serverId: server.id, channelId },
      },
      participantsEvent(server.id, channelId, []),
    ]);
    expect((await voiceStates(ana.token, server.id)).body).toEqual([]);

    // Canal de texto não tem sala.
    await request(app).delete(`/channels/${text.id}`).set(bearer(ana.token)).expect(204);
    expect(livekit.deleted).toEqual([`channel:${channelId}`]);

    // Se o LiveKit falhar, o canal é apagado do mesmo jeito e o erro vai para o log.
    const other = await createVoiceChannel(ana.token, server.id, 'Outro');
    await joined(other, ana.user.id, newSid());
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(livekit, 'deleteRoom').mockRejectedValueOnce(new Error('LiveKit fora do ar'));
    await request(app).delete(`/channels/${other}`).set(bearer(ana.token)).expect(204);
    expect(error).toHaveBeenCalledTimes(1);
    expect((await voiceStates(ana.token, server.id)).body).toEqual([]);
  });

  it('deleting a server closes the rooms of its voice channels', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);
    const otherServer = await createServerAs(app, ana.token, 'Outro');
    const geral = voiceChannel(server).id;
    const jogos = await createVoiceChannel(ana.token, server.id, 'Jogos');
    await joined(jogos, ana.user.id, newSid());
    await joined(voiceChannel(otherServer).id, 'outro-usuario', newSid());
    resetFakeRealtime(realtime);

    const res = await request(app).delete(`/servers/${server.id}`).set(bearer(ana.token));
    expect(res.status).toBe(204);
    expect([...livekit.deleted].sort()).toEqual([`channel:${geral}`, `channel:${jogos}`].sort());
    expect(realtime.emitted).toContainEqual(participantsEvent(server.id, jogos, []));
    expect(realtime.emitted).not.toContainEqual(
      expect.objectContaining({
        event: 'voice:participants',
        payload: expect.objectContaining({ channelId: geral }),
      }),
    );
    // O outro servidor continua com a sua lista.
    expect((await voiceStates(ana.token, otherServer.id)).body).toEqual([
      { channelId: voiceChannel(otherServer).id, userIds: ['outro-usuario'] },
    ]);
  });
});
