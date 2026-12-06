# Discordia

App de desktop para Windows (Electron) de comunicação para um grupo pequeno de amigos:
servidores, canais de texto e canais de voz com câmera e compartilhamento de tela (LiveKit).

## Estrutura

| Pasta             | Conteúdo                                          |
| ----------------- | ------------------------------------------------- |
| `apps/desktop`    | App Electron + React (o que os usuários instalam) |
| `apps/server`     | API Express + Socket.IO + Prisma                  |
| `packages/shared` | Schemas zod e tipos usados pelo app e pela API    |
| `docs/`           | Design, planos e resultados de spikes             |

## Pré-requisitos (desenvolvimento)

- Windows x64, Node.js 22.12 ou mais novo, npm 12.
- Um banco PostgreSQL. Em desenvolvimento usamos o branch `dev` do Neon.

## Primeira vez

1. Instale as dependências e baixe o Electron:

   ```bash
   npm install
   npx electron --version
   ```

   (O npm 12 não roda scripts de instalação sem aprovação; o binário do Electron é baixado
   no primeiro uso.)

2. Configure a API: copie `apps/server/.env.example` para `apps/server/.env` e preencha
   `DATABASE_URL` (string do Neon com pooling), `DIRECT_URL` (sem pooling) e `JWT_SECRET`.
3. Aplique as migrações no banco de desenvolvimento:

   ```bash
   npm run db:deploy -w @discordia/server
   ```

## Rodando

Em terminais separados:

```bash
npm run dev -w @discordia/server        # API em http://localhost:4000
npm run dev -w @discordia/desktop       # app (Vite em http://localhost:5320)
npm run dev:second -w @discordia/desktop  # segunda instância, perfil "b"
```

A segunda instância usa outra pasta de dados (`%APPDATA%\Discordia-b`), então dá para
entrar com outro usuário no mesmo PC. A URL da API pode ser trocada na tela "Servidor" do
app.

## Comandos

```bash
npm run check   # Prettier + ESLint + TypeScript
npm test        # Vitest em todos os pacotes
npm run format  # formata tudo
```

Os testes do servidor usam o schema `test` do branch `dev` do Neon e o recriam a cada
execução (apenas esse schema).
