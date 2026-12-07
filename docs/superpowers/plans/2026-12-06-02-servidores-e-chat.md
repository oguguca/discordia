# Plano 2: Servidores e chat (etapas 5 e 6)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a tela provisória "Olá, {nome}" pelo app de verdade: servidores, convites,
lista de membros com presença, perfil (nome e avatar) e canais de texto em tempo real com
histórico paginado, edição, exclusão e "digitando".

**Architecture:** Mutações por REST (validadas com zod de `packages/shared`). Depois de gravar,
a API emite o evento pelo Socket.IO para a sala `server:<id>`. O renderer mantém tudo no cache
do TanStack Query e o atualiza a partir dos eventos com funções puras (testadas). A presença
vem de uma contagem de sockets em memória na API.

**Tech Stack:** o do Plano 1, mais `socket.io@4.8.4` (API), `socket.io-client@4.8.4` (app e
testes da API). Sem `multer`: o avatar sobe como corpo binário (`express.raw`).

**Spec:** `docs/superpowers/specs/2026-12-06-discordia-design.md` (seções 2, 6.2 a 6.6, 6.13, 7
e 9).

Voz, câmera e tela ficam no Plano 3. Os canais de voz aparecem na lista, mas só ficam
clicáveis lá.

## Global Constraints

- Commits **sem** trailer `Co-Authored-By` e sem qualquer menção ao Claude.
- Interface em português do Brasil; código e identificadores em inglês.
- Tudo que envolve um servidor exige ser membro dele. Quem não é membro recebe **404**
  (não revela que o servidor ou canal existe). Membro sem permissão recebe **403 FORBIDDEN**.
- Dono (`OWNER`): renomear e apagar o servidor; criar, renomear e apagar canais. Membro
  (`MEMBER`): ler e enviar mensagens, gerar convites. Mensagem: só o autor edita ou apaga.
- Servidor novo nasce com o canal de texto `geral` e o canal de voz `Geral`.
- Convite: código de **8** caracteres aleatórios; `expiresAt` e `maxUses` opcionais.
- Mensagem: **2000** caracteres no máximo; página de **50**; ordem `createdAt` e `id`.
  Apagar é exclusão definitiva.
- Digitando: o cliente emite `typing:start` no máximo a cada **3 s**; o indicador expira em
  **5 s** sem novo evento.
- Avatar: PNG, JPEG ou WebP, até **2 MB**, validado pelos bytes iniciais; guardado em disco
  (`UPLOADS_DIR`, padrão `uploads`) e servido como estático pela API.
- Socket.IO autenticado com o access token no handshake (`auth.token`). Token expirado: o
  cliente renova e reconecta.
- Tokens nunca em `localStorage`; o refresh token nunca sai do main.
- Sem migração nova: o schema do Plano 1 já tem `Server`, `Member`, `Invite`, `Channel` e
  `Message`.

## Review Focus

1. **Último uso de um convite disputado por duas pessoas ao mesmo tempo.** Esperado: só uma
   entra; `uses` nunca passa de `maxUses`. Teste na Task 3 (`does not exceed maxUses under
   concurrent joins`).
2. **Usar de novo um convite de um servidor em que já está** (clique duplo, link reenviado).
   Esperado: entra no servidor sem erro e sem gastar um uso. Teste na Task 3 (`joining twice
   is idempotent and does not consume a use`).
3. **Mensagens com o mesmo `createdAt`** (rajada, colagem). Esperado: a paginação não duplica
   nem pula mensagens. Teste na Task 5 (`paginates without gaps when createdAt ties`).
4. **Quem envia recebe a mensagem duas vezes** (resposta do POST e evento do socket).
   Esperado: aparece uma vez só. Teste na Task 6 (`addMessage prepends once even if delivered
   twice`).
5. **Avatar falso ou grande demais** (texto renomeado para `.png`, foto de 5 MB). Esperado:
   recusa com mensagem clara (400 e 413), sem gravar nada. Testes na Task 4.

---

### Task 1: Contratos de servidores, canais, mensagens e tempo real

**Files:**
- Create: `packages/shared/src/users.ts`, `servers.ts`, `channels.ts`, `messages.ts`,
  `realtime.ts`
- Modify: `packages/shared/src/index.ts`
- Test: `packages/shared/src/chat.test.ts`

**Interfaces:**
- Produces (schemas zod e tipos `z.infer` com o mesmo nome em PascalCase):
  - `publicUser = { id, displayName, avatarUrl: string | null }` (sem e-mail);
    `updateProfileInput = { displayName }` (reusa `displayName` de `auth.ts`).
  - `serverName` (trim, 1 a 50); `createServerInput = updateServerInput = { name }`;
    `serverSummary = { id, name, ownerId }`; `serverDetail = serverSummary + { channels:
    ChannelView[] }`; `memberRole = 'OWNER' | 'MEMBER'`; `memberView = { user: PublicUser,
    role, joinedAt: string, online: boolean }`.
  - `INVITE_CODE_LENGTH = 8`; `createInviteInput = { expiresInDays: int 1..30 | null = 7,
    maxUses: int 1..100 | null = null }`; `inviteView = { code, serverId, expiresAt: string |
    null, maxUses: number | null, uses: number }`.
  - `channelType = 'TEXT' | 'VOICE'`; `channelName` (trim, 1 a 32); `channelView = { id,
    serverId, name, type, position }`; `createChannelInput = { name, type }`;
    `updateChannelInput = { name }`.
  - `MESSAGE_MAX_LENGTH = 2000`, `MESSAGES_PAGE_SIZE = 50`; `messageContent` (trim, 1 a 2000,
    mensagens "A mensagem está vazia" e "A mensagem pode ter no máximo 2000 caracteres");
    `createMessageInput = updateMessageInput = { content }`; `messageView = { id, channelId,
    authorId, content, createdAt: string, editedAt: string | null }`; `messagePage = {
    messages: MessageView[] /* mais novas primeiro */, hasMore: boolean }`; `messagesQuery = {
    before?: string, limit: coerce int 1..100 = 50 }`.
  - `realtime.ts`: `TYPING_THROTTLE_MS = 3000`, `TYPING_TTL_MS = 5000` e:

```ts
export interface ServerToClientEvents {
  'presence:update': (p: { userId: string; online: boolean }) => void;
  'member:joined': (p: { serverId: string; member: MemberView }) => void;
  'user:updated': (p: { user: PublicUser }) => void;
  'server:updated': (p: { server: ServerSummary }) => void;
  'server:deleted': (p: { serverId: string }) => void;
  'channel:created': (p: { channel: ChannelView }) => void;
  'channel:updated': (p: { channel: ChannelView }) => void;
  'channel:deleted': (p: { serverId: string; channelId: string }) => void;
  'message:created': (p: { message: MessageView }) => void;
  'message:updated': (p: { message: MessageView }) => void;
  'message:deleted': (p: { channelId: string; messageId: string }) => void;
  typing: (p: { channelId: string; userId: string }) => void;
}
export interface ClientToServerEvents {
  'typing:start': (p: { channelId: string }) => void;
}
```

- [ ] **Step 1: Testes que falham** (`chat.test.ts`):
  - `messageContent trims and rejects whitespace-only` (`'  oi  '` → `'oi'`; `'   '` falha)
  - `messageContent accepts 2000 chars and rejects 2001`
  - `createInviteInput defaults to 7 days and unlimited uses` (`{}` → `{ expiresInDays: 7,
    maxUses: null }`)
  - `createInviteInput rejects expiresInDays 0 and 31`
  - `serverName rejects empty and accepts 50 chars`
  - `channelName trims and rejects 33 chars`
  - `messagesQuery coerces limit and defaults to 50` (`{ limit: '20' }` → 20; `{}` → 50)
- [ ] **Step 2:** Run `npx vitest run packages/shared` → FAIL.
- [ ] **Step 3:** Implementar os arquivos e exportar tudo em `index.ts`.
- [ ] **Step 4:** Run `npx vitest run packages/shared` → PASS.
- [ ] **Step 5:** Commit `feat(shared): add server, channel, message and realtime contracts`.

---

### Task 2: Socket.IO na API com autenticação e presença

**Files:**
- Create: `apps/server/src/realtime/index.ts`, `realtime/presence.ts`,
  `realtime/presence.test.ts`, `apps/server/test/fakeRealtime.ts`,
  `apps/server/test/realtime.test.ts`
- Modify: `apps/server/src/app.ts` (`AppDeps` ganha `realtime`), `apps/server/src/index.ts`,
  `apps/server/test/helpers.ts`, `apps/server/package.json`

**Interfaces:**
- Consumes: `ServerToClientEvents`, `ClientToServerEvents` (Task 1); `verifyAccessToken`
  (`modules/auth/tokens.ts`).
- Produces:

```ts
// realtime/index.ts
export interface Realtime {
  emitToServer<E extends keyof ServerToClientEvents>(
    serverId: string, event: E, ...args: Parameters<ServerToClientEvents[E]>
  ): void;
  /** Põe os sockets abertos do usuário na sala do servidor (criou ou entrou agora). */
  joinServer(userId: string, serverId: string): void;
  /** Tira todos da sala (servidor apagado). */
  closeServer(serverId: string): void;
  isOnline(userId: string): boolean;
}
export function attachRealtime(
  httpServer: import('node:http').Server,
  deps: { prisma: PrismaClient; env: Env },
): Realtime & { close(): Promise<void> };

// realtime/presence.ts
export function createPresence(): {
  connect(userId: string): boolean;    // true se ficou online agora
  disconnect(userId: string): boolean; // true se ficou offline agora
  isOnline(userId: string): boolean;
};

// test/fakeRealtime.ts
export function createFakeRealtime(): Realtime & {
  emitted: { serverId: string; event: string; payload: unknown }[];
  joined: [userId: string, serverId: string][];
  closed: string[];
  online: Set<string>;
};

// test/helpers.ts
createTestContext(): { env; prisma; app; realtime: ReturnType<typeof createFakeRealtime> };
signUp(app: Express, displayName: string): Promise<{ user: AuthUser; token: string }>;
// e-mail `${displayName.toLowerCase()}@email.com`, senha 'segredo123'
```

- Handshake: `socket.handshake.auth.token`; ausente ou inválido → `next(new
  Error('UNAUTHORIZED'))`. Ao conectar: sala `user:<id>` e uma `server:<id>` por membership;
  se `presence.connect` devolver `true`, emite `presence:update { online: true }` para essas
  salas. No `disconnect`, o inverso. CORS do Socket.IO = `env.CORS_ORIGINS`.
- `index.ts`: `createServer()` → `attachRealtime(server, …)` → `server.on('request',
  createApp({ prisma, env, realtime }))`. O shutdown fecha o realtime.

- [ ] **Step 1:** Instalar `socket.io@4.8.4` em `apps/server` e `socket.io-client@4.8.4` como
  devDependency dele.
- [ ] **Step 2: Testes que falham:**
  - `presence.test.ts`: `reports online only on the first connection`, `reports offline only
    when the last connection closes` (duas conexões do mesmo usuário).
  - `realtime.test.ts` (servidor HTTP real na porta 0 e `socket.io-client`; servidor e
    membership criados direto pelo `prisma`):
    - `rejects a connection without a valid token` (`connect_error` com message
      `'UNAUTHORIZED'`)
    - `joins the rooms of the user's servers on connect` (`emitToServer` chega ao cliente)
    - `joinServer adds open sockets to a new server room`
    - `emits presence online and offline to server rooms` (A conectado; B conecta → A recebe
      `{ userId: B, online: true }`; B desconecta → `online: false`)
- [ ] **Step 3:** Run `npx vitest run apps/server` → FAIL nos novos.
- [ ] **Step 4:** Implementar. Os testes de auth continuam passando com o `createFakeRealtime`.
- [ ] **Step 5:** Run `npx vitest run apps/server` → PASS.
- [ ] **Step 6:** Commit `feat(server): add authenticated Socket.IO with presence`.

---

### Task 3: Servidores, membros e convites na API

**Files:**
- Create: `apps/server/src/modules/servers/servers.routes.ts`, `servers.service.ts`,
  `access.ts`, `permissions.ts`, `permissions.test.ts`, `inviteCode.ts`,
  `apps/server/src/modules/invites/invites.routes.ts`, `invites.service.ts`,
  `apps/server/src/modules/users/publicUser.ts`, `apps/server/test/servers.test.ts`,
  `apps/server/test/invites.test.ts`
- Modify: `apps/server/src/app.ts`

**Interfaces:**
- Consumes: Task 1 (schemas), Task 2 (`Realtime`, `signUp`, `createFakeRealtime`).
- Produces:
  - `access.ts`: `requireMember(prisma, serverId, userId): Promise<Member>` (404
    `'Servidor não encontrado'`); `requireOwner(prisma, serverId, userId): Promise<Member>`
    (404 se não for membro, 403 `'Só o dono do servidor pode fazer isso'` se for membro).
  - `permissions.ts`: `canManageServer(role: MemberRole): boolean`,
    `canManageChannels(role: MemberRole): boolean`, `canEditMessage(userId: string, authorId:
    string): boolean`.
  - `inviteCode.ts`: `generateInviteCode(): string` com `crypto.randomInt` sobre
    `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (sem O, 0, I, 1). Colisão (P2002): tenta de novo, até 3
    vezes.
  - `publicUser.ts`: `toPublicUser(user: User, env: Pick<Env, 'PUBLIC_URL'>): PublicUser`.

| Rota | Quem | Resposta | Evento |
|---|---|---|---|
| `GET /servers` | logado | `ServerSummary[]` por `joinedAt` | |
| `POST /servers` `{ name }` | logado | 201 `ServerDetail`; dono como `OWNER`; canais `geral` (TEXT) e `Geral` (VOICE) | `joinServer(dono)` |
| `GET /servers/:serverId` | membro | `ServerDetail`, canais por `type`, `position`, `createdAt` | |
| `PATCH /servers/:serverId` `{ name }` | dono | `ServerSummary` | `server:updated` |
| `DELETE /servers/:serverId` | dono | 204 | `server:deleted`, depois `closeServer` |
| `GET /servers/:serverId/members` | membro | `MemberView[]`, `online` de `realtime.isOnline` | |
| `POST /servers/:serverId/invites` | membro | 201 `InviteView` | |
| `POST /invites/:code/join` | logado | 200 `ServerDetail` | `member:joined`, `joinServer` |

- Entrar por convite: código em maiúsculas. Inexistente → 404 `'Convite inválido'`;
  vencido → 404 `'Este convite expirou'`; esgotado → 404 `'Este convite atingiu o limite de
  usos'`. Já é membro → 200 com o servidor, sem gastar uso. O uso é consumido num
  `$transaction` com `updateMany` condicional (`uses: { lt: prisma.invite.fields.maxUses }`
  ou `maxUses: null`, e não vencido) seguido do `member.create`; `count === 0` decide entre
  vencido e esgotado.

- [ ] **Step 1: Testes que falham:**
  - `permissions.test.ts`: `only OWNER manages server and channels`, `only the author edits
    a message`.
  - `servers.test.ts`: `creates a server with default channels and owner membership`,
    `lists only servers the user belongs to`, `hides a server from non-members with 404`,
    `lets only the owner rename and delete (403 for members)`, `delete emits server:deleted
    and closes the room`, `lists members with the online flag` (via `realtime.online`).
  - `invites.test.ts`: `any member creates an invite with an 8-char code`, `join adds the
    member and emits member:joined`, `rejects unknown, expired and exhausted invites`,
    `joining twice is idempotent and does not consume a use`, `does not exceed maxUses under
    concurrent joins` (`maxUses: 1`, dois `join` em `Promise.all` → um 200, um 404, `uses`
    = 1).
- [ ] **Step 2:** Run `npx vitest run apps/server` → FAIL.
- [ ] **Step 3:** Implementar e montar as rotas em `app.ts` atrás de `requireAuth`.
- [ ] **Step 4:** Run `npx vitest run apps/server` → PASS.
- [ ] **Step 5:** Commit `feat(server): add servers, members and invites`.

---

### Task 4: Perfil e avatar na API

**Files:**
- Create: `apps/server/src/modules/users/users.routes.ts`, `users.service.ts`,
  `imageType.ts`, `imageType.test.ts`, `apps/server/test/users.test.ts`
- Modify: `apps/server/src/env.ts` (`UPLOADS_DIR`, padrão `'uploads'`), `apps/server/src/app.ts`,
  `apps/server/src/http/errors.ts`, `apps/server/.env.example`, `apps/server/test/helpers.ts`
  (`UPLOADS_DIR` numa pasta de `mkdtemp`)

**Interfaces:**
- Consumes: `toAuthUser` (`auth.service.ts`), `toPublicUser` (Task 3), `Realtime`.
- Produces:
  - `detectImageType(bytes: Uint8Array): 'png' | 'jpeg' | 'webp' | null` (PNG `89 50 4E 47
    0D 0A 1A 0A`; JPEG `FF D8 FF`; WebP `RIFF` nos bytes 0-3 e `WEBP` nos bytes 8-11).
  - `PATCH /users/me` `{ displayName }` → `AuthUser`; emite `user:updated` (com
    `PublicUser`) para cada servidor do usuário.
  - `PUT /users/me/avatar`, corpo binário com `Content-Type` `image/png`, `image/jpeg` ou
    `image/webp` (`express.raw`, `limit: '2mb'`) → `AuthUser`. Grava
    `avatars/<userId>-<8 hex>.<ext>` em `UPLOADS_DIR`, apaga o arquivo anterior e emite
    `user:updated`. Tipo pelos bytes, não pelo cabeçalho: não reconhecido → 400 VALIDATION
    `'Use uma imagem PNG, JPEG ou WebP'`.
  - `errorHandler`: erro do body-parser com `type === 'entity.too.large'` → 413 VALIDATION
    `'Arquivo grande demais (máximo de 2 MB)'`.
  - `app.use('/uploads', …express.static(UPLOADS_DIR))` com `Cross-Origin-Resource-Policy:
    cross-origin` (o `helmet` bloqueia por padrão, e o app roda em outra origem) e
    `Cache-Control` de 1 dia (o nome do arquivo muda a cada troca).

- [ ] **Step 1: Testes que falham:**
  - `imageType.test.ts`: `detects png, jpeg and webp by magic bytes`, `returns null for text
    and truncated headers`.
  - `users.test.ts`: `updates display name and emits user:updated to the user's servers`,
    `stores an avatar and serves it cross-origin` (GET do `avatarUrl` → 200 com
    `cross-origin-resource-policy: cross-origin`), `replacing an avatar deletes the old file`,
    `rejects a non-image disguised as PNG with 400`, `rejects avatars over 2 MB with 413`.
- [ ] **Step 2:** Run `npx vitest run apps/server` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run `npx vitest run apps/server` → PASS.
- [ ] **Step 5:** Commit `feat(server): add profile name and avatar upload`.

---

### Task 5: Canais, mensagens e "digitando" na API

**Files:**
- Create: `apps/server/src/modules/channels/channels.routes.ts`, `channels.service.ts`,
  `apps/server/src/modules/messages/messages.routes.ts`, `messages.service.ts`,
  `apps/server/test/channels.test.ts`, `apps/server/test/messages.test.ts`
- Modify: `apps/server/src/app.ts`, `apps/server/src/realtime/index.ts`,
  `apps/server/test/realtime.test.ts`

**Interfaces:**
- Consumes: Tasks 1 a 3 (`requireMember`, `requireOwner`, `canEditMessage`, `Realtime`).
- Produces:

| Rota | Quem | Resposta | Evento |
|---|---|---|---|
| `POST /servers/:serverId/channels` `{ name, type }` | dono | 201 `ChannelView`, `position` = maior do tipo + 1 | `channel:created` |
| `PATCH /channels/:channelId` `{ name }` | dono | `ChannelView` | `channel:updated` |
| `DELETE /channels/:channelId` | dono | 204 | `channel:deleted` |
| `GET /channels/:channelId/messages?before&limit` | membro | `MessagePage` | |
| `POST /channels/:channelId/messages` `{ content }` | membro | 201 `MessageView` | `message:created` |
| `PATCH /messages/:messageId` `{ content }` | autor | `MessageView` com `editedAt` | `message:updated` |
| `DELETE /messages/:messageId` | autor | 204 | `message:deleted` |

- Canal ou mensagem de servidor em que não é membro → 404 `'Canal não encontrado'` /
  `'Mensagem não encontrada'`. Mensagem em canal de voz → 400 VALIDATION `'Canal de voz não
  tem mensagens'`. Editar ou apagar mensagem alheia → 403.
- Paginação: `orderBy [{ createdAt: 'desc' }, { id: 'desc' }]`, `take: limit + 1` para
  `hasMore`. Com `before`, só linhas com `createdAt < c.createdAt` ou (`createdAt =
  c.createdAt` e `id < c.id`), onde `c` é a mensagem do cursor (de outro canal ou inexistente
  → 400).
- Socket: `typing:start { channelId }` → se o usuário é membro do servidor do canal e o canal
  é TEXT, `socket.to('server:<id>').emit('typing', { channelId, userId })`; senão ignora em
  silêncio.

- [ ] **Step 1: Testes que falham:**
  - `channels.test.ts`: `owner creates, renames and deletes channels with events`,
    `members cannot manage channels (403)`.
  - `messages.test.ts`: `sends a message and emits message:created`, `rejects messages in
    voice channels`, `paginates 50 at a time with hasMore`, `paginates without gaps when
    createdAt ties` (`createMany` de 120 com o mesmo `createdAt`; percorrer com `limit: 50`
    → 120 ids únicos), `only the author edits (sets editedAt) or deletes`, `non-members get
    404`.
  - `realtime.test.ts`: `relays typing to other members only` (quem digita não recebe),
    `ignores typing for channels the user is not a member of`.
- [ ] **Step 2:** Run `npx vitest run apps/server` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run `npx vitest run apps/server` → PASS.
- [ ] **Step 5:** Commit `feat(server): add channels, messages and typing`.

---

### Task 6: Camada de dados em tempo real no app

**Files:**
- Create: `apps/desktop/src/renderer/src/lib/socket.ts`, `lib/queryClient.ts`,
  `features/realtime/useRealtimeSync.ts`, `features/servers/queries.ts`,
  `features/servers/serverCache.ts` (+ `.test.ts`), `features/servers/parseInviteCode.ts`
  (+ `.test.ts`), `features/messages/queries.ts`, `features/messages/messageCache.ts`
  (+ `.test.ts`), `features/messages/typing.ts` (+ `.test.ts`)
- Modify: `lib/apiClient.ts` (+ teste), `lib/api.ts`, `features/auth/sessionStore.ts`,
  `features/auth/useAuth.ts`, `main.tsx`, `apps/desktop/src/common/ipc.ts`,
  `apps/desktop/src/preload/index.ts`, `apps/desktop/src/main/ipc.ts`,
  `apps/desktop/package.json`

(Caminhos de `features/` e `lib/` relativos a `apps/desktop/src/renderer/src/`.)

**Interfaces:**
- Consumes: Task 1 (tipos e constantes); rotas e eventos das Tasks 2 a 5.
- Produces:
  - `ApiClient.refresh(): Promise<string>`: o mesmo refresh compartilhado do caminho de 401.
  - `sessionStore.setUser(user: AuthUser): void`.
  - `lib/queryClient.ts`: `queryClient` (sai de `main.tsx`). `useAuth().logout()` e
    `sessionStore.signOut` passam a chamar `queryClient.clear()` e `disconnectSocket()`.
  - `lib/socket.ts`: `type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>`;
    `connectSocket(): AppSocket` (idempotente; `transports: ['websocket']`; `auth` como função
    que lê `sessionStore.get().accessToken`); `disconnectSocket(): void`;
    `useSocketEvent<E extends keyof ServerToClientEvents>(event: E, handler:
    ServerToClientEvents[E]): void`. Em `connect_error` com `'UNAUTHORIZED'`: `api.refresh()`
    e `socket.connect()`; se o refresh falhar, `sessionStore.signOut('Sua sessão expirou.
    Entre de novo.')`.
  - `window.discordia.clipboard.writeText(text: string): Promise<void>` (canal
    `clipboard:write-text`; o main aceita só string de até 2000 caracteres e usa o
    `clipboard` do Electron). O `navigator.clipboard` não serve: o handler de permissões do
    main só libera mídia.
  - Chaves: `qk.servers = ['servers']`, `qk.server(id) = ['server', id]`,
    `qk.members(serverId) = ['members', serverId]`, `qk.messages(channelId) = ['messages',
    channelId]`.
  - Hooks: `useServers`, `useServer(id)`, `useMembers(serverId)`, `useMessages(channelId)`
    (`useInfiniteQuery`, `pageParam` = id da mensagem mais antiga da página, `undefined` na
    primeira); mutações `useCreateServer`, `useJoinServer`, `useUpdateServer`,
    `useDeleteServer`, `useCreateInvite`, `useCreateChannel`, `useUpdateChannel`,
    `useDeleteChannel`, `useSendMessage`, `useEditMessage`, `useDeleteMessage`,
    `useUpdateProfile`, `useUploadAvatar` (corpo `Blob`, `Content-Type` do arquivo). Após
    sucesso, cada mutação aplica a resposta no cache com as funções abaixo.
  - `serverCache.ts`: `upsertMember(list: MemberView[], m: MemberView): MemberView[]`,
    `setPresence(list, userId: string, online: boolean)`, `updateUser(list, user: PublicUser)`,
    `sortMembers(list)` (online primeiro, depois `displayName` com `localeCompare('pt-BR')`),
    `upsertChannel(detail: ServerDetail, ch: ChannelView): ServerDetail`,
    `removeChannel(detail, channelId: string): ServerDetail`.
  - `messageCache.ts`, sobre `InfiniteData<MessagePage, string | undefined>`:
    `addMessage(data, msg)` (entra no início da primeira página; ignora id repetido),
    `replaceMessage(data, msg)`, `removeMessage(data, messageId)`.
  - `typing.ts`: `createTypingTracker(now: () => number = Date.now): { add(channelId,
    userId): void; remove(channelId, userId): void; active(channelId): string[];
    subscribe(listener: () => void): () => void }` com `TYPING_TTL_MS` (`add` e `remove`
    avisam os listeners); `typingTracker = createTypingTracker()` (instância do app);
    `typingText(names: string[]): string | null`;
    `shouldEmitTyping(lastSentAt: number | null, now: number): boolean` com
    `TYPING_THROTTLE_MS`.
  - `parseInviteCode(input: string): string | null`: aceita o código puro (qualquer caixa,
    com espaços nas pontas) e `discordia://invite/<código>` (com ou sem `/` final); devolve
    em maiúsculas.
  - `useRealtimeSync(): void`: assina todos os eventos e aplica no cache. `user:updated` do
    próprio usuário também chama `sessionStore.setUser`. `server:deleted` tira o servidor de
    `qk.servers` e remove as queries dele. `typing` chama `typingTracker.add`;
    `message:created` também chama `typingTracker.remove(channelId, authorId)`.

- [ ] **Step 1:** Instalar `socket.io-client@4.8.4` em `apps/desktop`.
- [ ] **Step 2: Testes que falham:**
  - `apiClient.test.ts`: `refresh() shares the in-flight refresh with 401 retries`.
  - `serverCache.test.ts`: `setPresence flips only the matching user`, `upsertMember does not
    duplicate`, `sortMembers puts online first then by name`, `removeChannel drops the
    channel`.
  - `messageCache.test.ts`: `addMessage prepends once even if delivered twice`,
    `replaceMessage updates content and editedAt in any page`, `removeMessage removes from
    any page`.
  - `typing.test.ts`: `expires a typist after 5 s`, `remove clears a typist immediately`,
    `notifies subscribers on add and remove`,
    `typingText for 1, 2 and 3+ names` ("Bia está digitando…", "Bia e Léo estão
    digitando…", "Várias pessoas estão digitando…"; `[]` → `null`), `shouldEmitTyping
    throttles to 3 s`.
  - `parseInviteCode.test.ts`: `accepts bare codes, lowercase, spaces and discordia links`,
    `rejects wrong length and ambiguous characters`.
- [ ] **Step 3:** Run `npx vitest run apps/desktop` → FAIL.
- [ ] **Step 4:** Implementar.
- [ ] **Step 5:** Run `npx vitest run apps/desktop` → PASS.
- [ ] **Step 6:** Commit `feat(desktop): add realtime data layer`.

---

### Task 7: Layout do app, servidores, convites, membros e perfil

**Files:**
- Create (em `apps/desktop/src/renderer/src/`): `components/Dialog.tsx`,
  `components/ConfirmDialog.tsx`, `components/Avatar.tsx`, `features/servers/AppLayout.tsx`,
  `ServerRail.tsx`, `EmptyState.tsx`, `CreateServerDialog.tsx`, `JoinServerDialog.tsx`,
  `InviteDialog.tsx`, `ServerSettingsDialog.tsx`, `MemberList.tsx`, `ServerIndex.tsx`,
  `InvitePage.tsx`, `features/channels/ChannelList.tsx`, `ChannelDialog.tsx`,
  `features/messages/ChannelPage.tsx`, `features/profile/UserPanel.tsx`,
  `ProfileDialog.tsx`
- Modify: `router.tsx`
- Delete: `pages/HomePage.tsx`

**Interfaces:**
- Consumes: Task 6 inteira; `Button` e `Field`; tokens de `index.css`.
- Produces: rotas (todas atrás do `SessionGate` autenticado, dentro do `AppLayout`, que
  chama `connectSocket()` e `useRealtimeSync()`):
  - `/`: sem servidores → `EmptyState` ("Criar servidor" e "Entrar em servidor"); com
    servidores → vai para o primeiro.
  - `/servers/:serverId` → `ServerIndex` vai para o primeiro canal TEXT.
  - `/servers/:serverId/channels/:channelId` → `ChannelPage` (nesta task, só o cabeçalho
    `# nome`; as mensagens entram na Task 8). Canal ou servidor apagado enquanto aberto → volta
    para `/servers/:serverId` ou `/`.
  - `/invite/:code` → `InvitePage` entra pelo convite e redireciona; erro mostra a mensagem
    da API com um botão para voltar.

```
┌────┬───────────────┬──────────────────────────────┬─────────────┐
│ S1 │ Turma       ⚙ │ # geral                      │ Online — 2  │
│ S2 │ TEXTO       + │                              │  ● Bia      │
│ ＋ │  # geral      │  (mensagens: Task 8)         │  ● Léo      │
│ ⇥  │ VOZ         + │                              │ Offline — 1 │
│    │  🔊 Geral     │                              │  ○ Nanda    │
│    ├───────────────┤                              │             │
│    │ (A) Ana  ⚙ ⏻ │                              │             │
└────┴───────────────┴──────────────────────────────┴─────────────┘
```

- `ServerRail`: um botão por servidor (iniciais, `aria-label` com o nome, marca do
  selecionado que não depende só de cor), "+" (Criar servidor) e "Entrar em servidor".
- Cabeçalho do servidor: "Convidar pessoas" para todos; engrenagem (renomear, apagar) só
  para o dono. "+" nas seções de canais só para o dono; menu de contexto do canal (renomear,
  apagar) só para o dono.
- Canais de voz aparecem com ícone `Volume2`, sem ação até o Plano 3 (`aria-disabled`).
- `InviteDialog`: gera o convite (padrões da API), mostra o código e o link
  `discordia://invite/<código>` com botões "Copiar" (via `window.discordia.clipboard`) e o
  aviso "Vale por 7 dias".
- `JoinServerDialog`: um `Field` "Código ou link do convite" validado com `parseInviteCode`.
- `MemberList`: seções "Online — N" e "Offline — N" (o estado não depende só da cor),
  `Avatar` com ponto de presença, coroa ou rótulo "dono" para o `OWNER`.
- `UserPanel` (canto inferior esquerdo): avatar, nome, botão de perfil e "Sair".
  `ProfileDialog`: nome de exibição e foto (`<input type="file" accept="image/png,
  image/jpeg,image/webp">`, prévia, erro da API em português).
- `Avatar`: imagem `avatarUrl` com `object-cover`; sem foto, a inicial sobre uma cor fixa
  por usuário (rose, sky, mint ou marigold, por hash do id).
- `Dialog`: `<dialog>` nativo com `showModal()` (foco preso e Esc de graça). `ConfirmDialog`
  para tudo que apaga: nomeia o que será apagado e as consequências, botão destrutivo em
  coral, foco inicial em "Cancelar".
- Visual: skill `frontend-design`, mantendo a identidade do login (noite berinjela, cravo só
  na ação principal, Bricolage só em títulos).

- [ ] **Step 1:** Implementar componentes e rotas; apagar `HomePage.tsx`.
- [ ] **Step 2:** Run `npm run lint && npm run typecheck && npm test` → tudo verde.
- [ ] **Step 3: Verificação manual** com a API rodando, `npm run dev -w @discordia/desktop`
  (Ana) e `npm run dev:second -w @discordia/desktop` (Bia):
  1. Ana sem servidores vê o estado vazio; cria "Turma" e cai em `# geral`; aparecem `geral`
     e `Geral`.
  2. Ana gera um convite e copia o link; Bia cola em "Entrar em servidor" e entra. Ana vê
     Bia surgir em "Online" sem recarregar.
  3. Bia fecha o app: Ana vê Bia ir para "Offline" em poucos segundos.
  4. Ana troca nome e foto: Bia vê a mudança na lista de membros.
  5. Bia não vê a engrenagem nem o "+". Ana cria, renomeia e apaga um canal: Bia vê ao vivo.
  6. Ana apaga o servidor: Bia volta para o estado vazio.
  7. Ana sai e entra com outra conta na mesma janela: nada do usuário anterior aparece.
- [ ] **Step 4:** Commit `feat(desktop): add app layout with servers, invites, members and
  profile`.

---

### Task 8: Chat de texto no app

**Files:**
- Create (em `apps/desktop/src/renderer/src/features/messages/`): `MessageList.tsx`,
  `MessageItem.tsx`, `Composer.tsx`, `TypingIndicator.tsx`
- Modify: `features/messages/ChannelPage.tsx`

**Interfaces:**
- Consumes: `useMessages`, `useSendMessage`, `useEditMessage`, `useDeleteMessage`,
  `useMembers` (nome e avatar do autor por `authorId`), `typingTracker`, `typingText`,
  `shouldEmitTyping`, `connectSocket`,
  `ConfirmDialog`, `Avatar`.
- Produces: o canal de texto completo dentro de `ChannelPage`.

- `MessageList`: contêiner com `flex-col-reverse` (a rolagem fica presa ao fim e as páginas
  antigas entram sem mexer na posição); sentinela no topo com `IntersectionObserver` chama
  `fetchNextPage` enquanto `hasNextPage`. Mensagens seguidas do mesmo autor em até 5 minutos
  ficam agrupadas (cabeçalho com avatar, nome e hora, ex.: "hoje às 14:32"). Editada mostra
  "(editada)". Autor que não está mais na lista de membros aparece como "Usuário removido".
- `MessageItem`: nas próprias mensagens, ações "Editar" (edição no lugar: Enter salva, Esc
  cancela) e "Apagar" (`ConfirmDialog`), visíveis no hover e no foco do teclado.
- `Composer`: `textarea` que cresce; Enter envia, Shift+Enter quebra linha; placeholder
  "Conversar em #<canal>"; contador a partir de 1800 caracteres e envio bloqueado acima de
  2000; erro de envio aparece abaixo, sem apagar o texto; emite `typing:start` quando
  `shouldEmitTyping` permitir.
- `TypingIndicator`: `typingText` com os nomes de `typingTracker.active(channelId)`;
  re-renderiza por `typingTracker.subscribe` e a cada segundo enquanto houver alguém (para
  expirar); `aria-live="polite"`.

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** Run `npm run lint && npm run typecheck && npm test` → tudo verde.
- [ ] **Step 3: Verificação manual** com Ana e Bia no mesmo canal:
  1. Mensagens chegam ao vivo nos dois lados, sem duplicar para quem enviou.
  2. Bia digita: Ana vê "Bia está digitando…", que some 5 s depois de parar ou quando a
     mensagem chega.
  3. Com 120 mensagens no canal (enviar por um script contra a API), rolar até o topo
     carrega as antigas sem pular a posição e sem repetir mensagens.
  4. Editar mostra "(editada)" nos dois lados; apagar pede confirmação e some nos dois lados.
  5. Mensagem só com espaços não envia; acima de 2000 caracteres o envio fica bloqueado com
     aviso.
  6. Derrubar a API com Ctrl+C e subir de novo: o app reconecta sozinho e volta a receber
     mensagens.
- [ ] **Step 4:** Commit `feat(desktop): add text chat with history, edits and typing`.
