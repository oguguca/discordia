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

- Windows x64, Node.js 22.12 ou mais novo, npm.
- Um banco PostgreSQL. Em desenvolvimento usamos um branch `dev` do Neon.
- `livekit-server.exe` em `tools/` (baixado pelo script da etapa de voz).

## Comandos

```bash
npm install            # instala tudo (workspaces)
npm run lint           # ESLint
npm run format         # Prettier
npm run typecheck      # TypeScript em todos os pacotes
npm test               # Vitest em todos os pacotes
```

Mais detalhes de cada app ficam nos READMEs das pastas `apps/*`.
