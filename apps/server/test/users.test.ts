import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { resetFakeRealtime } from './fakeRealtime';
import { bearer, createServerAs, createTestContext, resetDatabase, signUp } from './helpers';

const { app, env, prisma, realtime } = createTestContext();

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('resto do png'),
]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('resto do jpeg')]);
const MB = 1024 * 1024;

beforeEach(async () => {
  await resetDatabase(prisma);
  resetFakeRealtime(realtime);
});

afterAll(async () => {
  await prisma.$disconnect();
  await rm(env.UPLOADS_DIR, { recursive: true, force: true });
});

function uploadAvatar(token: string, bytes: Buffer, contentType = 'image/png') {
  return request(app)
    .put('/users/me/avatar')
    .set(bearer(token))
    .set('Content-Type', contentType)
    .send(bytes);
}

/** Caminho no disco a partir do `avatarUrl` público. */
function fileOf(avatarUrl: string) {
  return join(env.UPLOADS_DIR, avatarUrl.slice(`${env.PUBLIC_URL}/uploads/`.length));
}

async function avatarFiles() {
  return readdir(join(env.UPLOADS_DIR, 'avatars')).catch(() => []);
}

describe('profile', () => {
  it("updates display name and emits user:updated to the user's servers", async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const first = await createServerAs(app, ana.token, 'Primeiro');
    const second = await createServerAs(app, ana.token, 'Segundo');
    await createServerAs(app, bia.token, 'Da Bia');

    const res = await request(app)
      .patch('/users/me')
      .set(bearer(ana.token))
      .send({ displayName: '  Ana Clara ' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: ana.user.id,
      email: 'ana@email.com',
      displayName: 'Ana Clara',
      avatarUrl: null,
      bannerUrl: null,
    });

    const user = { id: ana.user.id, displayName: 'Ana Clara', avatarUrl: null, bannerUrl: null };
    expect(realtime.emitted).toEqual(
      expect.arrayContaining([
        { serverId: first.id, event: 'user:updated', payload: { user } },
        { serverId: second.id, event: 'user:updated', payload: { user } },
      ]),
    );
    expect(realtime.emitted).toHaveLength(2);

    const invalid = await request(app)
      .patch('/users/me')
      .set(bearer(ana.token))
      .send({ displayName: 'A' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION');
  });
});

describe('avatar', () => {
  it('stores an avatar and serves it cross-origin', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);

    const res = await uploadAvatar(ana.token, PNG);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: ana.user.id, email: 'ana@email.com' });
    const { avatarUrl } = res.body;
    expect(avatarUrl).toMatch(
      new RegExp(`^${env.PUBLIC_URL}/uploads/avatars/${ana.user.id}-[0-9a-f]{8}\\.png$`),
    );
    expect(realtime.emitted).toEqual([
      {
        serverId: server.id,
        event: 'user:updated',
        payload: { user: { id: ana.user.id, displayName: 'Ana', avatarUrl, bannerUrl: null } },
      },
    ]);

    const file = await request(app)
      .get(new URL(avatarUrl).pathname)
      .buffer(true)
      .parse((r, done) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => done(null, Buffer.concat(chunks)));
      });
    expect(file.status).toBe(200);
    expect(file.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(file.headers['cache-control']).toContain('max-age=86400');
    expect(file.headers['content-type']).toBe('image/png');
    expect(Buffer.compare(file.body, PNG)).toBe(0);
  });

  it('replacing an avatar deletes the old file', async () => {
    const ana = await signUp(app, 'Ana');
    const first = (await uploadAvatar(ana.token, PNG)).body.avatarUrl;
    expect(existsSync(fileOf(first))).toBe(true);

    const res = await uploadAvatar(ana.token, JPEG, 'image/jpeg');
    expect(res.status).toBe(200);
    const second = res.body.avatarUrl;
    expect(second).toMatch(/\.jpeg$/);
    expect(existsSync(fileOf(second))).toBe(true);
    expect(existsSync(fileOf(first))).toBe(false);
  });

  it('rejects a non-image disguised as PNG with 400', async () => {
    const ana = await signUp(app, 'Ana');
    const before = await avatarFiles();

    const res = await uploadAvatar(ana.token, Buffer.from('só texto, nada de imagem'));
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({
      code: 'VALIDATION',
      message: 'Use uma imagem PNG, JPEG ou WebP',
    });

    const wrongType = await uploadAvatar(ana.token, PNG, 'application/octet-stream');
    expect(wrongType.status).toBe(400);

    expect(await avatarFiles()).toEqual(before);
    const user = await prisma.user.findUnique({ where: { id: ana.user.id } });
    expect(user?.avatarPath).toBeNull();
  });

  it('rejects a JSON body over the limit without talking about MB', async () => {
    const ana = await signUp(app, 'Ana');
    const res = await request(app)
      .patch('/users/me')
      .set(bearer(ana.token))
      .send({ displayName: 'x'.repeat(200 * 1024) });
    expect(res.status).toBe(413);
    expect(res.body.error).toEqual({ code: 'VALIDATION', message: 'Requisição grande demais' });
  });

  it('rejects avatars over 2 MB with 413', async () => {
    const ana = await signUp(app, 'Ana');
    const before = await avatarFiles();
    const big = Buffer.concat([PNG, Buffer.alloc(2 * MB)]);

    const res = await uploadAvatar(ana.token, big);
    expect(res.status).toBe(413);
    expect(res.body.error).toEqual({
      code: 'VALIDATION',
      message: 'Arquivo grande demais (máximo de 2 MB)',
    });

    expect(await avatarFiles()).toEqual(before);
    const user = await prisma.user.findUnique({ where: { id: ana.user.id } });
    expect(user?.avatarPath).toBeNull();
  });
});

function uploadBanner(token: string, bytes: Buffer, contentType = 'image/png') {
  return request(app)
    .put('/users/me/banner')
    .set(bearer(token))
    .set('Content-Type', contentType)
    .send(bytes);
}

async function bannerFiles() {
  return readdir(join(env.UPLOADS_DIR, 'banners')).catch(() => []);
}

/** PNG com cabeçalho válido e o tamanho total pedido. */
function pngOfSize(size: number) {
  const buf = Buffer.alloc(size);
  PNG.copy(buf);
  return buf;
}

describe('banner', () => {
  it('uploads a banner, replaces it and deletes the old file', async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerAs(app, ana.token);

    const res = await uploadBanner(ana.token, PNG);
    expect(res.status).toBe(200);
    const first = res.body.bannerUrl;
    expect(first).toMatch(
      new RegExp(`^${env.PUBLIC_URL}/uploads/banners/${ana.user.id}-[0-9a-f]{8}\\.png$`),
    );
    expect(existsSync(fileOf(first))).toBe(true);
    expect(realtime.emitted).toEqual([
      {
        serverId: server.id,
        event: 'user:updated',
        payload: {
          user: { id: ana.user.id, displayName: 'Ana', avatarUrl: null, bannerUrl: first },
        },
      },
    ]);

    const again = await uploadBanner(ana.token, JPEG, 'image/jpeg');
    expect(again.status).toBe(200);
    const second = again.body.bannerUrl;
    expect(second).toMatch(/\.jpeg$/);
    expect(existsSync(fileOf(second))).toBe(true);
    expect(existsSync(fileOf(first))).toBe(false);
  });

  it('accepts a 4 MB banner and rejects bigger ones', async () => {
    const ana = await signUp(app, 'Ana');

    const ok = await uploadBanner(ana.token, pngOfSize(4 * MB));
    expect(ok.status).toBe(200);

    const big = await uploadBanner(ana.token, pngOfSize(4 * MB + 1));
    expect(big.status).toBe(413);
    expect(big.body.error.message).toBe('Arquivo grande demais (máximo de 4 MB)');
  });

  it('rejects non-image bytes sent as image/png', async () => {
    const ana = await signUp(app, 'Ana');
    const before = await bannerFiles();

    const res = await uploadBanner(ana.token, Buffer.from('só texto, nada de imagem'));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
    expect(await bannerFiles()).toEqual(before);
  });

  it('removes the banner', async () => {
    const ana = await signUp(app, 'Ana');
    const url = (await uploadBanner(ana.token, PNG)).body.bannerUrl;

    const res = await request(app).delete('/users/me/banner').set(bearer(ana.token));
    expect(res.status).toBe(200);
    expect(res.body.bannerUrl).toBeNull();
    expect(existsSync(fileOf(url))).toBe(false);

    const again = await request(app).delete('/users/me/banner').set(bearer(ana.token));
    expect(again.status).toBe(200);
    expect(again.body.bannerUrl).toBeNull();
  });

  it('concurrent uploads and removals leave no orphan file', async () => {
    const ana = await signUp(app, 'Ana');
    const remove = () => request(app).delete('/users/me/banner').set(bearer(ana.token));
    const results = await Promise.all([
      ...Array.from({ length: 6 }, () => uploadBanner(ana.token, PNG)),
      remove(),
      remove(),
    ]);
    expect(results.every((r) => r.status === 200)).toBe(true);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: ana.user.id } });
    const files = (await bannerFiles()).filter((f) => f.startsWith(`${ana.user.id}-`));
    expect(files.map((f) => `banners/${f}`)).toEqual(user.bannerPath ? [user.bannerPath] : []);
  });
});
