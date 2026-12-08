# Plano 7: Instalador, atualização automática, Docker de produção e guia de deploy (etapa 11)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Os amigos instalam o Discordia por um `.exe` (NSIS x64) e o app se atualiza sozinho pelo
GitHub Releases. Eles só **instalam, entram e usam**: o instalador já leva a URL da API de produção,
e não há mais nada para instalar nem configurar (sem Tailscale, sem VPN, sem editar URL). A API e
o LiveKit rodam **de graça** num servidor da Oracle Cloud Free Tier (Ampere A1, **ARM64**, São
Paulo) com Docker, HTTPS e WSS num domínio gratuito do DuckDNS, banco no Neon e backup periódico,
para cerca de 11 pessoas. Um guia curto explica como subir e manter tudo.

> **Status (2026-12-07): deploy e release adiados.** O usuário vai fazer ajustes pessoais antes e
> só então colocar no ar. As Tasks 1 a 3 (empacotamento, atualização automática e link de convite)
> seguem normalmente. As Tasks 4 a 7 ficam marcadas **"executar só quando o usuário pedir"**.

**Architecture:** Dois trilhos independentes.

- **App:** o electron-builder empacota o que o electron-vite já compila (`out/`) num instalador
  NSIS por usuário. O main ganha um módulo `updater` que envolve o `autoUpdater` do
  electron-updater: verifica ao abrir e a cada 4 h, baixa em segundo plano e avisa o renderer,
  que oferece "Reiniciar para atualizar". O instalador registra o protocolo `discordia://`, e o
  main repassa o convite ao renderer. Um workflow do GitHub Actions gera e publica a release
  quando uma tag `v*` é enviada.
- **Servidor:** a API vira uma imagem Docker (build com `tsup`, só dependências de produção).
  Os arquivos de produção ficam em `deploy/`:
  - `docker-compose.yml`: LiveKit e um Postgres opcional;
  - `docker-compose.prod.yml`: API, Caddy (TLS automático), migração e backup.

  Como este PC não tem Docker, a configuração é conferida por um teste Vitest e por um workflow
  do GitHub Actions, que sobe a pilha de verdade.

**Tech Stack:** o dos Planos 1 a 3, mais:
- `electron-builder` e `electron-updater` (versões estáveis mais recentes, conferidas com
  `npm view <pacote> version` e fixadas no `package.json`);
- `@resvg/resvg-js` (só para gerar o PNG do ícone) e `yaml` (só no teste de configuração);
- imagens Docker, todas precisam ter **`linux/arm64`** (o servidor é ARM): `node:26-trixie-slim`,
  `livekit/livekit-server:v1.13.11` (a mesma versão do desenvolvimento), `caddy:2-alpine` e
  `postgres:18-alpine`. Fixar a tag exata (por exemplo `caddy:2.10.2-alpine`) conferindo no Docker
  Hub e com `docker buildx imagetools inspect <imagem>:<tag>` (a lista de plataformas tem
  `linux/arm64`);
- GitHub Actions (`windows-latest` para a release; `ubuntu-latest` e `ubuntu-24.04-arm` para o
  Docker).

**Spec:** `docs/superpowers/specs/2026-12-06-discordia-design.md`, seções 2 (objetivo 8 e
critério de sucesso), 3, 5, 6.10, 6.11, 6.14, 6.15, 7 (link de convite), 8 (etapa 11), 9 e 10.

Este plano empacota o que existir no momento da execução. Ele não depende de nenhum arquivo
dos Planos 4 e 5 (câmera e tela). Nos arquivos que todos tocam (`main/index.ts`, `main/ipc.ts`,
`common/ipc.ts`, `preload/index.ts`, `router.tsx`, `main.tsx`, `SettingsPage.tsx`), este plano só
**acrescenta** código.

Com o Plano 6 (`docs/superpowers/plans/2026-12-07-06-bandeja-e-notificacoes.md`, bandeja e
notificações) há três pontos de contato. Todos funcionam com ou sem ele na branch:
- o `allowQuit()` do `closeToTray`, chamado antes do `quitAndInstall` (Task 2);
- o ícone da bandeja, que este plano gera e que substitui o desenhado em código pelo Plano 6
  (Task 1);
- o `appId` `com.discordia.app`, igual ao AppUserModelId que o Plano 6 usa no app empacotado.

O Plano 6 não trata o link `discordia://`; ele fica aqui (Task 3).

## Global Constraints

- Commits **sem** trailer `Co-Authored-By` e sem qualquer menção ao Claude. Commits pequenos,
  um por mudança.
- Interface em português do Brasil; código e identificadores em inglês.
- O **app** é somente Windows x64: instalador NSIS x64, ícone próprio, atalho no menu Iniciar e na
  área de trabalho. O **servidor** é Linux **ARM64** (Oracle Ampere A1): nenhuma imagem, Dockerfile
  ou Compose pode fixar `amd64`/`x86_64`.
- **Instalar, entrar e usar.** O instalador leva a URL da API de produção embutida
  (`MAIN_VITE_API_URL`), e a URL do LiveKit vem da própria API. O amigo não instala Tailscale, VPN
  nem outro programa, e não mexe em Configurações.
- `appId` do electron-builder = `com.discordia.app`, o mesmo do `app.setAppUserModelId` do app
  empacotado (hoje no `main/index.ts`; no Plano 6,
  `app.setAppUserModelId(app.isPackaged ? 'com.discordia.app' : process.execPath)`). Os toasts
  do Windows dependem disso.
- electron-updater com provider GitHub, `oguguca/discordia`. Ele verifica ao abrir e a cada
  algumas horas (aqui, 4 h), baixa em segundo plano e oferece "Reiniciar para atualizar".
- Publicação com `electron-builder --publish` e `GH_TOKEN`, local ou no GitHub Actions. Nenhum
  token vai embutido no app, então as releases precisam ser públicas.
- Sem assinatura de código (não-objetivo do spec). O aviso do SmartScreen na primeira
  instalação é aceito.
- A URL padrão da API entra no build por `MAIN_VITE_API_URL` (spec 6.11). Uma release nunca
  sai apontando para `localhost`.
- A pasta de dados do app continua `%APPDATA%\Discordia` (fixa no `main/index.ts`). Atualizar ou
  desinstalar não apaga sessão nem configuração.
- Produção:
  - banco no Neon (branch principal). A API usa a string *pooled* (`DATABASE_URL`) e as
    migrações usam a direta (`DIRECT_URL`), com `prisma migrate deploy`;
  - `docker-compose.yml` com o LiveKit (e um Postgres opcional) e `docker-compose.prod.yml` com
    a API e o Caddy;
  - HTTPS e WSS num domínio gratuito do DuckDNS (`<nome>.duckdns.org`, com `api.` e `voz.` como
    subdomínios que resolvem para o mesmo IP), certificados do Let's Encrypt pelo Caddy, e as
    portas UDP do LiveKit liberadas;
  - backup periódico com `pg_dump`;
  - guia de deploy curto.
- Este PC não tem Docker nem WSL. Nada aqui pede para rodar `docker` localmente.
- Segredos só em `.env` (fora do Git). Modelos em `.env.example`, com os segredos vazios.
- Tudo que exige conta, domínio, servidor ou segredo real é **passo manual do usuário**, escrito
  como checklist no guia. Nenhuma task cria conta, registra domínio ou dá push sozinha.
- **Deploy e release adiados:** as Tasks 4 a 7 só rodam quando o usuário pedir.
- Sem migração nova no banco.

## Decisões deste plano

### Perguntas respondidas pelo usuário (2026-12-07)

- **Hospedagem: respondida.** Gratuita, **Oracle Cloud Free Tier** (Ampere A1, ARM64, região São
  Paulo), para cerca de 11 pessoas. Decisão 10 atualizada. Imagens Docker em **arm64** (decisão
  10 e Tasks 5 e 6).
- **Domínio: respondida.** Gratuito, **DuckDNS** (`<nome>.duckdns.org`, com `api.` e `voz.`
  resolvendo para o mesmo IP), Let's Encrypt pelo Caddy. Decisão 12 atualizada.
- **Banco: respondida.** Continua o **Neon**, que já está em uso.
- **Como os amigos usam: respondida.** "Instalar, logar e usar", sem Tailscale e sem configuração
  manual; o instalador leva a URL de produção embutida (Global Constraints e decisão 20).
- **Quando colocar no ar: respondida.** Adiado. O usuário faz ajustes pessoais antes; a conta da
  Oracle não é urgente (decisão 21).
- **Em aberto:** decisão 3 (repositório ou releases públicos, ou um repositório só de releases).

As demais decisões continuam sendo minhas, para revisão.

### Decisões

1. **Instalador por usuário, sem perguntas.** NSIS `oneClick: true`, `perMachine: false`. Ele
   instala em `%LOCALAPPDATA%\Programs\Discordia` sem pedir administrador. Por isso as
   atualizações também instalam em silêncio, sem a tela do UAC. A desinstalação mantém
   `%APPDATA%\Discordia`.
2. **Sem assinatura de código.** O que isso custa:
   - Cada amigo vê "O Windows protegeu o computador" na primeira instalação e precisa clicar em
     "Mais informações" e depois em "Executar assim mesmo". O instalador aparece como "Editor
     desconhecido", e algum antivírus pode desconfiar.
   - As atualizações não passam pelo SmartScreen: o electron-updater baixa sem a marca da web.
   - O electron-updater não tem como conferir quem publicou. A integridade depende do sha512 do
     `latest.yml`, do HTTPS e da **conta do GitHub**. Quem controlar a conta controla o código
     que roda nos PCs dos amigos, então a verificação em duas etapas é obrigatória (checklist).
   - Se um dia quiserem assinar (ex.: Azure Trusted Signing, cobrança mensal), basta configurar
     no `electron-builder.yml`. O resto do plano não muda.
3. **Feed de atualização no GitHub Releases de `oguguca/discordia`**, como manda o spec. O
   repositório (ou, no mínimo, as releases) precisa ser público. A alternativa, se o código
   precisar ficar privado, é publicar num repositório público só de releases. Isso troca só o
   `owner/repo` do `publish` (pergunta ao usuário).
4. **Releases nascem como rascunho** (`releaseType: draft`). O GitHub Actions monta a release, e
   o usuário clica em "Publish release" depois de instalar e testar. Ninguém recebe um build
   quebrado por engano. Custa um clique por versão.
5. **Build da release no GitHub Actions** (`windows-latest`), disparado por uma tag `v<versão>`.
   O `npm run release` local continua possível com um `GH_TOKEN`. Um script de guarda recusa
   publicar sem `MAIN_VITE_API_URL` https, ou com uma tag diferente da versão do
   `apps/desktop/package.json`.
6. **Atualização sem susto:**
   - verifica ao abrir e a cada 4 h, e baixa em segundo plano;
   - mostra um aviso com "Reiniciar para atualizar" e "Depois", e nunca reinicia sozinho (a
     pessoa pode estar numa chamada);
   - antes do `quitAndInstall`, chama o `allowQuit()` do Plano 6. Nesse caminho o `close` da
     janela vem antes do `before-quit`, e sem a chamada a janela só se esconderia na bandeja.
     Sem o Plano 6 na branch, o gancho fica vazio;
   - se ela fechar o app pela bandeja ou pelo menu, a atualização instala ao sair
     (`autoInstallOnAppQuit`);
   - não verifica em desenvolvimento (`!app.isPackaged`);
   - falhas (sem internet, repositório privado, limite da API do GitHub) só vão para o log, e
     a próxima verificação tenta de novo.
7. **Pacote enxuto.** No `apps/desktop/package.json`, só o `electron-updater` fica em
   `dependencies`. O resto vai para `devDependencies`, porque o Vite já empacota tudo no
   `out/`. Assim:
   - o electron-vite só deixa de fora do bundle do main o `electron-updater`;
   - o electron-builder só copia ele (e as dependências dele) para o `app.asar`.

   Mais duas reduções:
   - `electronLanguages: [pt-BR, en-US]` tira dezenas de MB de locales;
   - fuses do Electron desligam `RunAsNode`, `NODE_OPTIONS` e `--inspect`, e o app só carrega do
     `asar`. Ninguém usa o `Discordia.exe` sem assinatura como um Node genérico.
8. **Link de convite `discordia://invite/<código>`.** O instalador registra o protocolo pela
   opção `protocols` do electron-builder.
   - O main lê o link do `argv`, ao abrir ou pela segunda instância, e guarda o convite como
     pendente.
   - O renderer só o consome quando há sessão. Quem abre o link deslogado entra no servidor
     logo depois do login.
   - O `parseInviteCode` vai do renderer para o `packages/shared`, para o main usar a mesma
     regra.
9. **Ícone:**
   - a fonte é um SVG versionado (`apps/desktop/build/icon.svg`);
   - um script gera, com `@resvg/resvg-js`:
     - `icon.png` 512×512, que o electron-builder converte em `.ico` sozinho;
     - o ícone da bandeja, do mesmo SVG, em `apps/desktop/resources/`: `tray.png` (16 px),
       `tray@1.25x.png` (20), `tray@1.5x.png` (24) e `tray@2x.png` (32). São os mesmos
       tamanhos do `TRAY_ICON_SIZES` do Plano 6. O `nativeImage.createFromPath('tray.png')`
       carrega as variantes `@Nx` sozinho.
   - O electron-builder copia esses PNGs para fora do `asar` (`extraResources`).
   - O Plano 6 desenha um ícone provisório em código (`drawTrayIcon`). Se ele já estiver na
     branch, a Task 1 troca esse desenho pelos PNGs e apaga o `trayIcon.ts`.
10. **Onde o Docker roda** *(respondida pelo usuário)*:
    - uma instância da **Oracle Cloud Free Tier**, forma `VM.Standard.A1.Flex` (Ampere A1,
      **ARM64**), Ubuntu 24.04 LTS, região **São Paulo** (`sa-saopaulo-1`), com IP público
      reservado. 2 OCPU e 12 GB bastam para ~11 pessoas (o limite gratuito é de até 4 OCPU e
      24 GB);
    - fica perto do Neon (AWS `sa-east-1`) e dos amigos;
    - a imagem da API é construída na própria instância, a partir do `git clone`, sem registry:
      o build é nativo em arm64, sem emulação. Todas as imagens usadas têm `linux/arm64`, e o
      `RUN node -e "require('bcrypt')"` do Dockerfile derruba o build se faltar o binário nativo
      para a arquitetura;
    - o CI também roda em arm64 (decisão 17), para o que sobe no GitHub ser o que sobe no servidor;
    - riscos conhecidos do plano gratuito, a registrar no guia: às vezes a região fica sem
      capacidade A1 (tentar de novo depois); a Oracle pode recuperar instâncias ociosas de contas
      gratuitas (manter backup e, se quiser tranquilidade, converter a conta para pay-as-you-go,
      que continua sem cobrar dentro dos limites gratuitos). O tráfego de saída gratuito é de
      10 TB por mês, muito mais do que ~11 pessoas gastam.
11. **Rede no VPS:**
    - LiveKit e Caddy rodam com `network_mode: host`. É o recomendado para o LiveKit, por causa
      da faixa de portas UDP.
    - A API fica na rede do Compose e publica só `127.0.0.1:4000`.
    - O LiveKit manda os webhooks para `http://127.0.0.1:4000/voice/webhook`.
    - A API fala com o LiveKit pela URL pública (`wss://voz.<domínio>`, que o `livekit.ts` já
      troca por `https`). Um `extra_hosts` aponta esse nome para o host, sem depender de
      *hairpin NAT* no provedor.
12. **Dois subdomínios no DuckDNS** *(respondida pelo usuário)*:
    - o usuário cria `<nome>.duckdns.org` (conta gratuita do DuckDNS) apontando para o IP público
      da instância. Todo subdomínio de um domínio DuckDNS resolve para o mesmo IP, sem registro
      extra;
    - `api.<nome>.duckdns.org` → API (REST e Socket.IO);
    - `voz.<nome>.duckdns.org` → sinalização do LiveKit.

    O Caddy tira os certificados do Let's Encrypt sozinho (desafio HTTP na porta 80, por isso 80
    e 443 abertas). O IP é reservado na Oracle, então o DuckDNS não precisa de atualização
    automática; se o IP mudar um dia, o guia diz como atualizar à mão.
13. **TURN:**
    - liga o TURN embutido do LiveKit em UDP 3478 e o ICE/TCP na porta 7881;
    - não liga o TURN/TLS na 443, que exigiria outro IP ou um proxy de camada 4 na frente do
      Caddy.

    Custo: quem estiver numa rede que só libera TCP 443 (empresa, alguns hotéis) entra na API
    mas fica sem áudio e vídeo. Para amigos em casa ou no 4G isso não deve acontecer.
14. **Chaves do LiveKit:**
    - o nome da chave é fixo, `discordia`, e não é segredo: ele fica versionado no
      `livekit.yaml`, que precisa dele no webhook;
    - o segredo vem do `.env` pela variável `LIVEKIT_KEYS`.

    Assim nenhum arquivo versionado tem segredo.
15. **Migração antes de subir.** Um serviço `migrate` de uso único roda
    `prisma migrate deploy` com a `DIRECT_URL`. Ele usa o estágio `build` da imagem, que tem a
    CLI do Prisma. A imagem final não tem CLI nem dependências de desenvolvimento.
16. **Backup** (o `postgres:18-alpine` do backup roda em arm64 sem mudança):
    - um serviço `backup` roda `pg_dump --format=custom` na `DIRECT_URL`;
    - o cron do host o dispara todo dia às 04:00;
    - os arquivos ficam em `deploy/backups/` por 14 dias.

    A cópia para fora do VPS é manual (checklist). Os avatares (volume `uploads`) não entram no
    `pg_dump`; o guia mostra como copiá-los.
17. **Verificação sem Docker local:**
    - `deploy/deploy.test.ts` (Vitest, roda no `npm test`) confere a coerência entre o Compose,
      o Caddyfile, o `livekit.yaml` e o `.env.example`, e que nada fixa `amd64`;
    - o workflow `docker.yml` constrói a imagem nos dois runners (`ubuntu-latest`, amd64, e
      `ubuntu-24.04-arm`, arm64) e sobe Postgres, migração, API, LiveKit e backup no **arm64**,
      a arquitetura do servidor. Os runners arm64 são gratuitos para repositório público.
18. **Logs com rotação** (`logging: driver: local`) em todos os serviços, para não lotar o disco
    do VPS em poucos meses.
19. **`COMPOSE_FILE` no `.env`** (`docker-compose.yml:docker-compose.prod.yml`). Em `deploy/`,
    um simples `docker compose ...` já usa os dois arquivos.
20. **A URL de produção vai dentro do instalador** *(resposta do usuário: "instalar, logar e
    usar")*. A release só sai com `MAIN_VITE_API_URL` = `https://api.<nome>.duckdns.org`
    (variável `DISCORDIA_API_URL` do repositório, conferida pelo `releaseEnvErrors`). O padrão do
    `loadConfig` do main passa a ser essa URL, e a URL do LiveKit vem da API (`fetchVoiceUrl`).
    O amigo não vê nem digita endereço; a tela de Configurações continua existindo só para quem
    quiser trocar. Não há Tailscale nem túnel: o servidor é público, com HTTPS.
21. **Deploy e release adiados** *(pedido do usuário)*. As Tasks 4 a 7 (publicação da release,
    imagem Docker, Compose de produção e guia, e a primeira release) só são executadas quando o
    usuário pedir. A conta da Oracle e o domínio DuckDNS não são urgentes. As Tasks 1 a 3 não
    dependem de servidor no ar.

## Review Focus

1. **"Reiniciar para atualizar" com a bandeja ativa.** O `close` do Plano 6 esconde a janela
   até alguém chamar `allowQuit()`. No `quitAndInstall`, o `close` vem antes do `before-quit`.
   - Esperado: o app fecha de verdade, instala em silêncio e abre de novo na versão nova, ainda
     logado e com a mesma configuração.
   - Testes na Task 2: `install calls quitAndInstall(true, true) only when an update is ready`
     e `install calls beforeInstall before quitAndInstall`.
   - Roteiro manual da Task 7, passos 4 e 5.
2. **Sem internet, repositório privado (404) ou limite da API do GitHub.**
   - Esperado: o app abre e funciona normalmente, sem nenhum erro na tela, e tenta de novo no
     próximo ciclo.
   - Teste na Task 2: `failed checks are logged and retried on the next tick`.
3. **Link de convite com o app fechado, aberto, escondido na bandeja ou deslogado.**
   - Esperado: a janela aparece e a pessoa entra no servidor (deslogada, logo depois do
     login).
   - Link malformado ou com argumentos extras: é ignorado.
   - Testes na Task 3: `keeps the invite until it is taken` e `inviteFromArgv ignores other
     arguments and bad codes`.
4. **Release gerada apontando para `localhost`, ou com a tag diferente da versão.**
   - Esperado: o workflow falha antes do electron-builder, com a mensagem em pt-BR.
   - Teste na Task 4: `releaseEnvErrors`.
5. **Imagens sem arm64, ou algo que assume x64 no servidor.**
   - Esperado: o build e a subida da pilha passam no runner arm64, e nenhum arquivo versionado
     fixa `amd64`.
   - Testes na Task 6: `nothing pins an x64 platform`; e o job `stack` do `docker.yml` em
     `ubuntu-24.04-arm`.
6. **`.env` de produção incompleto, ou a API atrás do proxy sem `TRUST_PROXY`.** Sem ele, o rate
   limit do login trataria todo mundo como o IP do Caddy. Outro caso: o webhook do LiveKit não
   chega à API.
   - Esperado: a configuração versionada impede esses erros.
   - Testes na Task 6: `deploy.test.ts`, além da subida da pilha no workflow `docker.yml`.
7. **App instalado que não alcança a produção sem configuração.** O amigo instala, entra e usa.
   - Esperado: o app empacotado já aponta para `https://api.<nome>.duckdns.org`, e o CORS da API
     aceita `app://discordia`.
   - Testes: Task 4, `releaseEnvErrors`; Task 6, `api runs in production behind the proxy`. Roteiro
     da Task 7, passo 2.

## Antes de executar (controller)

1. Este plano não precisa de `.env` novo para os subagentes. A Task 5 usa o
   `apps/server/.env` que já existe.
2. **Push:**
   - Os workflows (Tasks 4, 5 e 6) só rodam no GitHub.
   - Antes de dar push na branch para ver o `docker.yml` rodar, **pergunte ao usuário**.
   - A release (tag `v*`) é sempre do usuário, na Task 7.
3. **Deploy adiado.** Execute só as Tasks 1 a 3 agora. As Tasks 4, 5, 6 e 7 esperam o usuário
   pedir (ele faz ajustes pessoais antes). Ao retomar, o usuário precisa de: conta na Oracle Cloud
   (Free Tier, São Paulo), conta no DuckDNS e o domínio `<nome>.duckdns.org`, e o projeto de
   produção no Neon.
4. **O teste de dois PCs dos Planos 3 e 5 depende deste deploy.** O segundo PC do usuário está em
   outra casa, pela internet, então o eco e o áudio do sistema (Plano 5, passo 4) só rodam com a
   produção no ar.
5. Ordem:
   1. Task 1, Step 1 (dependências) antes de tudo, porque mexe no `package-lock.json`.
   2. Depois, dois trilhos em paralelo:
      - app: o resto da Task 1, depois as Tasks 2, 3 e 4 (em sequência: todas tocam
        `main/index.ts`, `ipc.ts` e o preload);
      - servidor: Tasks 5 e 6.
   3. Task 7 por último.
6. **Dependência do Plano 6** (bandeja e notificações). Antes das Tasks 1 e 2, confira se ele
   já está na branch (existe `apps/desktop/src/main/closeToTray.ts`?).
   - Se estiver:
     - a Task 2 passa `beforeInstall: () => closeToTray.allowQuit()` ao `createUpdater`;
     - a Task 1, Step 4, troca o ícone provisório da bandeja.
   - Se não estiver:
     - o `beforeInstall` fica de fora (o padrão não faz nada) e o Step 4 da Task 1 só gera os
       PNGs;
     - quem executar o Plano 6 depois precisa ligar o `allowQuit()` no `beforeInstall` do
       `createUpdater` e usar `trayIconPath()` em vez do `drawTrayIcon`. Avise o usuário disso
       no fim.
7. No Windows, a primeira execução do electron-builder baixa o NSIS e o `winCodeSign` para o
   cache. Se aparecer `Cannot create symbolic link` / `O cliente não tem o privilégio
   necessário`, ative o Modo de Desenvolvedor do Windows ou rode o terminal como administrador
   uma vez. Não desligue `signAndEditExecutable`: é ele que grava o ícone e a versão no `.exe`.

---

### Task 1: Dependências, ícone e instalador NSIS

**Files:**
- Create:
  - `apps/desktop/electron-builder.yml`;
  - `apps/desktop/build/icon.svg`, `apps/desktop/build/icon.png` (gerado e versionado);
  - `apps/desktop/resources/tray.png`, `tray@1.25x.png`, `tray@1.5x.png`, `tray@2x.png`
    (gerados e versionados);
  - `apps/desktop/scripts/render-icon.mjs`;
  - `apps/desktop/src/main/trayIconPath.ts`, `apps/desktop/src/main/trayIconPath.test.ts`.
- Modify: `apps/desktop/package.json`, `package.json` (raiz), `package-lock.json`
- Só com o Plano 6 na branch:
  - Modify: `apps/desktop/src/main/tray.ts`;
  - Delete: `apps/desktop/src/main/trayIcon.ts`, `apps/desktop/src/main/trayIcon.test.ts`.

**Interfaces:**
- Produces:
  - `npm run dist -w @discordia/desktop` → `apps/desktop/release/Discordia-Setup-<versão>.exe`
    (sem publicar);
  - `npm run icon -w @discordia/desktop` → regenera `build/icon.png` e os `resources/tray*.png`;
  - o caminho do ícone da bandeja:

```ts
// main/trayIconPath.ts
/** Empacotado: `<resourcesPath>/tray.png`. Em desenvolvimento: `<appPath>/resources/tray.png`. */
export function trayIconPath(p: { isPackaged: boolean; resourcesPath: string; appPath: string }): string;
```

  - `electron-builder.yml` com o bloco `publish`. A Task 2 precisa do `app-update.yml` que ele
    gera; a Task 3 acrescenta `protocols`.

`electron-builder.yml`:

| Chave | Valor |
|---|---|
| `appId` | `com.discordia.app` |
| `productName` | `Discordia` |
| `directories` | `output: release`, `buildResources: build` |
| `files` | `out/**/*`, `package.json` |
| `asar` | `true` |
| `extraResources` | `[{ from: resources, to: ., filter: ['tray*.png'] }]` |
| `npmRebuild` | `false` (não há módulo nativo no app) |
| `electronLanguages` | `[pt-BR, en-US]` |
| `electronFuses` | `runAsNode: false`, `enableNodeOptionsEnvironmentVariable: false`, `enableNodeCliInspectArguments: false`, `onlyLoadAppFromAsar: true` |
| `win` | `target: [{ target: nsis, arch: [x64] }]`, `icon: build/icon.png`, `artifactName: Discordia-Setup-${version}.${ext}` |
| `nsis` | `oneClick: true`, `perMachine: false`, `createDesktopShortcut: always`, `createStartMenuShortcut: true`, `shortcutName: Discordia`, `deleteAppDataOnUninstall: false` |
| `publish` | `provider: github`, `owner: oguguca`, `repo: discordia`, `releaseType: draft` |

- `package.json` do desktop:
  - Ganha `"author": "Discordia"`, que o NSIS usa como empresa.
  - Ganha os scripts `"dist": "electron-vite build && electron-builder --win nsis --x64 --publish never"`
    e `"icon": "node scripts/render-icon.mjs"`.
  - `dependencies` fica só com `electron-updater`. Tudo o que estava lá (`@discordia/shared`,
    React, LiveKit, zod etc.) vai para `devDependencies`, sem mudar as versões.
  - O `externalizeDeps.exclude` do `electron.vite.config.ts` continua como está (não atrapalha).
- Ícone:
  - SVG quadrado com cantos arredondados, fundo `#15121c` (`night-900`) e símbolo em
    `#f2c14e` (`marigold-400`): um balão de fala com ondas de som;
  - legível em 16 px;
  - o `render-icon.mjs` lê `build/icon.svg` e grava `build/icon.png` em 512×512 e os quatro
    `resources/tray*.png` (16, 20, 24 e 32 px).
- Se a versão instalada do electron-builder não tiver `electronFuses`, aplicar os mesmos fuses
  num hook `afterPack` com `@electron/fuses`.

- [ ] **Step 1: Dependências.**
  - Run `npm i -w @discordia/desktop electron-updater@<x>`.
  - Run `npm i -D -w @discordia/desktop electron-builder@<x> @resvg/resvg-js@<x>`.
  - Run `npm i -D yaml@<x>` (raiz).
  - Se o npm 12 pedir aprovação de script de instalação de algum deles, só acrescentar ao
    `allowScripts` da raiz se o build falhar sem ele.
  - Commit `chore: add packaging and update dependencies`.
- [ ] **Step 2:** Mover as dependências do desktop para `devDependencies`, como descrito acima.
  - Run `npm run build -w @discordia/desktop`.
  - Abrir `out/main/index.js`: não há `require` de pacote além de `electron` e dos módulos do
    Node (zod e o shared agora vão dentro do bundle). O `electron-updater` só aparece na
    Task 2.
  - Run `npm run dev -w @discordia/desktop`: o app abre e faz login como antes.
  - Commit `chore(desktop): keep only runtime dependencies in dependencies`.
- [ ] **Step 3:** Criar o SVG e o `render-icon.mjs`. Run `npm run icon -w @discordia/desktop`:
  - o `build/icon.png` tem 512×512;
  - os `resources/tray*.png` têm 16, 20, 24 e 32 px, e o de 16 px continua legível.

  Commit `feat(desktop): add app and tray icons`.
- [ ] **Step 4: Caminho do ícone da bandeja.**
  - Teste que falha (`trayIconPath.test.ts`):
    - `uses resourcesPath when packaged`: `{ isPackaged: true, resourcesPath: 'C:\\App\\resources',
      appPath: 'x' }` → `join('C:\\App\\resources', 'tray.png')`;
    - `uses the app folder in development`: `{ isPackaged: false, resourcesPath: 'x', appPath:
      'C:\\dev\\apps\\desktop' }` → `join('C:\\dev\\apps\\desktop', 'resources', 'tray.png')`.
  - Run `npx vitest run apps/desktop` → FAIL. Implementar. Run de novo → PASS.
  - Se o Plano 6 estiver na branch:
    - no `tray.ts`, trocar a imagem montada com o `drawTrayIcon` por
      `nativeImage.createFromPath(trayIconPath({ isPackaged: app.isPackaged, resourcesPath:
      process.resourcesPath, appPath: app.getAppPath() }))`;
    - apagar o `trayIcon.ts` e o `trayIcon.test.ts`;
    - em `npm run dev`, o ícone novo aparece na bandeja, nítido em 100% e 150% de escala.
  - Run `npx vitest run apps/desktop && npm run typecheck && npm run lint` → PASS.
  - Commit `feat(desktop): use the generated tray icon`.
- [ ] **Step 5:** Criar o `electron-builder.yml` e o script `dist`.
  - Run `npm run dist -w @discordia/desktop` → gera `release/Discordia-Setup-0.1.0.exe`.
  - Run `npx @electron/asar list apps/desktop/release/win-unpacked/resources/app.asar`:
    - tem `\out\main\index.js` e `\package.json`;
    - **não** tem `\node_modules\react`.
  - Run `npx @electron/fuses read --app apps/desktop/release/win-unpacked/Discordia.exe`:
    `RunAsNode` está desligado.
  - Conferir que `release/win-unpacked/resources/app-update.yml` existe com `owner: oguguca`.
  - Conferir que `release/win-unpacked/resources/` tem os quatro `tray*.png`.
- [ ] **Step 6: Verificação manual** contra a API e o LiveKit locais. O build sem
  `MAIN_VITE_API_URL` aponta para `http://localhost:4000`, e o `CORS_ORIGINS` de
  desenvolvimento já inclui `app://discordia`.
  1. Executar o instalador:
     - o SmartScreen aparece ("Mais informações" → "Executar assim mesmo");
     - instala sem pedir administrador.
  2. Atalhos "Discordia" no menu Iniciar e na área de trabalho, com o ícone novo.
  3. O app abre pelo `app://` (dentro do `asar`):
     - login com "lembrar de mim", trocar de canal, mandar mensagem, entrar em voz;
     - o DevTools fica fechado e não há erro de CSP no log.
  4. Fechar e abrir de novo: continua logado.
  5. Desinstalar por "Adicionar ou remover programas":
     - os atalhos somem;
     - `%APPDATA%\Discordia` continua lá.
- [ ] **Step 7:** Commit `build(desktop): add NSIS installer`.

---

### Task 2: Atualização automática

**Files:**
- Create:
  - `apps/desktop/src/main/updater.ts`, `apps/desktop/src/main/updater.test.ts`;
  - `apps/desktop/src/renderer/src/features/updater/useUpdateStatus.ts`;
  - `apps/desktop/src/renderer/src/features/updater/UpdateNotice.tsx`.
- Modify:
  - `apps/desktop/src/common/ipc.ts`, `apps/desktop/src/preload/index.ts`;
  - `apps/desktop/src/main/ipc.ts`, `apps/desktop/src/main/index.ts`;
  - `apps/desktop/src/renderer/src/main.tsx`, `apps/desktop/src/renderer/src/pages/SettingsPage.tsx`.

**Interfaces:**
- Consumes: Task 1 (`electron-updater`, `app-update.yml` no build).
- Produces:

```ts
// common/ipc.ts
export type UpdateStatus = { state: 'idle' } | { state: 'ready'; version: string };
// DiscordiaApi ganha:
updater: {
  getStatus(): Promise<UpdateStatus>;
  /** Versão instalada (app.getVersion()). */
  getVersion(): Promise<string>;
  /** Fecha, instala a atualização baixada e abre de novo. Sem atualização pronta: não faz nada. */
  install(): Promise<void>;
  /** Devolve a função que cancela a inscrição. */
  onStatus(listener: (status: UpdateStatus) => void): () => void;
};
// IpcChannel ganha:
//   updaterGetStatus 'updater:get-status', updaterGetVersion 'updater:get-version',
//   updaterInstall 'updater:install', updaterStatus 'updater:status' (main → renderer)

// main/updater.ts
export const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
/** O pedaço do `autoUpdater` do electron-updater que usamos (os testes passam um falso). */
export interface UpdaterBackend {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  checkForUpdates(): Promise<unknown>;
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean): void;
  on(event: 'update-downloaded', listener: (info: { version: string }) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
}
export interface Updater {
  start(): void; // verifica já e agenda a cada UPDATE_CHECK_INTERVAL_MS
  stop(): void;
  getStatus(): UpdateStatus;
  install(): void;
}
export function createUpdater(deps: {
  backend: UpdaterBackend;
  enabled: boolean; // app.isPackaged
  onStatus(status: UpdateStatus): void;
  /** Chamado logo antes do quitAndInstall; com o Plano 6, `() => closeToTray.allowQuit()`. Padrão: não faz nada. */
  beforeInstall?(): void;
  log?(message: string, error?: unknown): void; // padrão: console.error
}): Updater;

// renderer
export function useUpdateStatus(): UpdateStatus; // getStatus() ao montar + onStatus
export function UpdateNotice(): JSX.Element | null;
```

- `createUpdater`:
  - liga `autoDownload` e `autoInstallOnAppQuit` no backend;
  - ouve `update-downloaded` (status `ready`) e `error` (só log).
- Com `enabled: false`, `start` não faz nada e o status fica `idle`.
- Toda chamada a `checkForUpdates` tem `.catch` com log. Nenhuma rejeição escapa.
- `install`: só com status `ready`. Chama `beforeInstall()` e depois `quitAndInstall(true, true)`
  (instala em silêncio e abre o app de novo).
- `index.ts`:
  - depois de criar a janela: `createUpdater({ backend: autoUpdater, enabled: app.isPackaged,
    onStatus: (s) => mainWindow?.webContents.send(IpcChannel.updaterStatus, s) })` e `start()`;
  - com o Plano 6 na branch, passa também `beforeInstall: () => closeToTray.allowQuit()` (veja
    "Antes de executar", item 6);
  - no `will-quit`: `stop()`.
- Os handlers novos do `ipc.ts` validam o remetente com `assertTrusted`, como os outros.
- `UpdateNotice`:
  - renderizado no `main.tsx`, ao lado do `RouterProvider` (aparece em qualquer tela, inclusive
    no login);
  - cartão fixo no canto inferior direito, com `role="status"`;
  - texto `'A versão {version} do Discordia está pronta.'`;
  - botões "Reiniciar para atualizar" (chama `install`) e "Depois";
  - "Depois" esconde o aviso até chegar uma versão diferente.
- `SettingsPage`: rodapé discreto `'Discordia {versão}'` com `getVersion()`.

- [ ] **Step 1: Testes que falham** (`updater.test.ts`, com um backend falso que é um
  `EventEmitter` e `vi.useFakeTimers()`):
  - `does nothing when disabled`: `start()` não chama `checkForUpdates`, e o status fica
    `{ state: 'idle' }`.
  - `downloads in the background and installs on quit`: `autoDownload` e `autoInstallOnAppQuit`
    = `true`.
  - `checks on start and every 4 hours`:
    - 1 chamada após `start()`;
    - 2 após avançar `UPDATE_CHECK_INTERVAL_MS`;
    - continua 2 após `stop()` e mais um intervalo.
  - `reports ready after update-downloaded`: emitir `{ version: '0.1.1' }` → `onStatus` recebe
    `{ state: 'ready', version: '0.1.1' }`, e `getStatus()` devolve o mesmo.
  - `failed checks are logged and retried on the next tick`:
    - `checkForUpdates` rejeita → `log` é chamado e o status fica `idle`;
    - um evento `error` → só `log`;
    - após um intervalo, chama `checkForUpdates` de novo.
  - `install calls quitAndInstall(true, true) only when an update is ready`: antes do
    `update-downloaded`, nenhuma chamada; depois, exatamente `(true, true)`.
  - `install calls beforeInstall before quitAndInstall`: a ordem registrada é `['beforeInstall',
    'quitAndInstall']`; sem `beforeInstall` nas deps, `install` funciona do mesmo jeito.
- [ ] **Step 2:** Run `npx vitest run apps/desktop` → FAIL.
- [ ] **Step 3:** Implementar o `updater.ts` e ligar no `index.ts`, no `ipc.ts`, no
  `common/ipc.ts` e no preload.
- [ ] **Step 4:** Run `npx vitest run apps/desktop && npm run typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(desktop): check for updates and install on restart`.
- [ ] **Step 6:** Implementar o `useUpdateStatus`, o `UpdateNotice` e o rodapé da
  `SettingsPage`.
  - Run `npm run lint && npm run typecheck` → verde.
  - Em `npm run dev`, a tela de configurações mostra `Discordia 0.1.0` e nenhum aviso aparece.
  - O fluxo real de atualização é testado na Task 7.
- [ ] **Step 7:** Commit `feat(desktop): offer restart to update`.

---

### Task 3: Link de convite `discordia://`

**Files:**
- Create:
  - `packages/shared/src/inviteCode.ts`, `packages/shared/src/inviteCode.test.ts` (movidos do
    renderer);
  - `apps/desktop/src/main/deepLink.ts`, `apps/desktop/src/main/deepLink.test.ts`;
  - `apps/desktop/src/renderer/src/features/servers/useInviteDeepLink.ts`.
- Modify:
  - `packages/shared/src/index.ts`, `apps/desktop/electron-builder.yml`;
  - `apps/desktop/src/common/ipc.ts`, `apps/desktop/src/preload/index.ts`;
  - `apps/desktop/src/main/ipc.ts`, `apps/desktop/src/main/index.ts`;
  - `apps/desktop/src/renderer/src/router.tsx`;
  - `features/servers/InvitePage.tsx`, `features/servers/JoinServerDialog.tsx` (só o import).
- Delete: `features/servers/parseInviteCode.ts`, `features/servers/parseInviteCode.test.ts`

**Interfaces:**
- Consumes: Task 1 (`electron-builder.yml`); `INVITE_CODE_ALPHABET` e `INVITE_CODE_LENGTH` do
  shared.
- Produces:

```ts
// packages/shared/src/inviteCode.ts (mesmo comportamento e mesmos testes de hoje)
export function parseInviteCode(input: string): string | null;

// main/deepLink.ts
export const INVITE_PROTOCOL = 'discordia';
/** Só olha argumentos que começam com `discordia://` (sem diferenciar maiúsculas). */
export function inviteFromArgv(argv: readonly string[]): string | null;
export function createDeepLinks(deps: { notify(): void }): {
  handleArgv(argv: readonly string[]): void; // guarda o convite e chama notify()
  take(): string | null; // devolve e limpa
};

// common/ipc.ts — DiscordiaApi ganha:
deepLink: {
  takeInvite(): Promise<string | null>;
  /** Avisa que há convite pendente; devolve a função que cancela a inscrição. */
  onInvite(listener: () => void): () => void;
};
// IpcChannel ganha: deepLinkTakeInvite 'deep-link:take-invite', deepLinkInvite 'deep-link:invite' (main → renderer)

// renderer
export function useInviteDeepLink(): void;
```

- `electron-builder.yml` ganha `protocols: [{ name: Discordia, schemes: [discordia] }]`.
- `index.ts`:
  - no `start()`, antes da janela: `deepLinks.handleArgv(process.argv)`;
  - no `second-instance`, o handler passa a usar `(event, argv)` e chama
    `deepLinks.handleArgv(argv)` antes de mostrar e focar a janela (como já faz, ou com o
    `showWindow` do Plano 6, se ele estiver na branch);
  - `notify` → `mainWindow?.webContents.send(IpcChannel.deepLinkInvite)`.
- O link chega só como sinal. O código atravessa o IPC só no `takeInvite`, que valida o
  remetente.
- `router.tsx`: um elemento de layout novo, `InviteDeepLinkRoute` (chama `useInviteDeepLink()`
  e renderiza `<Outlet />`), entre o `SessionGate need="authenticated"` e o `AppLayout`.
- `useInviteDeepLink`: ao montar e a cada `onInvite`, chama `takeInvite()`. Se vier um código,
  faz `navigate('/invite/' + code)`.
- Deslogado, ninguém consome o convite. Ele espera no main até o login montar a rota.

- [ ] **Step 1:** Mover o `parseInviteCode` e o teste dele para o shared, sem mudar o
  comportamento, e trocar os imports no renderer.
  - Run `npx vitest run packages/shared apps/desktop && npm run typecheck` → PASS.
  - Commit `refactor: move parseInviteCode to shared`.
- [ ] **Step 2: Testes que falham** (`deepLink.test.ts`):
  - `inviteFromArgv reads the invite link`:
    - `['C:\\Discordia\\Discordia.exe', 'discordia://invite/abcd2345']` → `'ABCD2345'`;
    - `['x.exe', 'DISCORDIA://INVITE/ABCD2345/']` → `'ABCD2345'`.
  - `inviteFromArgv ignores other arguments and bad codes`, todos → `null`:
    - `['x.exe']`;
    - `['x.exe', 'ABCD2345']`;
    - `['x.exe', 'discordia://invite/']`;
    - `['x.exe', 'discordia://invite/ABCD2345?x=1']`;
    - `['x.exe', '--foo=discordia://invite/ABCD2345']`;
    - `['x.exe', 'discordia://outra/ABCD2345']`.
  - `keeps the invite until it is taken`: `handleArgv` com link → `notify` 1 vez; `take()` →
    `'ABCD2345'`; `take()` de novo → `null`.
  - `a newer link replaces the pending one`.
  - `ignores argv without a link`: `notify` não é chamado.
- [ ] **Step 3:** Run `npx vitest run apps/desktop` → FAIL.
- [ ] **Step 4:** Implementar `deepLink.ts`, o IPC, o preload, o `index.ts`, o hook e a rota.
- [ ] **Step 5:** Run `npx vitest run apps/desktop && npm run lint && npm run typecheck` → PASS.
- [ ] **Step 6:** Commit `feat(desktop): open discordia:// invite links`.
- [ ] **Step 7: Verificação manual** com `npm run dist` instalado, a API local e um convite de
  verdade:
  1. Run `reg query HKCU\Software\Classes\discordia /s`: o comando aponta para o
     `Discordia.exe` com `"%1"`.
     - Se a chave não existir (a versão do electron-builder não registrou no NSIS), chamar
       `app.setAsDefaultProtocolClient('discordia')` quando `app.isPackaged`.
     - Nesse caso, criar `build/installer.nsh` com um `customUnInstall` que faz
       `DeleteRegKey HKCU "Software\Classes\discordia"`.
  2. Win+R `discordia://invite/<código>`, em três situações:
     - com o app fechado: abre e entra no servidor;
     - com o app aberto: entra no servidor;
     - com a janela minimizada (ou escondida na bandeja, se o Plano 6 já existir): a janela
       volta e entra no servidor.
  3. Deslogado: o app abre no login. Depois de entrar, cai direto no servidor do convite.
  4. `discordia://invite/XXXX`: o app abre sem erro, na tela normal.
  5. Commit `build(desktop): register the discordia protocol` se o Step 7.1 precisou de
     mudança.

---

### Task 4: Publicação da release

> **Executar só quando o usuário pedir** (deploy e release adiados, decisão 21).

**Files:**
- Create:
  - `apps/desktop/scripts/releaseEnv.mjs`, `apps/desktop/scripts/releaseEnv.test.mjs`;
  - `.github/workflows/release.yml`.
- Modify: `apps/desktop/package.json` (script `release`), `apps/desktop/vitest.config.ts`
  (`include` ganha `'scripts/**/*.test.mjs'`)

**Interfaces:**
- Consumes: Task 1 (`electron-builder.yml` com `publish`).
- Produces:

```js
// releaseEnv.mjs
/**
 * @param {{ apiUrl?: string, version: string, refType?: string, refName?: string }} input
 * @returns {string[]} mensagens de erro; vazio = pode publicar
 */
export function releaseEnvErrors(input);
// Rodado direto (`node scripts/releaseEnv.mjs`), lê:
//   MAIN_VITE_API_URL, GITHUB_REF_TYPE, GITHUB_REF_NAME e a versão do package.json;
// imprime os erros e sai com código 1 se houver algum.
```

- A URL esperada é a de produção (`https://api.<nome>.duckdns.org`): o instalador sai com ela
  embutida e o amigo não configura nada (decisão 20).
- Mensagens (exatas):
  - sem URL: `'Defina MAIN_VITE_API_URL com a URL https da API de produção.'`;
  - URL que não é `https:`, ou com host `localhost` ou `127.0.0.1`: `'MAIN_VITE_API_URL
    precisa ser https e não pode apontar para localhost.'`;
  - `refType === 'tag'` e `refName !== 'v' + version`: `'A tag <refName> não bate com a versão
    <version> do apps/desktop/package.json.'`.
- Script: `"release": "node scripts/releaseEnv.mjs && electron-vite build && electron-builder
  --win nsis --x64 --publish always"`. O `GH_TOKEN` vem do ambiente.
- `release.yml`:
  - Gatilho: `push` de tags `v*`. `permissions: contents: write`. `runs-on: windows-latest`.
  - Passos:
    1. checkout;
    2. `actions/setup-node` com Node 26 e cache do npm;
    3. `npm i -g npm@12`;
    4. `npm ci`;
    5. `npm run db:generate -w @discordia/server` (o typecheck do servidor precisa do client);
    6. `npm run check`;
    7. `npx vitest run --project desktop --project deploy --project <nome do projeto do
       shared>`. O nome do shared aparece em `npx vitest list`. Os testes do servidor ficam de
       fora: dependem do Neon de desenvolvimento.
    8. `npm run release -w @discordia/desktop`, com `MAIN_VITE_API_URL: ${{
       vars.DISCORDIA_API_URL }}` e `GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}`.
  - O projeto `deploy` só existe depois da Task 6. Se esta task rodar antes, tirar
    `--project deploy` e acrescentar na Task 6.

- [ ] **Step 1: Testes que falham** (`releaseEnv.test.mjs`):
  - `accepts an https API and a matching tag`: `{ apiUrl: 'https://api.exemplo.com', version:
    '0.2.0', refType: 'tag', refName: 'v0.2.0' }` → `[]`.
  - `rejects a missing, http or localhost API URL`: `undefined`, `'http://api.exemplo.com'`,
    `'https://localhost:4000'` e `'https://127.0.0.1'` → cada um, exatamente a mensagem
    correspondente.
  - `rejects a tag that differs from the version`: `refName: 'v0.2.1'`, `version: '0.2.0'` →
    a mensagem da tag.
  - `ignores the tag outside a tag build`: `refType: undefined` → `[]`.
- [ ] **Step 2:** Run `npx vitest run apps/desktop` → FAIL.
- [ ] **Step 3:** Implementar o `releaseEnv.mjs`, o script `release` e o `release.yml`.
- [ ] **Step 4:** Run `npx vitest run apps/desktop && npm run lint` → PASS.
  - Run `node apps/desktop/scripts/releaseEnv.mjs` sem a variável: imprime a primeira mensagem
    e sai com código 1.
- [ ] **Step 5:** Commit `ci: publish the Windows installer from version tags`.

---

### Task 5: Imagem Docker da API

> **Executar só quando o usuário pedir** (deploy e release adiados, decisão 21).

**Files:**
- Create: `apps/server/Dockerfile`, `.dockerignore` (raiz), `.github/workflows/docker.yml`
- Modify: `apps/server/package.json` ou a chamada do `tsup`, só se o Step 1 mostrar que o build
  de produção não roda

**Interfaces:**
- Consumes: o `build` (`tsup`) e o `start` que já existem na API.
- Produces:
  - imagem com dois estágios nomeados, `build` e `runtime`, e contexto de build na raiz do
    repositório;
  - `runtime`: `WORKDIR /app/apps/server`, usuário `node`, porta 4000, uploads em
    `/data/uploads`, `CMD ["node", "dist/index.js"]`;
  - `build`: tem a CLI do Prisma e as migrações; a Task 6 o usa no serviço `migrate`.

Dockerfile:

| Estágio | Passos |
|---|---|
| `build` (`node:26-trixie-slim`, multi-arch: no servidor é `linux/arm64`) | 1. `WORKDIR /app`; copia `package.json`, `package-lock.json` e o `package.json` de `apps/server`, `packages/shared` e `apps/desktop` (o lockfile cita os três workspaces). 2. `npm ci -w @discordia/server --ignore-scripts`. 3. Copia `packages/shared` e `apps/server`. 4. `npx prisma generate` em `apps/server`. 5. `npm run build -w @discordia/server`. |
| `runtime` (`node:26-trixie-slim`) | 1. `ENV NODE_ENV=production`; copia os mesmos `package.json` e o lockfile. 2. `npm ci -w @discordia/server --omit=dev --ignore-scripts && npm cache clean --force`. 3. `RUN node -e "require('bcrypt')"`: o build falha se não houver binário do bcrypt para a arquitetura. 4. Copia o `apps/server/dist` do estágio `build`. 5. Cria `/data/uploads` com dono `node`. 6. `USER node`, `WORKDIR /app/apps/server`, `EXPOSE 4000`. 7. `HEALTHCHECK` com `node -e` que faz `fetch('http://127.0.0.1:4000/health')` e sai com 1 se não for `ok`. |

- `.dockerignore`:
  - `**/node_modules`, `**/dist`, `**/out`, `**/release`, `**/.env`, `.git`;
  - `tools`, `docs`, `spikes`, `deploy/backups`;
  - `apps/desktop/src`, `apps/desktop/build`;
  - `apps/server/uploads`, `apps/server/src/generated`.
- `docker.yml` (nesta task):
  - Gatilhos: `push` e `pull_request` que mexem em `apps/server/**`, `packages/shared/**`,
    `deploy/**`, `package-lock.json` ou no próprio workflow, mais `workflow_dispatch`.
  - Job `build`, em matriz `runs-on: [ubuntu-latest, ubuntu-24.04-arm]` (amd64 e arm64): `docker
    build -f apps/server/Dockerfile --target runtime -t discordia-api .`. O Dockerfile não usa
    `--platform`: cada runner constrói a sua arquitetura, e a instância da Oracle (arm64) também.

- [ ] **Step 1: O build de produção roda neste PC** (sem Docker).
  - Run `npm run build -w @discordia/server`.
  - Em `apps/server`, run `node --env-file=.env dist/index.js` → `Discordia API ouvindo em
    http://localhost:4000`.
  - `curl http://localhost:4000/health` → `{"ok":true}`.
  - Se falhar, o problema é do bundle (por exemplo, arquivos do client gerado do Prisma).
    Corrigir no `tsup` e commitar `fix(server): make the production build start`.
- [ ] **Step 2:** Escrever o `Dockerfile`, o `.dockerignore` e o `docker.yml`. Run `npm run
  format:check` → verde.
- [ ] **Step 3:** Commit `build(server): add production Docker image`.
- [ ] **Step 4:** Depois do push (com o OK do usuário), os dois jobs (amd64 e arm64) do
  `docker.yml` ficam verdes no GitHub. Se falhar, corrigir e fazer um commit `fix(server): ...` por causa.

---

### Task 6: Compose de produção, Caddy, LiveKit e backup

> **Executar só quando o usuário pedir** (deploy e release adiados, decisão 21).

**Files:**
- Create:
  - `deploy/docker-compose.yml`, `deploy/docker-compose.prod.yml`;
  - `deploy/Caddyfile`, `deploy/livekit.yaml`, `deploy/.env.example`;
  - `deploy/vitest.config.ts`, `deploy/deploy.test.ts`.
- Modify: `vitest.config.ts` (raiz: `projects` ganha `'deploy'`), `.gitignore`
  (`deploy/backups/`), `.github/workflows/docker.yml`

**Interfaces:**
- Consumes: Task 5 (estágios `build` e `runtime`); `livekit-server` em `tools/` para conferir o
  `livekit.yaml`.
- Produces: em `deploy/`, com um `.env` preenchido:
  - `docker compose run --rm migrate`;
  - `docker compose up -d`;
  - `docker compose run --rm backup`.

`deploy/.env.example` (comentários em pt-BR explicando cada linha; segredos vazios):

| Variável | Exemplo/valor |
|---|---|
| `COMPOSE_FILE` | `docker-compose.yml:docker-compose.prod.yml` |
| `API_DOMAIN` | `api.exemplo.duckdns.org` |
| `LIVEKIT_DOMAIN` | `voz.exemplo.duckdns.org` |
| `ACME_EMAIL` | vazio (e-mail para o Let's Encrypt) |
| `DATABASE_URL` | vazio (Neon, branch principal, *pooled*) |
| `DIRECT_URL` | vazio (Neon, branch principal, direta) |
| `JWT_SECRET` | vazio (com o comando para gerar, como no `apps/server/.env.example`) |
| `LIVEKIT_API_SECRET` | vazio (48 bytes aleatórios, mesmo comando) |
| `POSTGRES_PASSWORD` | vazio (só para quem usar o Postgres opcional) |

`deploy/docker-compose.yml` (`name: discordia`):

| Serviço | Configuração |
|---|---|
| `livekit` | `livekit/livekit-server:v1.13.11`, `network_mode: host`, `command: --config /etc/livekit.yaml`, volume `./livekit.yaml:/etc/livekit.yaml:ro`, `environment: LIVEKIT_KEYS: "discordia: ${LIVEKIT_API_SECRET}"`, `restart: unless-stopped` |
| `postgres` | `profiles: [postgres]`, `postgres:18-alpine`, `POSTGRES_USER`/`POSTGRES_DB` = `discordia`, `POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}`, volume `pgdata:/var/lib/postgresql`, healthcheck `pg_isready -U discordia`, sem porta publicada, `restart: unless-stopped` |

`deploy/docker-compose.prod.yml` (`name: discordia`):

| Serviço | Configuração |
|---|---|
| `api` | `build: { context: .., dockerfile: apps/server/Dockerfile, target: runtime }`. `ports: ["127.0.0.1:4000:4000"]`. Volume `uploads:/data/uploads`. `extra_hosts: ["${LIVEKIT_DOMAIN}:host-gateway"]`. `restart: unless-stopped`. `environment` na tabela abaixo. |
| `caddy` | `caddy:2-alpine` (tag exata fixada), `network_mode: host`, volumes `./Caddyfile:/etc/caddy/Caddyfile:ro`, `caddy_data:/data`, `caddy_config:/config`, `environment`: `API_DOMAIN`, `LIVEKIT_DOMAIN`, `ACME_EMAIL`, `restart: unless-stopped` |
| `migrate` | `profiles: [tools]`, mesmo `build` com `target: build`, `working_dir: /app/apps/server`, `environment: DIRECT_URL: ${DIRECT_URL}`, `command: ["npx", "prisma", "migrate", "deploy"]` |
| `backup` | `profiles: [tools]`, `postgres:18-alpine`, `environment: DIRECT_URL: ${DIRECT_URL}`, volume `./backups:/backups`, `entrypoint` em `sh -c`: `pg_dump --format=custom --no-owner "$$DIRECT_URL" -f /backups/discordia-$$(date +%Y%m%d-%H%M).dump` e, se der certo, `find /backups -name '*.dump' -mtime +14 -delete` |

`environment` da `api`:

| Variável | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `"4000"` |
| `DATABASE_URL` | `${DATABASE_URL}` |
| `JWT_SECRET` | `${JWT_SECRET}` |
| `CORS_ORIGINS` | `app://discordia` |
| `PUBLIC_URL` | `https://${API_DOMAIN}` |
| `UPLOADS_DIR` | `/data/uploads` |
| `TRUST_PROXY` | `"true"` |
| `LIVEKIT_URL` | `wss://${LIVEKIT_DOMAIN}` |
| `LIVEKIT_API_KEY` | `discordia` |
| `LIVEKIT_API_SECRET` | `${LIVEKIT_API_SECRET}` |

- Todos os serviços que ficam de pé usam o mesmo bloco de log (âncora `x-logging`): `driver:
  local`, `max-size: 10m`, `max-file: "3"`.
- `deploy/Caddyfile` (completo):

```
{
	email {$ACME_EMAIL}
}

{$API_DOMAIN} {
	reverse_proxy 127.0.0.1:4000
}

{$LIVEKIT_DOMAIN} {
	reverse_proxy 127.0.0.1:7880
}
```

- `deploy/livekit.yaml`, sem chaves:
  - `port: 7880`;
  - `rtc`: `tcp_port: 7881`, `port_range_start: 50000`, `port_range_end: 60000`,
    `use_external_ip: true`;
  - `turn`: `enabled: true`, `udp_port: 3478`;
  - `webhook`: `api_key: discordia`, `urls: [http://127.0.0.1:4000/voice/webhook]`;
  - `logging.level: info`.
- `deploy/vitest.config.ts`: `name: 'deploy'`, `environment: 'node'`, `include:
  ['*.test.ts']`.

- [ ] **Step 1: Testes que falham** (`deploy.test.ts`, lendo os arquivos com `yaml` e
  `node:fs`):
  - `every variable used by compose and Caddy is in .env.example`:
    - junta os `${VAR}` dos dois Compose (ignorando `$$`) e os `{$VAR}` do Caddyfile;
    - cada um é uma chave do `.env.example`.
  - `.env.example keeps secrets empty`: `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`,
    `LIVEKIT_API_SECRET` e `POSTGRES_PASSWORD` existem e estão vazios.
  - `api runs in production behind the proxy`:
    - o `environment` da `api` tem `NODE_ENV: production`, `TRUST_PROXY: 'true'`,
      `CORS_ORIGINS: 'app://discordia'` e `UPLOADS_DIR: '/data/uploads'`;
    - `ports` = `['127.0.0.1:4000:4000']`.
  - `LiveKit webhooks reach the API with the shared key name`:
    - `webhook.urls` = `['http://127.0.0.1:4000/voice/webhook']`;
    - `webhook.api_key` = `'discordia'`;
    - o `LIVEKIT_API_KEY` da `api` = `'discordia'`;
    - o `LIVEKIT_KEYS` do `livekit` começa com `'discordia: '`;
    - o `livekit.yaml` não tem a chave `keys`.
  - `migrate runs prisma migrate deploy from the build stage`: `target: build` e o comando.
  - `nothing pins an x64 platform`: nenhum serviço dos dois Compose tem `platform:`, e o
    `Dockerfile` e os workflows não têm `--platform`, `linux/amd64` nem `x86_64` (o servidor é
    arm64).
  - `images are tagged exactly`: nenhuma imagem usa `latest` nem só a tag major
    (`caddy:2-alpine` deve virar a tag exata, decisão de "Tech Stack").
- [ ] **Step 2:** Run `npx vitest run --project deploy` → FAIL (arquivos ausentes).
- [ ] **Step 3:** Escrever os arquivos de `deploy/`, o projeto na raiz do Vitest e o
  `.gitignore`.
- [ ] **Step 4:** Run `npx vitest run --project deploy && npm run format:check && npm run lint`
  → PASS.
- [ ] **Step 5: Conferir o `livekit.yaml` com o binário local** (o mesmo da imagem):
  - Em Git Bash: `LIVEKIT_KEYS="discordia: $(node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))")" tools/livekit-server.exe --config deploy/livekit.yaml`.
  - O servidor sobe, e `curl http://localhost:7880` → `OK`.
  - Se ele recusar o `turn` sem domínio ou certificado: tentar o que a mensagem pedir e for
    possível sem segredo.
  - Se não der, usar `turn.enabled: false` e registrar no guia que só o ICE/TCP 7881 cobre
    redes sem UDP.
  - Conferir também em `tools/livekit-server.exe --help` que a variável é mesmo `LIVEKIT_KEYS`.
- [ ] **Step 6:** Commit `feat(deploy): add production compose, Caddy and LiveKit config`.
- [ ] **Step 7:** Acrescentar ao `docker.yml` um job `stack` em **`ubuntu-24.04-arm`** (a mesma
  arquitetura do servidor da Oracle), que roda em `deploy/`:
  1. Gerar um `.env` a partir do `.env.example`:
     - `POSTGRES_PASSWORD=ci-password`;
     - `DATABASE_URL` e `DIRECT_URL` = `postgresql://discordia:ci-password@postgres:5432/discordia`;
     - `JWT_SECRET` e `LIVEKIT_API_SECRET` aleatórios;
     - domínios `api.example.duckdns.org` e `voz.example.duckdns.org`.
  2. `docker compose config -q`.
  3. `docker compose --profile postgres up -d --wait postgres`.
  4. `docker compose run --rm migrate` → sai com 0.
  5. `docker compose up -d --wait api livekit`. O Caddy fica de fora: tentaria o Let's
     Encrypt. Se uma imagem não tiver `linux/arm64`, o `pull` falha aqui, e isso é o que o job
     deve pegar.
  6. `curl -fsS --retry 15 --retry-connrefused --retry-delay 2 http://127.0.0.1:4000/health` →
     `{"ok":true}`.
  7. `curl -fsS --retry 15 --retry-connrefused --retry-delay 2 http://127.0.0.1:7880` → `OK`.
  8. `docker compose run --rm backup` e depois `ls backups/*.dump` → um arquivo.
  9. Se algo falhar: `docker compose logs`. Sempre: `docker compose down -v`.
- [ ] **Step 8:** Commit `ci: smoke-test the production stack`. Depois do push (com o OK do
  usuário), os dois jobs do `docker.yml` ficam verdes.

---

### Task 7: Guia de deploy, roteiro de testes e primeira release

> **Executar só quando o usuário pedir** (deploy e release adiados, decisão 21).

**Files:**
- Create: `docs/deploy.md`, `docs/testes/instalador.md`
- Modify: `README.md`

**Interfaces:**
- Consumes: todas as tasks anteriores.
- Produces: o guia que o usuário segue, e o roteiro manual do instalador e da atualização.

`docs/deploy.md` (pt-BR, curto, comandos copiáveis), nesta ordem:

1. **Visão geral:**
   - diagrama ASCII: amigos → `api.<nome>.duckdns.org` e `voz.<nome>.duckdns.org` (Caddy) → API e
     LiveKit na instância Oracle (ARM64) → Neon;
   - tabela de portas do firewall:
     - TCP: 80, 443 e 7881;
     - UDP: 443 (opcional, HTTP/3), 3478 e 50000–60000;
   - não abrir 4000 nem 7880.
2. **Checklist do usuário (manual)**, cada item com uma caixa `- [ ]`:
   - **Oracle Cloud Free Tier:** conta criada; instância `VM.Standard.A1.Flex` (Ampere A1, ARM64,
     2 OCPU e 12 GB), Ubuntu 24.04, região São Paulo, **IP público reservado**. Se a região estiver
     sem capacidade A1, tentar de novo mais tarde. Avisar sobre a possível recuperação de
     instâncias ociosas (manter backups; a conta pay-as-you-go segue sem cobrança dentro do
     gratuito);
   - **DuckDNS:** conta criada e o domínio `<nome>.duckdns.org` apontando para o IP reservado.
     `api.<nome>.duckdns.org` e `voz.<nome>.duckdns.org` resolvem para o mesmo IP sozinhos
     (conferir com `nslookup`);
   - firewall: a *security list* da Oracle **e** o `iptables` da instância (a imagem Ubuntu da
     Oracle bloqueia quase tudo por padrão) com as portas da tabela;
   - avisar que 1080p60 a ~8 Mbps por espectador consome banda de saída (o gratuito é 10 TB/mês);
   - Neon: projeto de produção em São Paulo, strings *pooled* e direta do branch principal;
   - e-mail para o Let's Encrypt;
   - GitHub:
     - repositório (ou releases) público;
     - verificação em duas etapas ligada;
     - variável do repositório `DISCORDIA_API_URL` = `https://api.<nome>.duckdns.org` (Settings →
       Secrets and variables → Actions → Variables);
     - Actions habilitado.
3. **Primeira subida no VPS:**
   - instalar o Docker (script oficial `get.docker.com`; ele instala a versão arm64 e o plugin
     `compose`);
   - `git clone` em `/opt/discordia`, `cd deploy`, `cp .env.example .env`, preencher;
   - gerar `JWT_SECRET` e `LIVEKIT_API_SECRET` com o comando do `.env.example`;
   - `docker compose build`, `docker compose run --rm migrate`, `docker compose up -d`.
4. **Conferir:**
   - `curl https://api.<nome>.duckdns.org/health` → `{"ok":true}`;
   - `https://voz.<nome>.duckdns.org` no navegador → `OK`;
   - `docker compose logs -f api livekit`;
   - opcional: o teste de conexão do LiveKit (`https://livekit.io/connection-test`) com um
     token gerado pela API.
5. **Backup:**
   - linha do `/etc/cron.d/discordia-backup`: `0 4 * * * root cd /opt/discordia/deploy &&
     docker compose run --rm backup >> backups/backup.log 2>&1`;
   - como restaurar: `pg_restore --clean --no-owner -d "<DIRECT_URL>" <arquivo>`, de
     preferência antes num branch novo do Neon para testar;
   - copiar os backups e o volume `uploads` (`docker compose cp api:/data/uploads ./uploads`)
     para fora do VPS de vez em quando;
   - o `pg_dump` da imagem precisa ser da mesma versão principal do Postgres do Neon ou mais
     nova.
6. **Atualizar o servidor:** `git pull`, `docker compose build`, `docker compose run --rm
   migrate`, `docker compose up -d`. Isso dá alguns segundos fora do ar.
7. **Publicar uma versão do app:**
   - `npm version <patch|minor> -w @discordia/desktop --no-git-tag-version`;
   - commit `chore(desktop): release <versão>`;
   - `git tag v<versão>` e `git push origin main v<versão>`;
   - esperar o workflow;
   - instalar o `.exe` do rascunho e testar;
   - "Publish release". Só então os apps recebem a atualização.
8. **Instalar nos PCs dos amigos:**
   - mandar o link do `.exe` da release. **Nada mais para instalar nem configurar** (sem Tailscale,
     sem VPN): o amigo instala, cria a conta ou entra e usa;
   - explicar o SmartScreen ("Mais informações" → "Executar assim mesmo") e por que ele
     aparece (sem assinatura de código).
9. **Postgres sem Neon (opcional):**
   - `POSTGRES_PASSWORD` no `.env`;
   - `DATABASE_URL` e `DIRECT_URL` = `postgresql://discordia:<senha>@postgres:5432/discordia`;
   - `COMPOSE_PROFILES=postgres` no `.env`.

`docs/testes/instalador.md` (roteiro manual):
1. Instalar num PC sem o Discordia:
   - SmartScreen;
   - instala sem administrador;
   - atalhos no menu Iniciar e na área de trabalho, com o ícone.
2. O app abre conectado à API de produção (padrão do build), **sem abrir Configurações nem
   digitar endereço**. Fazer login com "lembrar de mim". É o teste de "instalar, logar e usar".
3. `discordia://invite/<código>` com o app fechado, aberto, na bandeja e deslogado.
4. Publicar a versão seguinte e abrir o app:
   - em até ~1 min aparece "A versão X do Discordia está pronta.";
   - "Depois" esconde o aviso;
   - "Reiniciar para atualizar" fecha de verdade (não fica escondido na bandeja), instala e
     reabre;
   - Configurações mostra a versão nova, e a sessão, a URL da API e o atalho de mutar
     continuam.
5. Com uma atualização baixada, sair pelo menu da bandeja (ou fechar, se não houver bandeja):
   na próxima abertura, o app já está na versão nova.
6. Sem internet: o app abre sem nenhum aviso de erro de atualização.
7. Desinstalar: os atalhos somem e `%APPDATA%\Discordia` fica.
8. Critério de sucesso do spec, em dois PCs em redes diferentes, contra a produção. O segundo PC
   do usuário fica em outra casa, pela internet, e é o par ideal para este teste: texto, voz,
   câmera (de teste ou real) e tela 1080p60 com áudio do sistema sem eco. É aqui que roda o passo
   do eco e do áudio do sistema do Plano 5 (`docs/testes/tela.md`, passo 4), e o teste da câmera
   real com um amigo (`docs/testes/camera.md`).

- [ ] **Step 1:** Escrever o `docs/deploy.md` e o `docs/testes/instalador.md`.
- [ ] **Step 2:** No `README.md`:
  - seção "Gerar o instalador" (`npm run dist -w @discordia/desktop`, saída em
    `apps/desktop/release/`, nota do Modo de Desenvolvedor do Windows);
  - seção "Produção", que aponta para o `docs/deploy.md`.
- [ ] **Step 3:** Run `npm run check && npm test` → tudo verde.
- [ ] **Step 4:** Commit `docs: add deploy guide and installer test script`.
- [ ] **Step 5: Com o usuário** (passos manuais; o controller só acompanha):
  1. O usuário cumpre o checklist do guia e sobe o servidor.
  2. O usuário publica a `v0.1.0` pelo fluxo do guia e instala nos dois PCs.
  3. O usuário publica uma `v0.1.1` (só a versão muda) para provar a atualização.
  4. Seguir o `docs/testes/instalador.md` inteiro e anotar o que falhar.
  5. Cada falha encontrada vira um commit `fix(...)` próprio.
