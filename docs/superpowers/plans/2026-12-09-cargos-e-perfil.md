# Plano: Cargos, imagem do servidor e mini perfil

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O servidor ganha imagem e cargos coloridos (só visuais), cada pessoa ganha banner, e
clicar em alguém abre um mini perfil com banner, foto, nome, presença e cargos.

**Architecture:** Duas tabelas novas (`Role`, `RoleAssignment`) e `User.bannerPath`. A API ganha
rotas de cargos sob `/servers/:serverId/roles` e `/servers/:serverId/members/:userId/roles`,
todas as escritas só do dono, e dois eventos de socket (`roles:updated` com a lista inteira,
`member:roles` com os cargos de um membro). Os uploads (avatar, ícone, banner) passam a usar um
helper único. No app, a cor do nome é calculada a partir do cache de membros e de cargos; o mini
perfil é um `popover="auto"` nativo ancorado em quem foi clicado.

**Tech Stack:** o dos Planos 1 a 3 (Express, Prisma 7, Socket.IO, React 19, TanStack Query,
Tailwind 4, Electron 45). Nada novo: arrastar usa o drag and drop nativo do HTML, e o mini
perfil usa a Popover API e o CSS anchor positioning do Chromium do Electron 45.

**Spec:** `docs/superpowers/specs/2026-12-07-cargos-e-perfil-design.md` (e o principal,
`2026-12-06-discordia-design.md`, seções 6.4 e 6.13).

## Global Constraints

- Commits **sem** `Co-Authored-By` e sem qualquer menção ao Claude. Um commit pequeno por mudança.
- Interface em pt-BR; código e identificadores em inglês.
- Cargo não dá permissão nenhuma. Toda escrita de cargo, de atribuição e da imagem do servidor
  é só do dono, checada na API com `requireOwner` (403 `'Só o dono do servidor pode fazer isso'`).
  Não membro recebe 404 (`requireMember`).
- Imagens: PNG, JPEG ou WebP, validadas pelos bytes (`detectImageType`). Ícone do servidor até
  **2 MB**, avatar até **2 MB**, banner até **4 MB**. Pastas: `uploads/avatars/`,
  `uploads/icons/`, `uploads/banners/`. Nome novo a cada troca; o arquivo antigo é apagado.
- Cargos: até **50** por servidor; nome com trim, **1 a 32** caracteres, repetição permitida;
  cor `#rrggbb` (guardada em minúsculas) ou `null`.
- Ordem dos cargos: **maior `position` primeiro**, empate por `createdAt` crescente. A API sempre
  devolve nessa ordem, e os `roleIds` de cada membro seguem a mesma ordem.
- Cor do nome: a do cargo mais alto que tenha cor; sem isso, a cor padrão de hoje.
- Apagar servidor apaga cargos; apagar cargo apaga atribuições; membro removido perde as dele.
- Contratos em `packages/shared`, com zod.

## Review Focus

1. Id de cargo de **outro servidor** usado em editar, apagar, atribuir ou reordenar: tem que dar
   404 `'Cargo não encontrado'` e não mexer em nada (testes nas Tasks 4 e 5).
2. Reordenação com lista incompleta, repetida ou com id alheio, ou feita enquanto outro cargo é
   criado: 400 ou 409, e as posições ficam como estavam (Task 4).
3. Cargo apagado ainda presente nos `roleIds` do cache do app: some na hora e a cor do nome volta
   para a do próximo cargo ou para a padrão (Task 6).
4. Upload com bytes que não são imagem mas `Content-Type` de imagem, ou acima do limite: 400 ou
   413 com o limite certo na mensagem (2 MB ou 4 MB) (Tasks 2 e 3).
5. Cor escolhida pelo campo hex que fica ilegível no tema escuro (ex.: `#000000`): o nome aparece
   clareado até contraste 4,5:1, em todo lugar (Task 6).

---

### Task 1: Contratos e modelo de dados

**Files:**
- Create: `packages/shared/src/roles.ts`, `packages/shared/src/roles.test.ts`,
  `packages/shared/src/images.ts`, `packages/shared/src/images.test.ts`
- Modify: `packages/shared/src/{index,users,auth,servers,realtime}.ts`
- Modify: `apps/server/prisma/schema.prisma`; create migration `*_roles_and_images`
- Modify: `apps/server/src/modules/users/publicUser.ts`,
  `apps/server/src/modules/servers/servers.service.ts`,
  `apps/server/src/modules/invites/invites.service.ts`, `apps/server/test/helpers.ts`
- Modify: `apps/desktop/src/renderer/src/features/servers/queries.ts` (só o que o typecheck pedir)

**Interfaces:**
- Produces (shared):
  - `ROLE_LIMIT = 50`, `roleName`, `roleColor`, `createRoleInput` (`{ name, color? = null }`),
    `updateRoleInput` (`{ name?, color? }`, ao menos um), `reorderRolesInput`
    (`{ roleIds: string[] }`, 1 a 50, sem repetidos), `roleView`
    (`{ id, serverId, name, color: string | null, position: number }`), `memberRoles`
    (`{ userId, roleIds: string[] }`) e os tipos `RoleView`, `MemberRoles`, `CreateRoleInput`,
    `UpdateRoleInput`, `ReorderRolesInput`.
  - `images.ts`: `IMAGE_CONTENT_TYPES = ['image/png','image/jpeg','image/webp']`,
    `AVATAR_MAX_BYTES = 2 MiB`, `SERVER_ICON_MAX_BYTES = 2 MiB`, `BANNER_MAX_BYTES = 4 MiB`,
    `imageFileError(file: { type: string; size: number }, maxBytes: number): string | null`.
  - `publicUser` e `authUser` ganham `bannerUrl: string | null`; `serverSummary` ganha
    `iconUrl: string | null`; `memberView` ganha `roleIds: string[]`.
  - `ServerToClientEvents` ganha
    `'roles:updated': (p: { serverId: string; roles: RoleView[] }) => void` e
    `'member:roles': (p: { serverId: string } & MemberRoles) => void`.
- Produces (server): `uploadUrl(env: Pick<Env,'PUBLIC_URL'>, path: string | null): string | null`
  em `publicUser.ts`; `toServerSummary(server, env)` (agora pede `env`);
  `MEMBER_INCLUDE` exportado de `servers.service.ts` (o `include` com `user` e `roles`
  ordenados) e `toMemberView` lendo `roleIds` dele.

- [ ] **Step 1: Escrever os testes de contrato**

```ts
// roles.test.ts
it('trims role names and enforces 1..32', () => {
  expect(createRoleInput.parse({ name: '  Mod ' })).toEqual({ name: 'Mod', color: null });
  expect(createRoleInput.safeParse({ name: '   ' }).success).toBe(false);
  expect(createRoleInput.safeParse({ name: 'x'.repeat(33) }).success).toBe(false);
});
it('accepts #rrggbb or null and lowercases', () => {
  expect(createRoleInput.parse({ name: 'A', color: '#FFaa00' }).color).toBe('#ffaa00');
  expect(createRoleInput.safeParse({ name: 'A', color: 'red' }).success).toBe(false);
  expect(createRoleInput.safeParse({ name: 'A', color: '#fff' }).success).toBe(false);
});
it('requires at least one field on update', () => {
  expect(updateRoleInput.safeParse({}).success).toBe(false);
  expect(updateRoleInput.parse({ color: null })).toEqual({ color: null });
});
it('rejects duplicated ids on reorder', () => {
  expect(reorderRolesInput.safeParse({ roleIds: ['a', 'a'] }).success).toBe(false);
  expect(reorderRolesInput.safeParse({ roleIds: [] }).success).toBe(false);
});
// images.test.ts
it('names the problem with a picked file', () => {
  expect(imageFileError({ type: 'image/gif', size: 1 }, AVATAR_MAX_BYTES))
    .toBe('Use uma imagem PNG, JPEG ou WebP');
  expect(imageFileError({ type: 'image/png', size: BANNER_MAX_BYTES + 1 }, BANNER_MAX_BYTES))
    .toBe('Arquivo grande demais (máximo de 4 MB)');
  expect(imageFileError({ type: 'image/webp', size: 10 }, AVATAR_MAX_BYTES)).toBeNull();
});
```

Mensagens zod: `'O nome do cargo é obrigatório'`, `'O nome do cargo pode ter no máximo 32
caracteres'`, `'Cor inválida (use #RRGGBB)'`, `'Nada para alterar'`, `'Cargo repetido na lista'`.

- [ ] **Step 2: Rodar e ver falhar** — `npm test -w packages/shared` → FAIL (módulos não existem).
- [ ] **Step 3: Implementar `roles.ts`, `images.ts` e os campos novos**; exportar em `index.ts`.
- [ ] **Step 4: Rodar** — `npm test -w packages/shared` → PASS.
- [ ] **Step 5: Schema Prisma**

```prisma
model Role {
  id        String   @id @default(cuid())
  serverId  String
  name      String
  color     String?
  position  Int
  createdAt DateTime @default(now())

  server      Server           @relation(fields: [serverId], references: [id], onDelete: Cascade)
  assignments RoleAssignment[]

  @@index([serverId])
}

model RoleAssignment {
  serverId String
  userId   String
  roleId   String

  member Member @relation(fields: [serverId, userId], references: [serverId, userId], onDelete: Cascade)
  role   Role   @relation(fields: [roleId], references: [id], onDelete: Cascade)

  @@id([serverId, userId, roleId])
  @@index([roleId])
}
```

Mais `User.bannerPath String?`, `Server.roles Role[]`, `Member.roles RoleAssignment[]`.
Rodar `npm run db:migrate -w apps/server -- --name roles_and_images` (gera a migração e o client).
Pôr `"Role"` e `"RoleAssignment"` no `TRUNCATE` de `test/helpers.ts`.

- [ ] **Step 6: Mapeadores da API.** `toPublicUser` usa `uploadUrl` para `avatarUrl` e
  `bannerUrl`; `toServerSummary(server, env)` devolve `iconUrl`; `MEMBER_INCLUDE =
  { user: true, roles: { select: { roleId: true }, orderBy: [{ role: { position: 'desc' } },
  { role: { createdAt: 'asc' } }] } }` usado em `members()` e no `join` dos convites.
  Ajustar `addServer` e `applyOwnProfile` no app para os campos novos.
- [ ] **Step 7: Verificar tudo** — `npm run typecheck && npm test` → PASS (os testes da API que
  comparam `PublicUser`/`ServerSummary` inteiros ganham `bannerUrl: null` / `iconUrl: null` /
  `roleIds: []`).
- [ ] **Step 8: Commits** — `feat(shared): add role and image contracts` e
  `feat(server): add roles tables, user banner and member role ids`.

---

### Task 2: Uploads num helper só, e banner do perfil

**Files:**
- Move: `apps/server/src/modules/users/imageType{,.test}.ts` → `apps/server/src/lib/`
- Create: `apps/server/src/lib/uploads.ts`, `apps/server/src/http/readImage.ts`
- Modify: `apps/server/src/modules/users/users.{routes,service}.ts`,
  `apps/server/src/http/errors.ts`, `apps/server/test/users.test.ts`

**Interfaces:**
- Produces:
  - `createUploads(uploadsDir: string)` → `{ save(folder: 'avatars' | 'icons' | 'banners', ownerId: string, bytes: Uint8Array | undefined): Promise<string>; remove(path: string | null): Promise<void> }`.
    `save` valida pelos bytes (400 `VALIDATION` `'Use uma imagem PNG, JPEG ou WebP'`), grava
    `${folder}/${ownerId}-${8 hex}.${ext}` e devolve o caminho relativo. `remove(null)` não faz nada.
  - `readImage(maxBytes: number)`: o `express.raw` com `IMAGE_CONTENT_TYPES` e `limit: maxBytes`.
  - `PUT /users/me/banner` (corpo binário) e `DELETE /users/me/banner` → `AuthUser`, emitem
    `user:updated`.
- Padrão de troca (avatar, banner, ícone): `save` → update no banco (se falhar, `remove` do novo
  e relança) → `remove` do antigo → evento.

- [ ] **Step 1: Testes do banner em `users.test.ts`**
  - `uploads a banner, replaces it and deletes the old file`: PNG → 200, `bannerUrl` termina em
    `.png` sob `/uploads/banners/`; JPEG depois → arquivo antigo some; `user:updated` emitido.
  - `accepts a 4 MB banner and rejects bigger ones`: `Buffer.alloc(4 * MB)` com cabeçalho PNG → 200;
    `4 * MB + 1` → 413 com `error.message === 'Arquivo grande demais (máximo de 4 MB)'`.
  - `rejects non-image bytes sent as image/png`: 400 `VALIDATION`.
  - `removes the banner`: `DELETE` → 200, `bannerUrl: null`, arquivo apagado; repetir → 200.
  - O teste existente do avatar acima de 2 MB continua esperando `'(máximo de 2 MB)'`.
- [ ] **Step 2: Rodar e ver falhar** — `npm test -w apps/server -- users` → FAIL (404 na rota).
- [ ] **Step 3: Implementar** `uploads.ts`, `readImage.ts`, as rotas e o serviço; o avatar passa a
  usar o helper. No `errorHandler`, a mensagem de 413 usa o `limit` do erro do body-parser:
  `` `Arquivo grande demais (máximo de ${limit / MiB} MB)` ``.
- [ ] **Step 4: Rodar** — `npm test -w apps/server -- users` → PASS.
- [ ] **Step 5: Commits** — `refactor(server): share image upload handling` e
  `feat(server): add profile banner upload`.

---

### Task 3: Imagem do servidor na API

**Files:**
- Modify: `apps/server/src/modules/servers/servers.{routes,service}.ts`,
  `apps/server/test/servers.test.ts`

**Interfaces:**
- Consumes: `createUploads`, `readImage(SERVER_ICON_MAX_BYTES)`, `toServerSummary(server, env)`.
- Produces: `PUT /servers/:serverId/icon` e `DELETE /servers/:serverId/icon` → `ServerSummary`,
  só o dono, emitem `server:updated`. `remove()` do servidor apaga o arquivo do ícone depois do
  delete.

- [ ] **Step 1: Testes**
  - `owner sets, replaces and removes the server icon`: `iconUrl` sob `/uploads/icons/`, troca
    apaga o antigo, `DELETE` deixa `iconUrl: null`; cada passo emite `server:updated`;
    `GET /servers` devolve o `iconUrl`.
  - `member cannot change the icon` → 403; não membro → 404.
  - `rejects a 2 MB + 1 icon` → 413 `'Arquivo grande demais (máximo de 2 MB)'`.
  - `deleting the server deletes its icon file`.
- [ ] **Step 2: Rodar e ver falhar** — `npm test -w apps/server -- servers` → FAIL.
- [ ] **Step 3: Implementar** `setIcon(userId, serverId, bytes)` e `removeIcon(userId, serverId)`.
- [ ] **Step 4: Rodar** — `npm test -w apps/server -- servers` → PASS.
- [ ] **Step 5: Commit** — `feat(server): add server icon upload`.

---

### Task 4: Cargos na API (criar, editar, apagar, reordenar)

**Files:**
- Create: `apps/server/src/modules/roles/roles.{routes,service}.ts`, `apps/server/test/roles.test.ts`
- Modify: `apps/server/src/app.ts` (montar como os canais: `app.use(rolesRoutes(...))`, caminhos
  completos, depois do `requireAuth` de `/servers`)

**Interfaces:**
- Produces (rotas; respostas sempre na ordem dos Global Constraints):
  - `GET /servers/:serverId/roles` → `RoleView[]` (membro)
  - `POST /servers/:serverId/roles` `CreateRoleInput` → 201 `RoleView` (dono). Posição nova =
    maior + 1 (o cargo novo entra no topo). O 51º → 400 `VALIDATION`
    `'O servidor pode ter no máximo 50 cargos'`.
  - `PATCH /servers/:serverId/roles/:roleId` `UpdateRoleInput` → `RoleView` (dono)
  - `DELETE /servers/:serverId/roles/:roleId` → 204 (dono)
  - `PUT /servers/:serverId/roles/order` `ReorderRolesInput` (maior primeiro) → `RoleView[]`
    (dono). Numa `$transaction` interativa: lê os cargos do servidor; se `roleIds` não for
    exatamente esse conjunto → 409 `CONFLICT` `'Os cargos mudaram. Tente de novo.'`; senão grava
    `position = roleIds.length - 1 - index`.
  - Cargo que não existe ou é de outro servidor → 404 `NOT_FOUND` `'Cargo não encontrado'`.
  - Toda escrita emite `roles:updated` com a lista inteira, já ordenada.
- Produces (serviço): `createRolesService(prisma, realtime)` com `list`, `create`, `update`,
  `remove`, `reorder` (e, na Task 5, `assign`, `unassign`); `toRoleView(role: Role): RoleView`;
  `ROLE_ORDER` (`[{ position: 'desc' }, { createdAt: 'asc' }]`).

- [ ] **Step 1: Testes em `roles.test.ts`**
  - `owner creates roles; newest is on top`: cria "A" e "B" → `GET` devolve `[B, A]`, posições
    1 e 0; `roles:updated` emitido a cada criação com a lista inteira.
  - `member can list but not write` → GET 200; POST/PATCH/DELETE/PUT order → 403. Não membro → 404.
  - `updates name and color`: `{ color: '#ABCDEF' }` → `'#abcdef'`; `{ color: null }` limpa.
  - `caps roles at 50`: 50 via `prisma.role.createMany`, o próximo POST → 400 com a mensagem.
  - `reorders by full list`: `[A, B, C]` reordenado para `[C, A, B]` → resposta e `GET` nessa ordem.
  - `rejects partial, duplicated or foreign reorder lists`: faltando um → 409; repetido → 400;
    id de outro servidor → 409; depois de cada um, `GET` igual ao de antes.
  - `role ids from another server are 404`: PATCH/DELETE com id de cargo do servidor da Bia
    usando o servidor da Ana → 404 e o cargo da Bia intacto.
  - `deleting a role removes its assignments` (cria `RoleAssignment` direto no banco; depois do
    DELETE, `roleIds` do membro em `GET /members` fica `[]`).
  - `deleting the server deletes its roles`.
- [ ] **Step 2: Rodar e ver falhar** — `npm test -w apps/server -- roles` → FAIL.
- [ ] **Step 3: Implementar o serviço e as rotas.**
- [ ] **Step 4: Rodar** — `npm test -w apps/server -- roles` → PASS.
- [ ] **Step 5: Commit** — `feat(server): add role management api`.

---

### Task 5: Dar e tirar cargos na API

**Files:**
- Modify: `apps/server/src/modules/roles/roles.{routes,service}.ts`, `apps/server/test/roles.test.ts`

**Interfaces:**
- Produces:
  - `PUT /servers/:serverId/members/:userId/roles/:roleId` → `MemberRoles` (dono; idempotente,
    `createMany` com `skipDuplicates`)
  - `DELETE /servers/:serverId/members/:userId/roles/:roleId` → `MemberRoles` (dono; idempotente)
  - Membro alvo que não está no servidor → 404 `'Membro não encontrado'`; cargo de outro servidor
    → 404 `'Cargo não encontrado'`.
  - Emite `member:roles` com `{ serverId, userId, roleIds }`, `roleIds` em `ROLE_ORDER`.

- [ ] **Step 1: Testes**
  - `owner gives several roles; ids come highest first`: dá A (pos 0) e B (pos 1) à Bia →
    `roleIds: [B, A]`; `GET /members` igual; `member:roles` emitido.
  - `owner can give roles to themself`.
  - `giving twice or removing twice is harmless` → 200 nas duas, sem duplicar.
  - `member cannot give roles` → 403; alvo de fora → 404; cargo de outro servidor → 404.
  - `a member who leaves loses their roles`: apaga o `Member` da Bia direto no banco, cria de
    novo → `roleIds: []`.
- [ ] **Step 2: Rodar e ver falhar** — `npm test -w apps/server -- roles` → FAIL.
- [ ] **Step 3: Implementar** `assign(ownerId, serverId, userId, roleId)` e `unassign(...)`.
- [ ] **Step 4: Rodar** — `npm test -w apps/server -- roles` → PASS.
- [ ] **Step 5: Commit** — `feat(server): assign roles to members`.

---

### Task 6: Dados de cargos e imagens no app

**Files:**
- Create: `apps/desktop/src/renderer/src/features/roles/{queries,roleColor,roleColor.test,useNameColors}.ts`
- Modify: `apps/desktop/src/renderer/src/lib/queryClient.ts` (`qk.roles(serverId)`),
  `features/servers/{serverCache,serverCache.test,queries}.ts`,
  `features/realtime/useRealtimeSync.ts`

**Interfaces:**
- Produces:
  - `roleColor.ts`:
    - `nameColor(roleIds: readonly string[], roles: readonly RoleView[]): string | null` — o
      primeiro de `roles` (já em ordem) que está em `roleIds` e tem cor.
    - `legibleOnDark(hex: string): string` — se o contraste WCAG contra `#1e1a28` (night-800)
      for menor que 4,5, mistura com branco em passos de 5% até chegar lá; devolve `#rrggbb`.
    - `contrastRatio(a: string, b: string): number` — razão de contraste WCAG entre dois hex.
    - `nameColorMap(members: MemberView[], roles: RoleView[]): Map<string, string>` — userId →
      cor já passada por `legibleOnDark`; quem não tem cor fica fora.
  - `useNameColors(serverId: string): Map<string, string>` (memoizado sobre `useMembers` e `useRoles`).
  - `serverCache.ts`: `setMemberRoles(list, userId, roleIds)`, `pruneRoleIds(list, existing: ReadonlySet<string>)`.
  - `features/roles/queries.ts`: `useRoles(serverId)`, `applyRoles(client, serverId, roles)`
    (grava a lista e poda os `roleIds` dos membros), `applyMemberRoles(client, serverId, m: MemberRoles)`,
    e as mutações `useCreateRole`, `useUpdateRole`, `useDeleteRole`, `useReorderRoles`,
    `useAssignRole`, `useUnassignRole` (todas recebem `serverId` no input e aplicam a resposta no
    cache; `useDeleteRole` remove localmente e poda). `useReorderRoles` faz atualização otimista
    e volta ao estado anterior se falhar.
  - `features/servers/queries.ts`: `useUploadServerIcon`, `useRemoveServerIcon`
    (→ `applyServerSummary`), `useUploadBanner`, `useRemoveBanner` (→ `applyOwnProfile`), e um
    `putImage(path, file: Blob)` interno usado também pelo avatar.
  - `useRealtimeSync`: `roles:updated` → `applyRoles`; `member:roles` → `applyMemberRoles`.
    `forgetServer` também remove `qk.roles`.

- [ ] **Step 1: Testes puros**

```ts
const roles = [
  { id: 'top', serverId: 's', name: 'Top', color: null, position: 2 },
  { id: 'mid', serverId: 's', name: 'Mid', color: '#4fd1a5', position: 1 },
  { id: 'low', serverId: 's', name: 'Low', color: '#ff7b7b', position: 0 },
];
it('uses the highest role that has a color', () => {
  expect(nameColor(['low', 'top', 'mid'], roles)).toBe('#4fd1a5');
  expect(nameColor(['top'], roles)).toBeNull();
  expect(nameColor(['gone'], roles)).toBeNull();
});
it('lightens colors that are too dark to read', () => {
  expect(legibleOnDark('#4fd1a5')).toBe('#4fd1a5');
  const fixed = legibleOnDark('#000000');
  expect(contrastRatio(fixed, '#1e1a28')).toBeGreaterThanOrEqual(4.5);
});
// serverCache.test.ts
it('prunes deleted role ids and sets a member roles', () => { /* pruneRoleIds deixa só os ids do set; setMemberRoles troca só o alvo */ });
```

- [ ] **Step 2: Rodar e ver falhar** — `npm test -w apps/desktop` → FAIL.
- [ ] **Step 3: Implementar** os arquivos acima.
- [ ] **Step 4: Verificar** — `npm test -w apps/desktop && npm run typecheck` → PASS.
- [ ] **Step 5: Commits** — `feat(desktop): add role cache and name colors` e
  `feat(desktop): add server icon and banner mutations`.

---

### Task 7: Imagens na interface (barra, criar servidor, perfil)

**Files:**
- Create: `apps/desktop/src/renderer/src/components/ImagePicker.tsx`,
  `features/servers/ServerIcon.tsx`
- Modify: `features/servers/{ServerRail,CreateServerDialog}.tsx`, `features/profile/ProfileDialog.tsx`

**Interfaces:**
- Consumes: `imageFileError`, os limites de `images.ts`, as mutações da Task 6.
- Produces:
  - `ImagePicker({ label, hint, maxBytes, onPick(file: File): void, error?: string })`: o
    `<label>` com `<input type="file" class="sr-only">` que hoje está no `ProfileDialog`, já com a
    checagem `imageFileError` e o texto de ajuda em `aria-live`. O `ProfileDialog` passa a usá-lo.
  - `ServerIcon({ server, size })`: `<img object-cover>` se `iconUrl`, senão as iniciais (mover
    `initials` do `ServerRail`); se a imagem falhar ao carregar, volta para as iniciais.

- [ ] **Step 1: `ServerIcon` na barra** no lugar das iniciais (o `NavLink` mantém `aria-label`).
- [ ] **Step 2: Criar servidor com imagem opcional.** Prévia redonda + `ImagePicker` ("Imagem do
  servidor (opcional)", `'PNG, JPEG ou WebP, até 2 MB.'`). Ao enviar: cria, depois sobe a imagem.
  Se o upload falhar, navega para o servidor e mantém o diálogo aberto com
  `role="alert"`: `'O servidor foi criado, mas a imagem não foi enviada. Tente de novo nas
  configurações do servidor.'` e um botão "Fechar".
- [ ] **Step 3: Banner no perfil.** Faixa de 120 px no topo do formulário com a prévia
  (`object-cover`; sem banner, `bg-night-600`), botões "Escolher banner" e "Remover banner"
  (este só se já houver banner), ajuda `'PNG, JPEG ou WebP, até 4 MB.'`. Salvar envia nome,
  avatar e banner que mudaram.
- [ ] **Step 4: Verificar** — `npm run lint && npm run typecheck && npm test` → PASS; abrir o app
  (`npm run dev`), criar servidor com imagem, trocar banner, e ver na segunda janela
  (`apps/desktop/scripts/dev-second.mjs`) que a imagem do servidor aparece sem recarregar.
- [ ] **Step 5: Commits** — `feat(desktop): show server icons in the rail`,
  `feat(desktop): pick a server image on create`, `feat(desktop): edit the profile banner`.

---

### Task 8: Configurações do servidor com abas (Visão geral, Cargos)

**Files:**
- Create: `features/servers/ServerOverviewTab.tsx`, `features/roles/{RolesTab,RoleEditor,ColorPicker}.tsx`,
  `features/roles/{palette,reorder,reorder.test}.ts`
- Modify: `features/servers/ServerSettingsDialog.tsx`, `components/Dialog.tsx`

**Interfaces:**
- Consumes: `useRoles`, `useMembers`, as mutações de cargo e de ícone (Task 6), `ImagePicker`,
  `ServerIcon`, `ConfirmDialog`.
- Produces:
  - `Dialog` ganha `size?: 'md' | 'lg'` (`lg` = `min(48rem, 100vw - 2rem)`).
  - `moveRole(ids: readonly string[], from: number, to: number): string[]` (puro, testado).
  - `ROLE_PALETTE: readonly { hex: string; name: string }[]` — 10 cores com nome em pt-BR para o
    `aria-label` (ex.: `{ hex: '#f2c14e', name: 'Amarelo' }`), todas com contraste ≥ 4,5 sobre
    night-800.

- [ ] **Step 1: Teste de `moveRole`** — `moveRole(['a','b','c'], 0, 2)` → `['b','c','a']`;
  `(…, 2, 0)` → `['c','a','b']`; mesmo índice devolve cópia igual.
- [ ] **Step 2: Rodar e ver falhar; implementar; rodar** — `npm test -w apps/desktop -- reorder`.
- [ ] **Step 3: Abas.** `ServerSettingsDialog` (`size="lg"`) com `role="tablist"` e duas abas,
  setas esquerda/direita trocam a aba. "Visão geral" = o conteúdo atual (nome, apagar) + bloco
  "Imagem do servidor" com `ServerIcon` grande, `ImagePicker` (envia na hora) e "Remover imagem".
- [ ] **Step 4: Aba Cargos.**
  - Coluna esquerda: botão "Criar cargo" (cria `'novo cargo'`, sem cor, e seleciona), e a lista
    na ordem da API: bolinha da cor, nome, nº de pessoas, alça de arrastar (`draggable`, solta →
    `moveRole` → `useReorderRoles`) e botões "Subir" / "Descer" com `aria-label`
    `` `Subir ${name}` ``. Com 50 cargos, "Criar cargo" fica desabilitado com o aviso do limite.
  - Coluna direita (`RoleEditor` do cargo selecionado): campo "Nome do cargo" (máx. 32),
    `ColorPicker` (botão "Sem cor", a paleta como `role="radiogroup"`, e campo "Hex" que aceita
    `#RRGGBB`), "Salvar alterações"; seção "Membros" com um checkbox por membro (marca → dar,
    desmarca → tirar, na hora); "Apagar cargo" → `ConfirmDialog` título `` `Apagar ${name}?` ``,
    corpo `` `${n} pessoa(s) têm este cargo. Ele some para todo mundo.` `` (n = 0 →
    `'Ninguém tem este cargo ainda.'`).
  - Lista vazia: `'Nenhum cargo ainda. Cargos dão cor ao nome e aparecem no perfil, mas não mudam
    o que cada um pode fazer.'`
  - Erros da API aparecem em `role="alert"` junto do que falhou.
- [ ] **Step 5: Verificar** — `npm run lint && npm run typecheck && npm test` → PASS; no app, com
  a segunda janela aberta como membro: criar, recolorir, reordenar (arrastando e com teclado),
  dar e apagar cargos, e ver tudo mudar na outra janela sem recarregar.
- [ ] **Step 6: Commits** — `feat(desktop): split server settings into tabs`,
  `feat(desktop): manage roles in server settings`, `feat(desktop): assign roles from settings`.

---

### Task 9: Nomes coloridos e mini perfil

**Files:**
- Create: `features/profile/MiniProfile.tsx`, `docs/testes/cargos.md`
- Modify: `features/servers/MemberList.tsx`, `features/messages/{MessageItem,MessageList,ChannelPage}.tsx`,
  `features/voice/VoiceParticipants.tsx`, `docs/superpowers/specs/2026-12-06-discordia-design.md`

**Interfaces:**
- Consumes: `useNameColors`, `useRoles`, `useMembers`, `useAssignRole`, `useUnassignRole`,
  `useSession`, `Avatar`.
- Produces: `ProfileTrigger({ serverId, userId, children, className? })` — um `<button
  type="button" aria-haspopup="dialog" aria-expanded>` em volta do nome/foto que abre o
  `MiniProfile`.

- [ ] **Step 1: Cor do nome** nos três lugares via `style={{ color }}` quando o mapa tem cor:
  `MemberList` (offline continua mais apagado: `opacity-70`), autor em `MessageItem` (recebe
  `nameColor?: string`), `ParticipantRow` em `VoiceParticipants`. Autor que saiu do servidor fica
  na cor padrão.
- [ ] **Step 2: `MiniProfile`.**
  - Só monta o conteúdo enquanto aberto. Elemento `popover="auto"` (Esc e clique fora fecham
    sozinhos), `role="dialog"`, `aria-label` `` `Perfil de ${displayName}` ``, aberto com
    `showPopover({ source: trigger })`, posicionado com anchor positioning ao lado do gatilho
    (`position-area: right span-bottom`, `position-try-fallbacks: flip-inline, flip-block`).
  - Ao abrir, foco no próprio popover (`tabIndex={-1}`); ao fechar (evento `toggle` com
    `newState === 'closed'`), foco volta ao gatilho se estava dentro do popover.
  - Conteúdo, 300 px de largura: banner 100 px (`object-cover`, ou `bg-night-600`), `Avatar` 72 px
    sobreposto com o ponto de presença, nome na cor do cargo, `'Online'`/`'Offline'`, seção
    "Cargos" com chips (bolinha da cor + nome; sem cargos: `'Sem cargos'`).
  - Só o dono vê: um "×" em cada chip (`aria-label` `` `Tirar ${role}` ``) e um botão
    "Adicionar cargo" que abre, dentro do próprio popover, a lista dos cargos que a pessoa não tem.
  - Pessoa que saiu do servidor: o gatilho não abre nada (autor removido não vira botão).
- [ ] **Step 3: Gatilhos** em volta de foto e nome na `MemberList`, no autor da mensagem (só na
  primeira do grupo) e em cada `ParticipantRow`.
- [ ] **Step 4: Docs.** No spec principal, o não-objetivo vira "cargos **com permissões**".
  `docs/testes/cargos.md`: roteiro manual com duas janelas (criar servidor com imagem, banner,
  criar/reordenar/apagar cargos, cor do nome nos três lugares, mini perfil por mouse e teclado,
  membro sem os controles de dono, cargo apagado tirando a cor na hora).
- [ ] **Step 5: Verificar** — `npm run lint && npm run typecheck && npm test` → PASS; rodar o
  roteiro de `docs/testes/cargos.md` no app.
- [ ] **Step 6: Commits** — `feat(desktop): color member names by role`,
  `feat(desktop): add the mini profile`, `docs: manual test for roles and profile`.
