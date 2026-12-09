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
const DAY = 24 * 60 * 60 * 1000;

beforeEach(async () => {
  await resetDatabase(prisma);
  resetFakeRealtime(realtime);
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function createInvite(token: string, serverId: string, body: object = {}) {
  return request(app).post(`/servers/${serverId}/invites`).set(bearer(token)).send(body);
}

function join(token: string, code: string) {
  return request(app).post(`/invites/${code}/join`).set(bearer(token));
}

describe('invites', () => {
  it('any member creates an invite with an 8-char code', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    await addMember(prisma, server.id, bia.user.id);

    const res = await createInvite(bia.token, server.id);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      code: expect.stringMatching(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/),
      serverId: server.id,
      expiresAt: expect.any(String),
      maxUses: null,
      uses: 0,
    });
    const expiresIn = new Date(res.body.expiresAt).getTime() - Date.now();
    expect(expiresIn).toBeGreaterThan(7 * DAY - 60_000);
    expect(expiresIn).toBeLessThanOrEqual(7 * DAY);

    const custom = await createInvite(ana.token, server.id, { expiresInDays: null, maxUses: 5 });
    expect(custom.status).toBe(201);
    expect(custom.body).toMatchObject({ expiresAt: null, maxUses: 5, uses: 0 });
    expect(custom.body.code).not.toBe(res.body.code);

    const noBody = await request(app).post(`/servers/${server.id}/invites`).set(bearer(ana.token));
    expect(noBody.status).toBe(201);

    const invalid = await createInvite(ana.token, server.id, { maxUses: 0 });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION');
  });

  it('join adds the member and emits member:joined', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    const { code } = (await createInvite(ana.token, server.id)).body;
    resetFakeRealtime(realtime);

    const res = await join(bia.token, code.toLowerCase());
    expect(res.status).toBe(200);
    expect(res.body).toEqual(server);

    const member = await prisma.member.findUnique({
      where: { serverId_userId: { serverId: server.id, userId: bia.user.id } },
    });
    expect(member?.role).toBe('MEMBER');
    expect(realtime.emitted).toEqual([
      {
        serverId: server.id,
        event: 'member:joined',
        payload: {
          serverId: server.id,
          member: {
            user: { id: bia.user.id, displayName: 'Bia', avatarUrl: null, bannerUrl: null },
            role: 'MEMBER',
            joinedAt: member?.joinedAt.toISOString(),
            online: false,
            roleIds: [],
          },
        },
      },
    ]);
    expect(realtime.joined).toEqual([[bia.user.id, server.id]]);
    expect((await prisma.invite.findUnique({ where: { code } }))?.uses).toBe(1);
  });

  it('rejects unknown, expired and exhausted invites', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    await prisma.invite.createMany({
      data: [
        {
          code: 'VENCIDO2',
          serverId: server.id,
          createdById: ana.user.id,
          expiresAt: new Date(Date.now() - 1000),
        },
        {
          code: 'ESGOTADO',
          serverId: server.id,
          createdById: ana.user.id,
          maxUses: 1,
          uses: 1,
        },
      ],
    });

    const cases = [
      ['ZZZZZZZZ', 'Convite inválido'],
      ['VENCIDO2', 'Este convite expirou'],
      ['ESGOTADO', 'Este convite atingiu o limite de usos'],
    ] as const;
    for (const [code, message] of cases) {
      const res = await join(bia.token, code);
      expect(res.status).toBe(404);
      expect(res.body.error).toEqual({ code: 'NOT_FOUND', message });
    }
    expect(await prisma.member.count({ where: { userId: bia.user.id } })).toBe(0);
    expect(realtime.emitted).toEqual([]);
  });

  it('joining twice is idempotent and does not consume a use', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const server = await createServerAs(app, ana.token);
    const { code } = (await createInvite(ana.token, server.id, { maxUses: 1 })).body;

    expect((await join(bia.token, code)).status).toBe(200);
    const again = await join(bia.token, code);
    expect(again.status).toBe(200);
    expect(again.body).toEqual(server);

    const owner = await join(ana.token, code);
    expect(owner.status).toBe(200);

    expect((await prisma.invite.findUnique({ where: { code } }))?.uses).toBe(1);
    expect(realtime.emitted.filter((e) => e.event === 'member:joined')).toHaveLength(1);
  });

  it('does not exceed maxUses under concurrent joins', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const caio = await signUp(app, 'Caio');
    const server = await createServerAs(app, ana.token);
    const { code } = (await createInvite(ana.token, server.id, { maxUses: 1 })).body;

    const results = await Promise.all([join(bia.token, code), join(caio.token, code)]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 404]);
    const rejected = results.find((r) => r.status === 404);
    expect(rejected?.body.error.message).toBe('Este convite atingiu o limite de usos');
    expect((await prisma.invite.findUnique({ where: { code } }))?.uses).toBe(1);
    expect(await prisma.member.count({ where: { serverId: server.id } })).toBe(2);
  });
});
