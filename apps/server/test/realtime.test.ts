import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ClientToServerEvents, ServerToClientEvents } from '@discordia/shared';
import { io as connectClient, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { attachRealtime } from '../src/realtime';
import { createTestContext, resetDatabase, signUp } from './helpers';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type Payload<E extends keyof ServerToClientEvents> = Parameters<ServerToClientEvents[E]>[0];

const { env, prisma, app } = createTestContext();
const httpServer = createServer();
const realtime = attachRealtime(httpServer, { prisma, env });
const clients: ClientSocket[] = [];
let url = '';

beforeAll(async () => {
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterEach(() => {
  for (const client of clients.splice(0)) client.disconnect();
});

afterAll(async () => {
  await realtime.close();
  await prisma.$disconnect();
});

function connect(token?: string): Promise<ClientSocket> {
  const socket: ClientSocket = connectClient(url, {
    auth: token === undefined ? {} : { token },
    reconnection: false,
    forceNew: true,
  });
  clients.push(socket);
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function waitFor<E extends keyof ServerToClientEvents>(
  socket: ClientSocket,
  event: E,
  match: (payload: Payload<E>) => boolean = () => true,
): Promise<Payload<E>> {
  return new Promise((resolve, reject) => {
    const handler = (payload: Payload<E>) => {
      if (!match(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler as never);
      resolve(payload);
    };
    const timer = setTimeout(() => {
      socket.off(event, handler as never);
      reject(new Error(`Evento ${event} não chegou`));
    }, 3000);
    socket.on(event, handler as never);
  });
}

async function createServerWith(ownerId: string, ...memberIds: string[]) {
  return prisma.server.create({
    data: {
      name: 'Amigos',
      ownerId,
      members: {
        create: [{ userId: ownerId, role: 'OWNER' }, ...memberIds.map((userId) => ({ userId }))],
      },
    },
  });
}

describe('socket connection', () => {
  it('rejects a connection without a valid token', async () => {
    await expect(connect()).rejects.toThrow('UNAUTHORIZED');
    await expect(connect('lixo')).rejects.toThrow('UNAUTHORIZED');
  });

  it("joins the rooms of the user's servers on connect", async () => {
    const ana = await signUp(app, 'Ana');
    const server = await createServerWith(ana.user.id);
    const socket = await connect(ana.token);

    const received = waitFor(socket, 'server:updated');
    const summary = { id: server.id, name: 'Novo nome', ownerId: ana.user.id, iconUrl: null };
    realtime.emitToServer(server.id, 'server:updated', { server: summary });
    expect(await received).toEqual({ server: summary });
  });

  it('joinServer adds open sockets to a new server room', async () => {
    const ana = await signUp(app, 'Ana');
    const socket = await connect(ana.token);
    const server = await createServerWith(ana.user.id);

    realtime.joinServer(ana.user.id, server.id);
    const received = waitFor(socket, 'server:deleted');
    realtime.emitToServer(server.id, 'server:deleted', { serverId: server.id });
    expect(await received).toEqual({ serverId: server.id });
  });
});

describe('presence', () => {
  it('emits presence online and offline to server rooms', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    await createServerWith(ana.user.id, bia.user.id);
    const anaSocket = await connect(ana.token);
    expect(realtime.isOnline(ana.user.id)).toBe(true);
    expect(realtime.isOnline(bia.user.id)).toBe(false);

    const online = waitFor(anaSocket, 'presence:update', (p) => p.userId === bia.user.id);
    const biaSocket = await connect(bia.token);
    expect(await online).toEqual({ userId: bia.user.id, online: true });
    expect(realtime.isOnline(bia.user.id)).toBe(true);

    const offline = waitFor(anaSocket, 'presence:update', (p) => p.userId === bia.user.id);
    biaSocket.disconnect();
    expect(await offline).toEqual({ userId: bia.user.id, online: false });
    expect(realtime.isOnline(bia.user.id)).toBe(false);
  });
});

describe('typing', () => {
  /** Junta os `typing` que o socket recebe. */
  function collectTyping(socket: ClientSocket) {
    const received: Payload<'typing'>[] = [];
    socket.on('typing', (p) => received.push(p));
    return received;
  }

  const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

  it('relays typing to other members only', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const caio = await signUp(app, 'Caio');
    const server = await createServerWith(ana.user.id, bia.user.id);
    await createServerWith(caio.user.id);
    const channel = await prisma.channel.create({
      data: { serverId: server.id, name: 'geral', type: 'TEXT' },
    });
    const [anaSocket, biaSocket, caioSocket] = await Promise.all([
      connect(ana.token),
      connect(bia.token),
      connect(caio.token),
    ]);
    const anaReceived = collectTyping(anaSocket);
    const caioReceived = collectTyping(caioSocket);

    const relayed = waitFor(biaSocket, 'typing');
    anaSocket.emit('typing:start', { channelId: channel.id });
    expect(await relayed).toEqual({ channelId: channel.id, userId: ana.user.id });

    await settle();
    expect(anaReceived).toEqual([]);
    expect(caioReceived).toEqual([]);
  });

  it('ignores typing for channels the user is not a member of', async () => {
    const ana = await signUp(app, 'Ana');
    const bia = await signUp(app, 'Bia');
    const caio = await signUp(app, 'Caio');
    const server = await createServerWith(ana.user.id, bia.user.id);
    const [text, voice] = await Promise.all([
      prisma.channel.create({ data: { serverId: server.id, name: 'geral', type: 'TEXT' } }),
      prisma.channel.create({ data: { serverId: server.id, name: 'Geral', type: 'VOICE' } }),
    ]);
    const [anaSocket, biaSocket, caioSocket] = await Promise.all([
      connect(ana.token),
      connect(bia.token),
      connect(caio.token),
    ]);
    const anaReceived = collectTyping(anaSocket);

    caioSocket.emit('typing:start', { channelId: text.id });
    biaSocket.emit('typing:start', { channelId: voice.id });
    biaSocket.emit('typing:start', { channelId: 'nao-existe' });
    // Um evento válido depois dos ignorados, para saber que eles já foram processados.
    const valid = waitFor(anaSocket, 'typing');
    biaSocket.emit('typing:start', { channelId: text.id });
    await valid;
    await settle();

    expect(anaReceived).toEqual([{ channelId: text.id, userId: bia.user.id }]);
  });
});
