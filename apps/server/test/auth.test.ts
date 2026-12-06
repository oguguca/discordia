import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, resetDatabase } from './helpers';

const { app, prisma } = createTestContext();

const ana = { email: 'ana@email.com', password: 'segredo123', displayName: 'Ana' };
const HOUR = 60 * 60 * 1000;

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function register(body: object = ana) {
  return request(app).post('/auth/register').send(body);
}

async function login(rememberMe = false) {
  return request(app)
    .post('/auth/login')
    .send({ email: ana.email, password: ana.password, rememberMe });
}

function expiresInMs(res: request.Response) {
  return new Date(res.body.refreshExpiresAt).getTime() - Date.now();
}

describe('POST /auth/register', () => {
  it('registers and returns tokens', async () => {
    const res = await register();
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'ana@email.com', displayName: 'Ana' });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).toEqual(expect.any(String));
  });

  it('rejects duplicate email with 409 CONFLICT', async () => {
    await register();
    const res = await register({ ...ana, email: 'ANA@email.com' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('rejects invalid input with 400 VALIDATION', async () => {
    const res = await register({ ...ana, password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
  });
});

describe('POST /auth/login', () => {
  it('logs in with correct password', async () => {
    await register();
    const res = await login();
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('ana@email.com');
  });

  it('rejects wrong password with 401 and the same message as unknown email', async () => {
    await register();
    const wrong = await request(app)
      .post('/auth/login')
      .send({ email: ana.email, password: 'errada123' });
    const unknown = await request(app)
      .post('/auth/login')
      .send({ email: 'ninguem@email.com', password: 'errada123' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('rememberMe sets 30-day refresh; otherwise 12h', async () => {
    await register();
    const remembered = await login(true);
    expect(remembered.body.persistent).toBe(true);
    expect(expiresInMs(remembered)).toBeGreaterThan(30 * 24 * HOUR - 60_000);
    expect(expiresInMs(remembered)).toBeLessThanOrEqual(30 * 24 * HOUR);

    const session = await login(false);
    expect(session.body.persistent).toBe(false);
    expect(expiresInMs(session)).toBeGreaterThan(12 * HOUR - 60_000);
    expect(expiresInMs(session)).toBeLessThanOrEqual(12 * HOUR);
  });
});

describe('POST /auth/refresh', () => {
  it('refresh rotates the token', async () => {
    await register();
    const { refreshToken } = (await login(true)).body;
    const first = await request(app).post('/auth/refresh').send({ refreshToken });
    expect(first.status).toBe(200);
    expect(first.body.refreshToken).not.toBe(refreshToken);
    expect(first.body.persistent).toBe(true);

    const reuse = await request(app).post('/auth/refresh').send({ refreshToken });
    expect(reuse.status).toBe(401);
  });

  it('reusing a rotated refresh token revokes the whole family', async () => {
    await register();
    const original = (await login()).body.refreshToken;
    const rotated = (await request(app).post('/auth/refresh').send({ refreshToken: original })).body
      .refreshToken;

    await request(app).post('/auth/refresh').send({ refreshToken: original });

    const res = await request(app).post('/auth/refresh').send({ refreshToken: rotated });
    expect(res.status).toBe(401);
  });

  it('rejects an unknown refresh token', async () => {
    const res = await request(app).post('/auth/refresh').send({ refreshToken: 'nope' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('POST /auth/logout', () => {
  it('logout revokes the refresh token', async () => {
    await register();
    const { refreshToken } = (await login()).body;
    const out = await request(app).post('/auth/logout').send({ refreshToken });
    expect(out.status).toBe(204);
    const res = await request(app).post('/auth/refresh').send({ refreshToken });
    expect(res.status).toBe(401);
  });
});

describe('GET /auth/me', () => {
  it('GET /auth/me requires a valid access token', async () => {
    const { accessToken } = (await register()).body;
    expect((await request(app).get('/auth/me')).status).toBe(401);
    expect((await request(app).get('/auth/me').set('Authorization', 'Bearer lixo')).status).toBe(
      401,
    );
    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.email).toBe('ana@email.com');
  });
});
