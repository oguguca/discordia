# Discordia: documento de design

Data: 2026-12-06
Status: aguardando aprovação

## 1. Intenção

O Discordia é um app de comunicação para Windows usado por um grupo pequeno de amigos (até
cerca de 20 pessoas). O modelo é o do Discord: servidores, canais de texto e canais de voz.
O motivo de existir é ter **voz, câmera e principalmente compartilhamento de tela funcionando
bem**, com controle total sobre qualidade e sem depender de serviços de terceiros.

O usuário instala um `.exe`. O app conversa com um backend central hospedado num servidor
próprio. A mídia trafega por WebRTC através de um servidor LiveKit.

## 2. Objetivos, não-objetivos e anti-objetivos

### Objetivos (MVP)

1. Contas: cadastro, login, logout, "lembrar de mim", nome de exibição, avatar, presença
   online/offline.
2. Servidores: criar, gerar convite (link e código), entrar por convite, lista de membros.
3. Canais de texto: mensagens em tempo real, histórico paginado com scroll infinito, editar e
   apagar as próprias mensagens, indicador de "fulano está digitando".
4. Canais de voz: entrar e sair com um clique, ver quem está em cada canal na barra lateral,
   mutar, ensurdecer, destacar quem fala, escolher microfone e saída, atalho global para mutar.
5. Câmera: ligar e desligar, escolher câmera, grid que se adapta ao número de pessoas.
6. Compartilhamento de tela: seletor próprio (abas "Telas" e "Janelas"), áudio do sistema
   opcional sem eco da chamada, presets de qualidade, modo fluidez ou nitidez, vários
   compartilhamentos simultâneos, modo foco, tela cheia, aviso claro de queda ou interrupção.
7. Windows: ícone na bandeja (fechar a janela minimiza para a bandeja) e notificações.
8. Instalador NSIS x64 com atualização automática via GitHub Releases.

### Critério de sucesso

Dois usuários no mesmo PC (duas instâncias com perfis separados) e, depois, dois PCs
diferentes conseguem: conversar por texto em tempo real, entrar em voz, ver a câmera um do
outro e compartilhar a tela em 1080p60 com áudio do sistema, **sem que a voz da chamada volte
como eco** para quem está assistindo. O instalador instala e o app se atualiza sozinho.

### Não-objetivos (fora do MVP)

- Mensagens diretas (DM), cargos **com permissões** e permissões além de dono e membro. Os
  cargos visuais (nome, cor, posição) existem: ver `2026-12-07-cargos-e-perfil-design.md`.
- Anexos de arquivo no chat, reações, emojis customizados, busca de mensagens.
- Builds para macOS, Linux ou mobile.
- Push-to-talk (só o atalho de mutar).
- Criptografia ponta a ponta, gravação de chamadas.
- Escala horizontal do backend (um processo atende ~20 pessoas com folga).
- Assinatura de código do instalador (custo anual; o Windows mostrará o aviso do
  SmartScreen na primeira instalação).
- Interface em outros idiomas (a interface é só em português do Brasil).

### Anti-objetivos (falha mesmo que "funcione")

- Compartilhamento de tela com eco da chamada, travando, ou que cai sem avisar.
- Tokens em `localStorage` ou renderer com acesso ao Node.
- Commits que citem o Claude como coautor ou contribuidor.

## 3. Restrições

- Stack definida pelo usuário (seção 5). Trocas só com aprovação.
- Somente Windows x64.
- PC de desenvolvimento sem Docker e sem WSL. Em desenvolvimento o banco é um **branch `dev`
  do Neon** (a senha do Postgres local é desconhecida) e a mídia usa o
  **`livekit-server.exe` nativo** em modo dev. O
  `docker-compose.yml` continua no repositório para o servidor de produção, mas não pode ser
  testado neste PC.
- **Banco de produção: Neon** (Postgres gerenciado, região AWS São Paulo), usado só como
  banco (sem o Better Auth do Neon: a autenticação e o tempo real continuam no nosso
  backend). A API usa a string *pooled* (host com `-pooler`) e as migrações usam a string
  direta (`DIRECT_URL`). Plano grátis: 1 GB, escala a zero quando inativo (a primeira
  consulta depois de um tempo parado demora um pouco mais), restauração do histórico por
  janela curta. O deploy inclui um backup periódico com `pg_dump`.
- Projeto em `C:\dev\discordia`, fora do OneDrive (o OneDrive trava arquivos do
  `node_modules` durante o build).
- Repositório: `https://github.com/oguguca/discordia`. O `electron-updater` baixa as
  atualizações do GitHub Releases; para funcionar sem embutir token no app, o repositório
  (ou ao menos as releases) precisa ser público.
- Node 26 e npm 12 na máquina de desenvolvimento.

## 4. Abordagens consideradas para o ponto de maior risco

O ponto de maior risco é enviar o áudio do sistema no compartilhamento de tela sem enviar
junto o áudio da própria chamada. O `audio: 'loopback'` do Electron captura todo o som do
Windows, inclusive as vozes dos outros participantes tocadas pelo Discordia. Sem tratamento,
quem assiste ouve a própria voz de volta.

| Abordagem | Como funciona | Prós | Contras |
|---|---|---|---|
| **A. `restrictOwnAudio` do Chromium** | Pedir a captura com a constraint `restrictOwnAudio: true`. O Chromium filtra do áudio capturado o som tocado pelo próprio documento. Suportado no Windows. | Sem código nativo. Mantém o pacote simples. | Não há documentação do Electron confirmando que funciona junto com `setDisplayMediaRequestHandler` + `loopback`. Precisa ser provado. |
| **B. Process loopback nativo do Windows** | Componente nativo usa a API de captura por processo do Windows no modo "excluir árvore de processos" (exclui o Discordia) e injeta o PCM numa `MediaStreamTrack` via `AudioWorklet`. | Funciona independentemente do Chromium. Comportamento garantido pelo Windows. | Exige código nativo (C++ ou Rust), build nativo e mais complexidade no instalador. |
| C. `loopbackWithMute` | Muta a saída local enquanto captura. | Trivial. | Inaceitável: quem compartilha deixa de ouvir a chamada e o próprio jogo. Descartada. |

**Escolha (decisão do usuário: "faça da melhor forma"; decisão técnica minha):** começar pela
**A**, provada por um *spike* logo no início do projeto, antes do resto do compartilhamento.
Se o spike falhar, implementar a **B**. Para que a A funcione, todo o áudio da chamada deve
tocar no mesmo documento (a janela principal do renderer) que chama `getDisplayMedia`.

### Spike de validação da abordagem A

App Electron mínimo e descartável:

1. A janela toca um tom de 1000 Hz por um elemento `<audio>` (simula a voz da chamada).
2. Um processo separado toca um tom de 440 Hz (simula um jogo ou vídeo).
3. A janela captura a tela com `audio: 'loopback'` e `restrictOwnAudio: true`.
4. Uma FFT (`AnalyserNode`) mede o áudio capturado.

Aprovado se 440 Hz aparece e 1000 Hz não aparece (ou fica muito abaixo). O teste também
verifica se `getSupportedConstraints().restrictOwnAudio` é `true` e o que
`track.getSettings()` retorna.

## 5. Stack

| Área | Tecnologia |
|---|---|
| Linguagem | TypeScript em tudo |
| Monorepo | npm workspaces: `apps/desktop`, `apps/server`, `packages/shared` |
| Desktop | Electron, electron-vite, React, Tailwind CSS, React Router, TanStack Query |
| Backend | Node.js, Express, Socket.IO |
| Contratos | zod em `packages/shared` |
| Banco | PostgreSQL + Prisma |
| Autenticação | bcrypt, JWT de acesso curto, refresh token rotativo |
| Mídia | LiveKit (`livekit-client`, `@livekit/components-react`, `livekit-server-sdk`) |
| Empacotamento | electron-builder (NSIS x64), electron-updater (GitHub Releases) |
| Infra | Docker + `docker-compose.yml` (Postgres e LiveKit) para o servidor |
| Qualidade | ESLint (flat config), Prettier, Vitest |

As versões serão as estáveis mais recentes no momento da implementação, conferidas no npm.

## 6. Arquitetura

```
┌──────────────── App desktop (Electron) ────────────────┐
│ main: janela, bandeja, atalhos, tokens (safeStorage),   │
│       desktopCapturer, CSP, protocolo app://, updater   │
│ preload: contextBridge com API tipada e mínima          │
│ renderer: React (UI, TanStack Query, Socket.IO, LiveKit)│
└───────┬──────────────────┬─────────────────┬────────────┘
        │ HTTPS (REST)     │ WSS (Socket.IO) │ WebRTC (LiveKit)
┌───────▼──────────────────▼──────┐   ┌──────▼──────────┐
│ apps/server (Express+Socket.IO) │◄──┤ LiveKit server  │
│  auth, servidores, canais,      │   │ (SFU)           │
│  mensagens, presença, tokens    │   └─────────────────┘
│  LiveKit, webhooks LiveKit      │     webhooks assinados
└───────┬─────────────────────────┘
        │ Prisma
┌───────▼──────┐
│ PostgreSQL   │
└──────────────┘
```

### 6.1 Monorepo

- `packages/shared`: schemas zod (entrada e saída da API), tipos dos eventos Socket.IO,
  constantes (limites, presets de qualidade). É um pacote interno consumido como código-fonte
  TypeScript; quem consome (electron-vite, tsup do servidor, Vitest) faz o bundle. Não tem
  build próprio.
- `apps/server`: Express em `src/app.ts` (fábrica testável com supertest), Socket.IO em
  `src/realtime`, módulos por domínio (`auth`, `users`, `servers`, `channels`, `messages`,
  `voice`). Em desenvolvimento roda com `tsx watch`; em produção é compilado com `tsup`.
- `apps/desktop`: `src/main`, `src/preload`, `src/renderer`. Contrato do IPC tipado em
  `src/common`.

### 6.2 Modelo de dados (Prisma)

- `User`: id, email (único), passwordHash, displayName, avatarPath, createdAt.
- `RefreshToken`: id, userId, tokenHash (SHA-256), familyId, expiresAt, revokedAt,
  replacedById, createdAt.
- `Server`: id, name, iconPath, ownerId, createdAt. (Nome segue o vocabulário do produto;
  o backend em si é chamado de "API" no código para evitar confusão.)
- `Member`: serverId + userId (chave composta), role (`OWNER` | `MEMBER`), joinedAt.
- `Invite`: code (único, 8 caracteres aleatórios), serverId, createdById, expiresAt
  (opcional), maxUses (opcional), uses, createdAt.
- `Channel`: id, serverId, name, type (`TEXT` | `VOICE`), position, createdAt.
- `Message`: id, channelId, authorId, content, createdAt, editedAt. Apagar é exclusão
  definitiva.

IDs com `cuid()`. Ao criar um servidor, ele já nasce com um canal de texto "geral" e um canal
de voz "Geral".

### 6.3 Autenticação

- Senha com bcrypt. Validação de entrada com zod.
- **Access token**: JWT HS256, 15 minutos, contém o id do usuário.
- **Refresh token**: valor opaco aleatório (32 bytes), salvo no banco só como hash SHA-256.
  Rotação a cada uso. Reuso de um token já trocado revoga a família inteira (detecção de
  roubo).
- **"Lembrar de mim"**: marcado, o refresh dura 30 dias e é gravado em disco criptografado
  com `safeStorage`. Desmarcado, o refresh dura 12 horas e fica só na memória do processo
  main (some ao fechar o app).
- O **refresh token nunca sai do processo main**. Login, cadastro, refresh e logout são
  feitos pelo main (via `net.fetch`). O renderer recebe só o access token, em memória, para
  chamar a API e autenticar o Socket.IO. Nada vai para `localStorage`.
- Rate limit nos endpoints de autenticação (`express-rate-limit`) e `helmet` na API.

### 6.4 Permissões

- Tudo que envolve um servidor exige ser membro dele.
- Dono: renomear e apagar o servidor, criar, renomear e apagar canais.
- Membro: ler e enviar mensagens, gerar convites, entrar em voz.
- Mensagem: só o autor edita ou apaga.
- Token do LiveKit: só para membros do servidor dono do canal, e só para canais de voz.

Essas regras ficam em funções puras e serviços testados com Vitest (seção 9).

### 6.5 Tempo real (Socket.IO)

- Handshake autenticado com o access token. Token expirado: o cliente renova e reconecta.
- Ao conectar, o socket entra na sala `server:<id>` de cada servidor do usuário.
- Mutações (enviar, editar e apagar mensagem, criar canal etc.) usam REST, validado com zod.
  Depois de gravar, a API emite o evento para a sala do servidor. O cliente atualiza o cache
  do TanStack Query a partir dos eventos.
- Digitando: o cliente emite `typing:start` no máximo a cada 3 s; a API repassa aos outros;
  o indicador expira em 5 s sem novo evento.
- Presença: a API conta sockets por usuário em memória. Primeiro socket conectado: online.
  Último desconectado: offline. Avisa as salas dos servidores do usuário.

### 6.6 Mensagens e paginação

- `GET /channels/:id/messages?before=<messageId>&limit=50`, ordenado por `createdAt` e `id`.
- No app, `useInfiniteQuery` com carregamento ao rolar para o topo (IntersectionObserver),
  mantendo a posição do scroll.
- Limite de 2000 caracteres por mensagem.

### 6.7 Voz e presença em canais de voz

- Sala do LiveKit: `channel:<channelId>`. Identidade do participante: id do usuário. Nome:
  nome de exibição.
- `POST /voice/:channelId/token` valida membro e tipo do canal e devolve o token
  (`livekit-server-sdk`) e a URL do LiveKit. Permissões de publicação: microfone, câmera,
  tela e áudio da tela.
- **Quem está em cada canal** (barra lateral): a fonte da verdade são os **webhooks do
  LiveKit** (`participant_joined`, `participant_left`, `room_finished`), verificados com a
  assinatura do LiveKit. A API repassa via Socket.IO. Ao iniciar, a API sincroniza com
  `RoomServiceClient.listParticipants`. Assim a lista fica certa mesmo se o app cair.
- Dentro do canal em que o usuário está, falando, mutado e ensurdecido vêm direto do estado
  do LiveKit no cliente.
- Ensurdecer: silencia todas as faixas de áudio remotas localmente e também muta o microfone
  (como no Discord). Desensurdecer restaura o estado anterior do microfone.
- Dispositivos: `Room.switchActiveDevice` para entrada de áudio, saída de áudio e câmera.
  Escolha salva nas configurações locais.
- Áudio do microfone com `echoCancellation` e `autoGainControl` ligados. A supressão de ruído
  é feita por um modelo local (GTCRN, ou RNNoise) rodando como processador do LiveKit, com a
  porta de ruído ("sensibilidade de entrada", em dB) opcional. Enquanto um modelo está ligado,
  o `noiseSuppression` do Chromium fica desligado, porque os dois juntos abafam a voz; com o
  modelo desligado, ele volta a ficar ligado. Os modelos rodam a 48 kHz num `AudioContext`
  próprio. Opus a 64 kbps com RED. Nenhum modelo aberto separa a sua voz de outras vozes (TV);
  isso exigiria o Krisp, que depende do LiveKit Cloud (fora de escopo).
- Atalho global (padrão `Ctrl+Shift+M`, configurável) registrado com `globalShortcut` no
  main, que avisa o renderer por IPC. Funciona com o app minimizado.

### 6.8 Câmera

- Ligar e desligar, escolher câmera, publicada em 720p com simulcast.
- Grid adaptativo: colunas = `ceil(sqrt(n))`, proporção 16:9, ocupa o espaço disponível.

### 6.9 Compartilhamento de tela

**Fluxo do seletor próprio:**

1. O renderer abre o seletor e pede as fontes ao main por IPC (`desktopCapturer.getSources`
   com `types: ['screen', 'window']`, miniaturas e ícones das janelas). As miniaturas se
   atualizam enquanto o seletor está aberto.
2. O usuário escolhe a fonte (abas "Telas" e "Janelas"), liga ou desliga o áudio do sistema,
   escolhe a qualidade e o modo.
3. O renderer envia a escolha ao main e chama `getDisplayMedia`. O
   `session.setDisplayMediaRequestHandler` do main responde com a fonte escolhida e
   `audio: 'loopback'` quando o áudio está ligado. Pedidos sem escolha pendente são negados.
4. O renderer publica as faixas no LiveKit com `publishTrack`, nas fontes `ScreenShare` e
   `ScreenShareAudio`. As faixas são criadas pelo próprio app (e não pelo atalho
   `setScreenShareEnabled`) para controlar as constraints, incluindo `restrictOwnAudio`.

**Qualidade:**

| Preset | Resolução | FPS | Bitrate máximo |
|---|---|---|---|
| 720p 30fps | 1280×720 | 30 | ~2,5 Mbps |
| 1080p 30fps | 1920×1080 | 30 | ~4,5 Mbps |
| 1080p 60fps | 1920×1080 | 60 | ~8 Mbps |

**Modo:**

- **Fluidez (jogos e vídeo)**: `contentHint = 'motion'`, `degradationPreference =
  'maintain-framerate'`, codec H.264 (aceleração por hardware no Windows, menos CPU).
- **Nitidez (texto e código)**: `contentHint = 'detail'`, `degradationPreference =
  'maintain-resolution'`, codec VP9.

Os valores exatos de bitrate e codec podem ser ajustados nos testes reais.

**Exibição:**

- Vários participantes podem compartilhar ao mesmo tempo (um compartilhamento por pessoa).
- Clicar numa transmissão abre o **modo foco**: ela fica grande e as outras viram uma faixa
  de miniaturas. Botão de tela cheia (`requestFullscreen`).
- O áudio da tela de outra pessoa tem controle de volume próprio.

**Avisos de queda e interrupção:**

- Local: a faixa recebe `ended` (janela fechada, monitor desconectado). O app avisa
  "Seu compartilhamento foi interrompido" e despublica.
- Remoto: antes de parar de propósito, o app marca isso num atributo do participante. Uma
  faixa de tela que some sem essa marca mostra "A transmissão de Fulano caiu". Reconexão da
  sala mostra uma faixa "Reconectando…".

### 6.10 Electron: segurança e janela

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
- Preload expõe só funções específicas e tipadas em `window.discordia` (auth, config,
  captura de tela, atalhos, notificações, janela, updater).
- Em produção o renderer é servido por um protocolo próprio `app://` (registrado como
  seguro) em vez de `file://`. Isso permite enviar o cabeçalho de **CSP** gerado pelo main,
  que libera só a origem da API configurada (HTTP e WS), a URL do LiveKit, `blob:` e
  `data:` para mídia e imagens. O `script-src` inclui `'wasm-unsafe-eval'` (e nada de
  `'unsafe-eval'`), porque os modelos de ruído são WebAssembly; os worklets e os `.wasm`
  saem do build como arquivos reais, nunca como `data:`. Em desenvolvimento, o mesmo CSP vai pelos cabeçalhos do
  servidor do Vite.
- Links externos: `setWindowOpenHandler` e `will-navigate` bloqueiam a navegação e abrem
  com `shell.openExternal` (só `http` e `https`).
- Permissões de mídia: só câmera, microfone e captura de tela são concedidas, e só para a
  origem do app.
- **Instância única** com `requestSingleInstanceLock` (uma segunda abertura foca a janela
  existente). Em desenvolvimento (`!app.isPackaged`), a variável `DISCORDIA_PROFILE` muda a
  pasta de dados (`userData`) antes do lock. Como o lock é por pasta de dados, dá para abrir
  duas instâncias com perfis separados. Script `npm run dev:second`.

### 6.11 Configuração da URL do backend

- Padrão definido no build por variável de ambiente (`MAIN_VITE_API_URL`).
- Tela de configurações permite trocar a URL. O valor é salvo num arquivo de configuração na
  pasta de dados do app, validado (http/https), e o app recarrega com o novo CSP.
- A URL do LiveKit vem da API junto com o token de voz (não é configurada no app).

### 6.12 Integração com o Windows

- Bandeja: fechar a janela esconde para a bandeja. Menu: Abrir, Mutar/Desmutar, Sair.
  Clique no ícone abre a janela.
- Notificações nativas para mensagens novas quando a janela não está em foco ou o canal não
  está aberto. Clicar abre o canal. Dá para desligar nas configurações. `setAppUserModelId`
  configurado para os toasts do Windows.

### 6.13 Avatares

- Upload pelo app (PNG, JPEG ou WebP, até 2 MB), validado pelos bytes iniciais do arquivo.
  Guardado em disco no servidor (pasta `uploads`, volume no Docker) e servido como estático
  pela API.

### 6.14 Empacotamento e atualização

- electron-builder com alvo NSIS x64, ícone próprio, atalho no menu iniciar e na área de
  trabalho.
- electron-updater com provider GitHub (`oguguca/discordia`). Verifica ao abrir e a cada
  algumas horas; baixa em segundo plano e oferece "Reiniciar para atualizar".
- Publicação: `electron-builder --publish` com `GH_TOKEN` (local ou GitHub Actions).

### 6.15 Infraestrutura

- **Desenvolvimento (este PC)**: branch `dev` do Neon, `livekit-server.exe` baixado da release
  oficial para `tools/` (fora do Git), rodando com `--dev` e um `livekit.dev.yaml` que aponta
  os webhooks para a API local.
- **Produção**: banco no Neon. No servidor, `docker-compose.yml` com o LiveKit (e um
  Postgres opcional, para quem quiser rodar tudo sem o Neon), mais um
  `docker-compose.prod.yml` com a API e um proxy com TLS (Caddy), porque o LiveKit e a API
  precisam de HTTPS e WSS num domínio real. LiveKit em produção precisa das portas UDP
  liberadas. As migrações rodam com `prisma migrate deploy` apontando para o Neon. Um
  guia de deploy curto acompanha, com o backup periódico via `pg_dump`.

## 7. Interface

- Tema escuro inspirado na organização do Discord, com identidade visual própria: coluna de
  servidores à esquerda, lista de canais, conteúdo no centro, membros à direita, painel de
  voz no canto inferior esquerdo (conectado, mutar, ensurdecer, câmera, tela, sair).
- Interface em português do Brasil.
- Rotas: `/login`, `/register`, `/invite/:code`, `/servers/:serverId/channels/:channelId`,
  `/settings`.
- Link de convite: `discordia://invite/<code>` (protocolo registrado pelo instalador) e
  código digitável na tela "Entrar em servidor".

## 8. Etapas (cada uma termina com commit)

1. Monorepo, TypeScript, ESLint, Prettier, Vitest, `.gitignore`, README.
2. **Spike do áudio sem eco** (abordagem A). Resultado registrado em `docs/`.
3. Backend base: env com zod, Prisma (schema e migração), autenticação com testes.
4. App base: janela segura, preload, CSP, protocolo `app://`, perfis de dev, tokens com
   `safeStorage`, tela de configurações, login e cadastro.
5. Servidores, convites, membros, perfil (nome e avatar), presença.
6. Canais de texto: mensagens em tempo real, paginação, editar, apagar, digitando.
7. Voz: LiveKit dev, endpoint de token, webhooks, painel de voz, dispositivos, ensurdecer,
   quem fala, atalho global.
8. Câmera e grid.
9. Compartilhamento de tela completo (ou abordagem B, se o spike falhar).
10. Bandeja e notificações.
11. Instalador, atualização automática, Docker de produção e guia de deploy.

## 9. Testes

- Vitest com supertest contra um banco real: o branch `dev` do Neon, num schema separado `test`
  (`?schema=test`), limpo antes de cada suíte. Cobre:
  - cadastro, login, refresh com rotação, detecção de reuso, logout;
  - acesso a servidor só para membros, regras do dono;
  - editar e apagar só a própria mensagem;
  - token do LiveKit só para membros e só em canais de voz;
  - convite inválido, expirado ou esgotado.
- Testes de funções puras no app quando houver lógica relevante (cálculo do grid, presets).
- Mídia (voz, câmera, tela) é verificada manualmente com duas instâncias, seguindo um
  roteiro de teste escrito.

## 10. Decisões minhas para o usuário revisar

- Refresh de 12 h sem "lembrar de mim" e de 30 dias com ele; access token de 15 min.
- Qualquer membro pode gerar convites; só o dono mexe em canais e no servidor.
- Mensagens apagadas somem de vez.
- Presença em canais de voz via webhooks do LiveKit.
- Codec H.264 no modo fluidez e VP9 no modo nitidez.
- Protocolo `app://` em produção para ter CSP por cabeçalho.
- Avatares guardados em disco no servidor.
- Docker de produção com Caddy para TLS.
- Neon: branch principal para produção, branch `dev` para desenvolvimento e testes (schema
  `test`). Pooled para a API, direta para migrações.
- Atalho padrão de mutar: `Ctrl+Shift+M`.

## 11. O que fica a cargo de quem implementa

- Versões exatas das bibliotecas, estrutura interna de pastas e componentes.
- Detalhes visuais (cores, espaçamentos, ícones).
- Ajuste fino de bitrates depois dos testes reais.
