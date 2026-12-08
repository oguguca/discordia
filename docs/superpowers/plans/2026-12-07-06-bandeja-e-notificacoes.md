# Plano 6: Bandeja e notificações (etapa 10)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O Discordia passa a morar na bandeja do Windows. Fechar a janela só a esconde, e o
menu do ícone tem Abrir, Mutar/Desmutar e Sair. Mensagens novas viram notificações nativas
quando a janela não está em foco ou o canal não está aberto. Clicar abre o canal, e dá para
desligar nas configurações.

**Architecture:** Tudo que é do Windows fica no main: o `Tray`, o `close` da janela e os
toasts (`Notification` do Electron). O renderer só informa ao main:
- o estado da chamada (`tray.setVoiceState`), lido do `voiceSession` que já existe;
- as notificações a mostrar (`notifications.show`), decididas a partir do
  `message:created` do socket.

O "Mutar" da bandeja reaproveita o caminho do atalho global: o main manda `voice:toggle-mute`
para a janela. O clique num toast mostra a janela e manda `notifications:open-channel`, e o
renderer navega até o canal. A API só passa a mandar o `serverId` junto do `message:created`.

**Tech Stack:** o dos Planos 1 a 3, sem dependências novas. São usados `Tray`, `Menu`,
`nativeImage` e `Notification` do Electron 45.

**Spec:** `docs/superpowers/specs/2026-12-06-discordia-design.md`, seções 2 (objetivo 7),
6.5, 6.10, 6.12, 7, 8 (etapa 10) e 9.

Este plano não depende da câmera (Plano 4) nem do compartilhamento de tela (Plano 5). Na
bandeja, a chamada aparece só pelo `voiceSession` que já existe.

## Global Constraints

- Commits **sem** trailer `Co-Authored-By` e sem qualquer menção ao Claude. Commits pequenos,
  um por mudança.
- Interface em português do Brasil; código e identificadores em inglês.
- Bandeja: fechar a janela esconde para a bandeja. Menu: `Abrir`, `Mutar`/`Desmutar`, `Sair`.
  Clique no ícone abre a janela.
- Notificações nativas para mensagens novas quando a janela não está em foco **ou** o canal
  não está aberto. Clicar abre o canal. Dá para desligar nas configurações.
- `setAppUserModelId` configurado para os toasts do Windows.
- Renderer com `contextIsolation`, `sandbox` e sem Node. O preload expõe só funções tipadas
  em `window.discordia`. Todo handler de IPC novo valida o remetente (`assertTrusted`) e a
  entrada, porque o renderer não é confiável.
- Tokens nunca em `localStorage`. A preferência de notificações fica no `config.json` do main.
- Sem migração nova e sem rota nova na API.
- Fora do escopo (a spec não pede): contador de não lidas, menções, selo no ícone, iniciar
  com o Windows e notificação de voz ou presença.

## Decisões deste plano

Respostas do usuário (2026-12-07):
- **Decisão 1 confirmada** ("igual ao Discord"), e estendida: o compartilhamento de tela em
  andamento também continua.
- **Decisão 2 mudou:** o aviso de "continua na bandeja" **existe**, só na primeira vez.
- **Decisão 11 confirmada:** o ícone provisório vale até o Plano 7.

As demais decisões continuam sendo minhas, para revisão.

1. **Fechar esconde, e a chamada continua** *(confirmada pelo usuário)*. O X esconde a janela
   sem sair da voz, **e sem parar um compartilhamento de tela em andamento** (Plano 5), como no
   Discord. Chamada e tela rodam até a pessoa reabrir o app e encerrar. Nada no `close` da
   janela mexe no `voiceSession` nem no `screenShare`. O app só fecha de verdade em três casos:
   - "Sair" na bandeja;
   - `before-quit`;
   - desligar, reiniciar ou trocar de usuário no Windows (`session-end` da janela).

   O Plano 7 precisa chamar `allowQuit()` antes do `quitAndInstall`, porque nesse caminho o
   `close` das janelas vem antes do `before-quit`.
2. **Aviso "O Discordia continua rodando na bandeja" só na primeira vez** que a janela é fechada
   no X *(resposta do usuário)*.
   - É um balão do ícone da bandeja (`tray.displayBalloon`, título `Discordia`, conteúdo `O
     Discordia continua rodando na bandeja`), mostrado quando o `close` esconde a janela.
   - O flag `trayNoticeShown` fica no `config.json` do main (`false` por padrão) e vira `true` no
     momento em que o aviso é mostrado. A gravação preserva os outros campos (`saveConfig` com o
     `config` inteiro, mudando só esse).
   - Não aparece em "Sair", em `before-quit` nem em `session-end`, e não repete nas vezes
     seguintes, nem depois de reiniciar o app.
3. **"Mutar"/"Desmutar" só fica habilitado durante a chamada** (com o `Room` conectado). Fora
   dela, o item aparece desabilitado com o rótulo "Mutar". Ensurdecido conta como mutado:
   o rótulo é "Desmutar", e o clique desensurdece, como o atalho já faz.
4. **O renderer informa o estado da chamada ao main**, e o main nunca o deduz. Quando a
   página recarrega (`did-navigate`), o main volta a "fora da chamada", como já faz com o
   atalho.
5. **Só `message:created` notifica**, e só mensagens de outra pessoa. Não notificam: edição,
   exclusão, entrada em voz, presença, membro novo nem as próprias mensagens vindas de outro
   PC.
6. **Um toast por canal.** Mensagem nova num canal substitui o toast anterior dele. O `id`
   (Tag do Windows) é o id do canal. Assim, 30 mensagens seguidas não viram 30 toasts.
7. **Texto do toast.**
   - Título: `<autor> (#<canal>, <servidor>)`.
   - Corpo: o conteúdo com os espaços e quebras de linha juntados num espaço só, até 200
     caracteres. Texto cortado termina em `…`.
   - Nome que não se resolve: o autor vira `Usuário`. Sem canal ou sem servidor, o título fica
     só com o autor.
   - O som é o padrão do Windows.
8. **Os toasts saem pelo main, e não pela `Notification` HTML.** Só o main consegue mostrar
   uma janela escondida no clique e validar o texto. Por isso a permissão `notifications` sai
   da lista do `setPermissionRequestHandler`.
9. **A preferência fica no `config.json`** (`notificationsEnabled`, ligada por padrão). O main
   é o único lugar que confere essa preferência. O botão fica na página `/settings`, numa
   seção "Notificações".
10. **AppUserModelId.**
    - Empacotado: `com.discordia.app`. O `appId` do electron-builder no Plano 7 precisa ser
      o mesmo.
    - Em desenvolvimento: `process.execPath`. Sem um atalho no Menu Iniciar com o id, o
      Windows descarta os toasts. É o que o `@electron-toolkit/utils` faz.
11. **Ícone da bandeja desenhado no código** *(provisório confirmado pelo usuário)*: um círculo `#f2c14e` (marigold-400) em 16, 20,
    24 e 32 px, para as escalas 100 %, 125 %, 150 % e 200 %. É provisório: o ícone próprio
    chega com o instalador, no Plano 7.
12. **`backgroundThrottling: false` na janela.** Ela passa horas escondida. Sem isso, o
    Chromium segura os timers da página (reconexão do socket, "digitando") em até 1 por
    minuto.
13. **Toasts da conta anterior somem.** Logout, login, cadastro e troca da URL da API fecham
    os toasts abertos e limpam a Central de Ações. Isso protege o texto das mensagens num PC
    compartilhado.
14. **A API manda o `serverId` no `message:created`.** Com ele, o app acha o nome do canal e
    do servidor sem varrer o cache. Os dados vêm do cache do TanStack Query ou, se faltarem,
    de `GET /servers/:id` e `GET /servers/:id/members`.

## Review Focus

1. **Fechar com chamada e tela compartilhada.**
   - Esperado: o X esconde a janela e a chamada e o compartilhamento continuam, sem aviso de
     queda para os outros. Só "Sair" encerra os dois.
   - Teste na Task 2: `hides the window instead of closing` (não toca a sessão). Manual: passos 13
     e 14 do roteiro da Task 4.
2. **Aviso da primeira vez.**
   - Esperado: o balão aparece só no primeiro fechamento e o flag sobrevive ao reinício, sem apagar
     os outros campos do `config.json`.
   - Testes na Task 2: `shows the notice only on the first hide` e `saving the notice flag keeps
     the other config fields`.
3. **Sair de verdade.** "Sair" na bandeja, o desligamento do Windows e um `app.quit()` vindo
   de outro lugar precisam encerrar o app, sem deixá-lo escondido nem segurar o desligamento.
   - Teste na Task 2: `closeToTray` → `lets the window close after allowQuit`.
4. **Enxurrada de mensagens** com a janela escondida.
   - Esperado: um toast por canal, com a última mensagem.
   - Teste na Task 3: `replaces the previous toast of the same channel`.
5. **Entrada maliciosa no IPC.** Um renderer comprometido ou uma mensagem enorme podem mandar
   ids com `/` ou `..`, texto de 2000 caracteres ou tipos errados.
   - Esperado: o main recusa ids inválidos e corta o texto.
   - Teste na Task 3: `rejects bad ids and missing fields` e `truncates long title and body`.
   - Teste na Task 4: `channelPath` escapa os ids.
6. **Quando notificar.** Casos:
   - mensagem própria: nunca;
   - janela em foco no próprio canal: não;
   - janela em foco noutro canal: sim;
   - janela escondida na bandeja, mesmo com o canal aberto: sim.
   - Teste na Task 4: `shouldNotify`.
7. **Troca de conta.** Toasts da conta anterior ficam na tela ou na Central de Ações, e um
   clique neles pode levar a um servidor alheio.
   - Esperado: o logout e o login fecham tudo. Fora da chamada, "Mutar" fica desabilitado.
   - Teste na Task 3: `closeAll closes every toast and clears the Action Center`.
   - Teste na Task 2: `trayVoiceState`.

## Antes de executar (controller)

Nada de `.env` novo.

Ordem de execução, em dois trilhos paralelos:
- API: Task 1.
- App: Tasks 2, 3 e 4, nesta ordem. As três mexem em `common/ipc.ts`, `preload/index.ts`,
  `main/ipc.ts` e `main/index.ts`. A Task 4 também precisa da Task 1 pronta.

Em desenvolvimento, fechar a janela agora só a esconde. Para encerrar o `npm run dev`, use
"Sair" na bandeja ou `Ctrl+C` no terminal.

---

### Task 1: `serverId` no `message:created` (trilho API)

**Files:**
- Modify: `packages/shared/src/realtime.ts`,
  `apps/server/src/modules/messages/messages.service.ts`, `apps/server/test/messages.test.ts`

**Interfaces:**
- Produces:

```ts
// realtime.ts, em ServerToClientEvents
'message:created': (p: { serverId: string; message: MessageView }) => void;
```

- O `useRealtimeSync` desestrutura `{ message }` e continua compilando sem mudança.

- [ ] **Step 1: Teste que falha.** Em `messages.test.ts`, no `sends a message and emits
  message:created`, o payload esperado passa a ser
  `{ serverId: server.id, message: res.body }`.
- [ ] **Step 2:** Run `npx vitest run apps/server/test/messages.test.ts` → FAIL.
- [ ] **Step 3:** Mudar o contrato e o `emitToServer` do `create` (`serverId:
  channel.serverId`).
- [ ] **Step 4:** Run `npx vitest run apps/server && npm run typecheck` → PASS.
- [ ] **Step 5:** Commit `feat: include serverId in message:created`.

---

### Task 2: Bandeja (trilho app)

**Files:**
- Create:
  - `apps/desktop/src/main/trayIcon.ts`, `trayIcon.test.ts`;
  - `apps/desktop/src/main/trayMenu.ts`, `trayMenu.test.ts`;
  - `apps/desktop/src/main/closeToTray.ts`, `closeToTray.test.ts`;
  - `apps/desktop/src/main/tray.ts`;
  - `apps/desktop/src/renderer/src/features/voice/trayVoiceState.ts`, `trayVoiceState.test.ts`.
- Modify:
  - `apps/desktop/src/common/ipc.ts`, `apps/desktop/src/preload/index.ts`;
  - `apps/desktop/src/main/index.ts`, `main/ipc.ts`, `main/window.ts`;
  - `apps/desktop/src/main/config.ts`, `config.test.ts` (flag `trayNoticeShown`);
  - `apps/desktop/src/renderer/src/main.tsx`;
  - `docs/testes/voz.md`.

**Interfaces:**
- Consumes: `IpcChannel.voiceToggleMute` e `voiceSession` (Plano 3).
- Produces:

```ts
// common/ipc.ts
export interface TrayVoiceState { inCall: boolean; muted: boolean }
// AppConfig ganha: trayNoticeShown: boolean  (false por padrão; decisão 2)
// DiscordiaApi ganha:
tray: { setVoiceState(state: TrayVoiceState): Promise<void> };
// IpcChannel ganha: traySetVoiceState 'tray:set-voice-state'

// main/trayIcon.ts
/** [scaleFactor, lado em px] de cada representação do ícone. */
export const TRAY_ICON_SIZES: ReadonlyArray<readonly [number, number]>; // [[1,16],[1.25,20],[1.5,24],[2,32]]
/** Bitmap BGRA (size*size*4 bytes): círculo #f2c14e com borda suavizada, fundo transparente. */
export function drawTrayIcon(size: number): Buffer;

// main/trayMenu.ts
export interface TrayActions { open(): void; toggleMute(): void; quit(): void }
export function trayMenuTemplate(
  state: TrayVoiceState,
  actions: TrayActions,
): MenuItemConstructorOptions[]; // import type de 'electron'
/** null se a entrada não tiver exatamente dois booleanos. */
export function parseTrayVoiceState(input: unknown): TrayVoiceState | null;

// main/closeToTray.ts
export function createCloseToTray(deps: {
  /** `config.trayNoticeShown`. */
  noticeShown(): boolean;
  /** Mostra o balão e grava `trayNoticeShown: true`. */
  showNotice(): void;
}): {
  /** Listener do `close` da janela: esconde em vez de fechar, até `allowQuit()`.
   *  Na primeira vez que esconde, chama `showNotice()`. */
  onClose(event: { preventDefault(): void }, win: { hide(): void }): void;
  allowQuit(): void;
};

// main/tray.ts (cola do Electron, sem teste unitário)
export function createAppTray(actions: TrayActions): {
  setVoiceState(state: TrayVoiceState): void;
  /** `tray.displayBalloon({ title: 'Discordia', content: 'O Discordia continua rodando na bandeja' })`. */
  showNotice(): void;
  destroy(): void;
};

// main/window.ts
/** Restaura se minimizada, mostra e foca. */
export function showWindow(win: BrowserWindow): void;

// renderer: features/voice/trayVoiceState.ts
/** inCall = room !== null; muted = controls.micMuted (ensurdecido já implica mutado). */
export function trayVoiceState(s: VoiceSessionState): TrayVoiceState;
```

- `trayMenuTemplate` monta três itens: `Abrir`, `Mutar` ou `Desmutar`, `Sair`, com um
  separador antes de "Sair".
  - O item de mutar tem `enabled: state.inCall`.
  - O rótulo é `Desmutar` só com `inCall && muted`.
- `createAppTray`:
  - O `Tray` usa a imagem com as 4 representações. Para cada uma:
    `nativeImage.createEmpty().addRepresentation({ scaleFactor, width, height, buffer })`.
  - Tooltip `Discordia`.
  - O evento `click` chama `actions.open`.
  - `setVoiceState` remonta o menu com `Menu.buildFromTemplate`.
- `index.ts`:
  - Cria a bandeja depois do `ready`, com estas ações:
    - `open` → `showWindow(mainWindow)`;
    - `toggleMute` → `mainWindow.webContents.send(IpcChannel.voiceToggleMute)`;
    - `quit` → `allowQuit()` e depois `app.quit()`.
  - O `createCloseToTray` recebe `noticeShown: () => config.trayNoticeShown` e `showNotice`, que
    chama `tray.showNotice()` e grava `config = { ...config, trayNoticeShown: true }` com
    `saveConfig` (os outros campos ficam como estão).
  - Janela:
    - `close` → `closeToTray.onClose`;
    - `session-end` → `allowQuit`;
    - `app.on('before-quit', allowQuit)`.
  - `will-quit` também chama `tray.destroy()`, para o ícone não ficar "fantasma".
  - `second-instance` passa a usar `showWindow`.
  - O `did-navigate` que já existe também chama `tray.setVoiceState({ inCall: false,
    muted: false })`.
- `window.ts`: `backgroundThrottling: false` no `webPreferences` (decisão 12). Isso também mantém a
  captura e o encoder do compartilhamento de tela rodando com a janela escondida (Plano 5,
  decisão 17).
- `config.ts`: `loadConfig` lê `trayNoticeShown`; se não for booleano, usa `false`.
- `ipc.ts`: handler `traySetVoiceState`.
  - Chama `assertTrusted`.
  - Usa `parseTrayVoiceState`. Se vier `null`: `throw new Error('Estado inválido')`.
  - Chama `deps.tray.setVoiceState`. O `IpcDeps` ganha `tray`.
- Preload: `tray.setVoiceState: (state) => ipcRenderer.invoke(IpcChannel.traySetVoiceState,
  state)`.
- `main.tsx`: assina o `voiceSession`. A cada mudança, calcula `trayVoiceState` e só chama
  `window.discordia.tray.setVoiceState` quando `inCall` ou `muted` mudou. Também manda o
  estado inicial uma vez, ao carregar.
- `docs/testes/voz.md`, item 11: "Bia fecha a janela (X) durante a chamada" vira "Bia
  escolhe Sair na bandeja durante a chamada". O resultado esperado não muda.

- [ ] **Step 1: Testes que falham:**
  - `trayIcon.test.ts`:
    - `draws a size*size BGRA bitmap`: `drawTrayIcon(16).length` = `16*16*4`;
    - `fills the center and leaves the corners transparent`: o pixel central de
      `drawTrayIcon(32)` é `[0x4e, 0xc1, 0xf2, 0xff]` e o alfa do pixel `(0,0)` é `0`.
  - `trayMenu.test.ts`:
    - `outside a call the mute item is disabled and says Mutar`: rótulos `['Abrir', 'Mutar',
      'Sair']` (ignorando o separador), e `enabled` do segundo = `false`;
    - `in a muted call the item says Desmutar and is enabled`;
    - `items call their actions`: o `click` de cada item chama a ação certa;
    - `parseTrayVoiceState rejects anything but two booleans`: `null`, `{}`,
      `{ inCall: 'sim', muted: false }` → `null`.
  - `closeToTray.test.ts`:
    - `hides the window instead of closing`: `preventDefault` e `hide` chamados uma vez;
    - `lets the window close after allowQuit`: depois de `allowQuit()`, nenhum dos dois é
      chamado, e `showNotice` também não;
    - `shows the notice only on the first hide`: com `noticeShown()` = `false`, o primeiro
      `onClose` chama `showNotice` uma vez; com `noticeShown()` = `true`, nunca;
    - `does not touch the call`: o módulo não importa `voiceSession` nem `screenShare` (o
      `hide` é a única ação além do aviso).
  - `config.test.ts`:
    - `defaults trayNoticeShown to false and keeps a saved true`: `'sim'` → `false`, `true` →
      `true`;
    - `saving the notice flag keeps the other config fields`: `saveConfig` com `{ ...config,
      trayNoticeShown: true }` e `loadConfig` devolve o mesmo `apiUrl`, `livekitUrl` e
      `muteShortcut`;
    - o `fresh` e o `round-trips a saved config` passam a incluir o campo.
  - `trayVoiceState.test.ts`:
    - `idle is out of the call`: `{ inCall: false, muted: false }`;
    - `connecting without a room is still out of the call`;
    - `connected reports the mute state`: com `room: {} as Room` e `micMuted: true` →
      `{ inCall: true, muted: true }`.
- [ ] **Step 2:** Run `npx vitest run apps/desktop` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run `npx vitest run apps/desktop && npm run typecheck && npm run lint` → PASS.
- [ ] **Step 5: Verificação rápida.** Com `npm run dev`:
  - fechar a janela deixa o ícone na bandeja e, só na primeira vez, mostra o balão "O Discordia
    continua rodando na bandeja" (apagar `trayNoticeShown` do `config.json` para repetir);
  - um clique no ícone reabre a janela;
  - numa chamada, "Mutar" no menu muta, e o menu passa a mostrar "Desmutar";
  - "Sair" encerra o processo (some do Gerenciador de Tarefas).
- [ ] **Step 6:** Commit `feat(desktop): add tray icon and close to tray`.

---

### Task 3: Notificações no main (trilho app)

**Files:**
- Create:
  - `apps/desktop/src/main/notifier.ts`, `notifier.test.ts`;
  - `apps/desktop/src/common/truncateText.ts`, `truncateText.test.ts` (main e renderer usam).
- Modify:
  - `apps/desktop/src/common/ipc.ts`, `apps/desktop/src/preload/index.ts`;
  - `apps/desktop/src/main/config.ts`, `config.test.ts`;
  - `apps/desktop/src/main/ipc.ts`, `apps/desktop/src/main/index.ts`.

**Interfaces:**
- Consumes: Task 2 (`showWindow`, `IpcDeps` com `tray`).
- Produces:

```ts
// common/ipc.ts
export interface AppConfig { /* ...campos atuais */ notificationsEnabled: boolean }
export interface ChannelTarget { serverId: string; channelId: string }
export interface MessageNotification extends ChannelTarget { title: string; body: string }
export const NOTIFICATION_TEXT_MAX = 200;
// DiscordiaApi ganha:
config.setNotificationsEnabled(enabled: boolean): Promise<void>;
notifications: {
  show(notification: MessageNotification): Promise<void>;
  /** Devolve a função que cancela a inscrição. */
  onOpenChannel(listener: (target: ChannelTarget) => void): () => void;
};
// IpcChannel ganha:
//   configSetNotificationsEnabled 'config:set-notifications-enabled',
//   notificationsShow 'notifications:show',
//   notificationsOpenChannel 'notifications:open-channel' (main → renderer)

// common/truncateText.ts
/** Até `max` caracteres; texto cortado termina em '…', que conta no limite. */
export function truncateText(text: string, max: number): string;

// main/notifier.ts
/** Corta título e corpo com truncateText(…, NOTIFICATION_TEXT_MAX). */
/** null se faltar campo, o título estiver vazio ou um id não casar com /^[A-Za-z0-9_-]{1,64}$/. */
export function parseNotificationRequest(input: unknown): MessageNotification | null;
export interface Toast { show(): void; close(): void; on(event: 'click', listener: () => void): unknown }
export function createNotifier(deps: {
  isEnabled(): boolean;
  isSupported(): boolean;
  create(options: { id: string; title: string; body: string }): Toast;
  /** Limpa a Central de Ações (`Notification.removeAll`). */
  removeAll(): void;
  onClick(target: ChannelTarget): void;
}): {
  show(notification: MessageNotification): void;
  closeAll(): void;
};
```

- `loadConfig`: `notificationsEnabled` que não é booleano → `true`.
- `createNotifier`:
  - Guarda um `Map<channelId, Toast>`. Ele também segura a referência, para o coletor de lixo
    não levar o `click`.
  - Desligado ou sem suporte: não faz nada.
  - `show`: se o canal já tem um toast, chama `close()` nele. Depois cria o novo com `id` =
    `channelId`, assina o `click` e chama `show()`.
  - `click`: tira o toast do `Map` e chama `onClick({ serverId, channelId })`.
  - O toast **não** sai do `Map` no `close`: o clique pela Central de Ações ainda precisa
    funcionar. O `Map` tem no máximo um toast por canal.
  - `closeAll`: fecha todos, esvazia o `Map` e chama `removeAll()`.
- `index.ts`:
  - `app.setAppUserModelId(app.isPackaged ? 'com.discordia.app' : process.execPath)`
    (decisão 10).
  - Cria o notifier com:
    - `create: (o) => new Notification(o)`;
    - `isSupported: () => Notification.isSupported()`;
    - `removeAll: () => Notification.removeAll()`;
    - `isEnabled: () => config.notificationsEnabled`;
    - `onClick`: com a janela existindo, chama `showWindow(win)` e depois
      `win.webContents.send(IpcChannel.notificationsOpenChannel, target)`.
  - Tira `'notifications'` do conjunto `allowed` de permissões (decisão 8).
- `ipc.ts`, handlers novos. Todos chamam `assertTrusted`, e o `IpcDeps` ganha `notifier`.
  - `notificationsShow`: valida com `parseNotificationRequest`. Se vier `null`:
    `throw new Error('Notificação inválida')`. Senão, chama `deps.notifier.show`.
  - `configSetNotificationsEnabled`: se não for booleano, `throw new Error('Valor
    inválido')`. Senão, grava com `saveConfig` e chama `setConfig`.
- `ipc.ts`, handlers que já existem: `authLogin`, `authRegister`, `authLogout` e
  `configSetApiUrl` chamam `deps.notifier.closeAll()` antes do trabalho deles (decisão 13).
- Preload:
  - `notifications.onOpenChannel` segue o padrão do `onToggleMute`.
  - Ele repassa só `{ serverId, channelId }` e nunca o evento do IPC.

- [ ] **Step 1: Testes que falham:**
  - `config.test.ts`:
    - o objeto `fresh` ganha `notificationsEnabled: true`;
    - `defaults notificationsEnabled to true and keeps a saved false`: `'não'` → `true`,
      `false` → `false`;
    - o `round-trips a saved config` passa a incluir o campo.
  - `truncateText.test.ts`: `keeps text up to the limit` (200 caracteres ficam iguais) e
    `cuts longer text ending in …` (201 → 200, terminando em `'…'`).
  - `notifier.test.ts`, com uma fábrica falsa que registra os toasts criados:
    - `parseNotificationRequest accepts a valid request`;
    - `rejects bad ids and missing fields`: `channelId` `'../x'`, `''` e `'a'.repeat(65)`;
      `serverId` numérico; sem `title`; `title` `'   '` → `null`;
    - `truncates long title and body`: `body` de 2000 caracteres → 200 caracteres terminando
      em `'…'`; texto de 200 fica igual;
    - `does nothing when disabled or unsupported`: nenhum toast criado;
    - `shows a toast tagged with the channel id`: `create` recebe `{ id: channelId, title,
      body }`, e `show` é chamado;
    - `replaces the previous toast of the same channel`: duas mensagens no canal A e uma no B
      → o primeiro toast de A recebe `close()` uma vez e o de B não;
    - `click opens the channel and releases the toast`: `onClick` recebe
      `{ serverId, channelId }`, e um `closeAll()` depois não fecha esse toast;
    - `closeAll closes every toast and clears the Action Center`.
- [ ] **Step 2:** Run `npx vitest run apps/desktop` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run `npx vitest run apps/desktop && npm run typecheck && npm run lint` → PASS.
- [ ] **Step 5:** Commit `feat(desktop): show native notifications from the main process`.

---

### Task 4: Notificações no renderer e configuração (trilho app)

**Files** (em `apps/desktop/src/renderer/src/`):
- Create: `features/notifications/notifications.ts`, `notifications.test.ts`,
  `notifyNewMessage.ts`; `docs/testes/bandeja-e-notificacoes.md` (na raiz do repositório)
- Modify: `features/servers/queries.ts`, `features/realtime/useRealtimeSync.ts`, `main.tsx`,
  `pages/SettingsPage.tsx`

**Interfaces:**
- Consumes:
  - Task 1 (`message:created` com `serverId`);
  - Task 3 (`window.discordia.notifications`, `config.setNotificationsEnabled`,
    `MessageNotification`, `ChannelTarget`, `NOTIFICATION_TEXT_MAX`, `truncateText`,
    `AppConfig`);
  - `sessionStore`, `qk`, `router`.
- Produces:

```ts
// features/notifications/notifications.ts (puro)
export function shouldNotify(p: {
  message: MessageView;
  selfId: string | null;
  openChannelId: string | null;
  windowFocused: boolean;
}): boolean; // autor ≠ selfId && (!windowFocused || openChannelId !== message.channelId)
export function messageNotification(p: {
  serverId: string;
  message: MessageView;
  server?: ServerDetail;
  members?: MemberView[];
}): MessageNotification; // texto da decisão 7
/** `/servers/<serverId>/channels/<channelId>`, com cada id em encodeURIComponent. */
export function channelPath(target: ChannelTarget): string;

// features/notifications/notifyNewMessage.ts
export async function notifyNewMessage(
  client: QueryClient,
  p: { serverId: string; message: MessageView },
  openChannelId: string | null,
): Promise<void>;

// features/servers/queries.ts: options reaproveitadas pelos hooks e pelo notifyNewMessage
export function serverQuery(id: string): /* queryOptions */;   // qk.server(id), GET /servers/:id
export function membersQuery(serverId: string): /* queryOptions */; // qk.members, GET /servers/:id/members
```

- `messageNotification`:
  - O canal sai de `server.channels` e o autor de `members` (`user.displayName`).
  - O corpo junta espaços e quebras de linha (`/\s+/g` → `' '`), tira as pontas e corta com
    `truncateText(…, NOTIFICATION_TEXT_MAX)`.
- `notifyNewMessage`:
  - Consulta `shouldNotify` com `sessionStore.get().user?.id ?? null` e `document.hasFocus()`.
    Se der `false`, para aí.
  - Busca o servidor e os membros com `client.ensureQueryData(serverQuery(...))` e
    `ensureQueryData(membersQuery(...))`. Falha em qualquer um vira `undefined`, sem
    impedir o toast.
  - Chama `window.discordia.notifications.show(messageNotification(...))`. Se der erro, só
    `console.warn`.
- `useServer` e `useMembers` passam a usar as options. O `useMembers` mantém o
  `select: sortMembers`.
- `useRealtimeSync`:
  - lê `useMatch('/servers/:serverId/channels/:channelId')?.params.channelId ?? null`;
  - no `message:created`, depois do que já faz, chama `void notifyNewMessage(client, payload,
    openChannelId)`.
- `main.tsx`:
  - Assina uma vez `window.discordia.notifications.onOpenChannel((t) => void
    router.navigate(channelPath(t)))`.
  - Fica fora do `AppLayout`, para funcionar também em `/settings`.
  - Canal apagado ou servidor alheio: o `ChannelPage` e o `AppLayout` já redirecionam.
- `SettingsPage`, abaixo do formulário da URL:
  - Seção `<h2>` "Notificações".
  - Caixa de seleção "Mostrar notificações de mensagens novas", marcada conforme
    `config.data.notificationsEnabled`.
  - Ao mudar, chama `setNotificationsEnabled(checked)` e invalida `['config']`.
  - Se der erro, mostra `'Não foi possível salvar.'` com `role="alert"` e volta a caixa ao
    valor anterior.
- `docs/testes/bandeja-e-notificacoes.md`: o roteiro do Step 5, no formato do
  `docs/testes/voz.md`.

- [ ] **Step 1: Testes que falham** (`notifications.test.ts`):
  - `shouldNotify`:
    - `never for own messages`;
    - `not when focused on the same channel`;
    - `when focused on another channel`;
    - `when the window is not focused, even on the same channel`.
  - `messageNotification`:
    - `titles with author, channel and server`: `'Bia (#geral, Turma)'`;
    - `falls back to Usuário and drops the channel part`: sem `server` nem `members` →
      título `'Usuário'`;
    - `collapses whitespace and truncates the body`: `'oi\n\n  gente'` → `'oi gente'`;
      2000 caracteres → 200 terminando em `'…'`.
  - `channelPath escapes ids`: `{ serverId: 'a/b', channelId: 'c?d' }` →
    `'/servers/a%2Fb/channels/c%3Fd'`.
- [ ] **Step 2:** Run `npx vitest run apps/desktop` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run `npm run lint && npm run typecheck && npm test` → tudo verde.
- [ ] **Step 5: Verificação manual.**
  - Montagem:
    - a API, `npm run livekit` e duas instâncias (`npm run dev` e `npm run dev:second`);
    - Ana e Bia no mesmo servidor, com os canais de texto "geral" e "jogos".
  - Roteiro:
    1. Ana fecha a janela: o ícone fica na bandeja e o processo continua.
    2. Bia escreve em "geral": a Ana recebe o toast `Bia (#geral, <servidor>)`.
    3. Clicar no toast reabre a janela da Ana já em "geral".
    4. Com a Ana focada em "geral", nova mensagem lá não gera toast. Uma mensagem em "jogos"
       gera.
    5. Bia manda 10 mensagens seguidas em "geral" com a janela da Ana escondida: fica um toast
       só, com a última.
    6. Mensagem de 2000 caracteres com quebras de linha: o toast mostra o começo, numa linha,
       terminando em "…".
    7. Ana desliga as notificações em Configurações: nada mais aparece. Ao religar, voltam.
    8. Ana entra em voz e esconde a janela:
       - "Mutar" na bandeja muta, e a Bia vê o microfone cortado;
       - o menu passa a mostrar "Desmutar";
       - fora da chamada, o item fica desabilitado.
    9. Ana fica 10 min com a janela escondida numa chamada: a voz e o socket continuam
       (mensagens novas ainda geram toast).
    10. Ana faz logout com toasts na Central de Ações: eles somem.
    11. "Sair" na bandeja encerra o app: some do Gerenciador de Tarefas, e a Ana sai do canal
        de voz na instância da Bia.
    12. Abrir o app de novo com ele na bandeja: a janela existente aparece.
    13. Ana entra em voz e fecha no X: o app vai para a bandeja e a chamada continua. A Bia ainda
        ouve a Ana e vê o indicador dela no canal. Ana reabre pelo ícone e sai da chamada.
    14. Ana compartilha a tela (Plano 5), fecha no X e espera 2 min: a Bia continua vendo a tela
        fluida, sem aviso de queda. Ana reabre pelo ícone, ainda está compartilhando, e para pelo
        botão. (Pular se o Plano 5 ainda não estiver no `main`.)
    15. Primeira vez que a Ana fecha no X (com o `config.json` novo): aparece o balão "O Discordia
        continua rodando na bandeja". Fechar de novo e reiniciar o app: não aparece mais, e a URL
        da API e o atalho de mudo continuam como estavam.
- [ ] **Step 6:** Commit `feat(desktop): notify new messages and add the notifications setting`.
