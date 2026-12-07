import type { ServerDetail } from '@discordia/shared';
import { TokenVerifier } from 'livekit-server-sdk';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addMember,
  bearer,
  createServerAs,
  createTestContext,
  resetDatabase,
  signUp,
} from './helpers';

const { app, env, prisma } = createTestContext();

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

function channelOfType(server: ServerDetail, type: 'TEXT' | 'VOICE') {
  const channel = server.channels.find((c) => c.type === type);
  if (!channel) throw new Error(`servidor sem canal ${type}`);
  return channel;
}

function requestToken(token: string, channelId: string) {
  return request(app).post(`/voice/${channelId}/token`).set(bearer(token));
}

describe('voice config', () => {
  it('returns the LiveKit url without login', async () => {
    const res = await request(app).get('/voice/config');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ url: 'ws://localhost:7880' });
  });
});

describe('voice token', () => {
  it('member gets a token for a voice channel', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    await addMember(prisma, server.id, bia.user.id);
    const voice = channelOfType(server, 'VOICE');

    const res = await requestToken(bia.token, voice.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ token: expect.any(String), url: 'ws://localhost:7880' });

    const claims = await new TokenVerifier(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET).verify(
      res.body.token,
    );
    expect(claims.sub).toBe(bia.user.id);
    expect(claims.name).toBe('Bia');
    expect(claims.video).toMatchObject({
      roomJoin: true,
      room: `channel:${voice.id}`,
      canPublish: true,
      canSubscribe: true,
      canUpdateOwnMetadata: true,
    });
    // No JWT as fontes vão como texto (o SDK converte o enum TrackSource).
    expect([...(claims.video?.canPublishSources ?? [])].sort()).toEqual([
      'camera',
      'microphone',
      'screen_share',
      'screen_share_audio',
    ]);
  });

  it('text channels get 400', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);

    const res = await requestToken(ana.token, channelOfType(server, 'TEXT').id);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'VALIDATION', message: 'Canal não é de voz' });
  });

  it('non-members get 404', async () => {
    const ana = await signUp(app, 'Ana');
    const caio = await signUp(app, 'Caio');
    const server = await createServerAs(app, ana.token);

    const foreign = await requestToken(caio.token, channelOfType(server, 'VOICE').id);
    expect(foreign.status).toBe(404);
    expect(foreign.body.error).toMatchObject({
      code: 'NOT_FOUND',
      message: 'Canal não encontrado',
    });

    const missing = await requestToken(caio.token, 'nao-existe');
    expect(missing.status).toBe(404);
    expect(missing.body.error.message).toBe('Canal não encontrado');
  });

  it('requires login (401)', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);

    const res = await request(app).post(`/voice/${channelOfType(server, 'VOICE').id}/token`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
