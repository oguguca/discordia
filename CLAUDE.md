# Discordia: notas para agentes

- Spec: `docs/superpowers/specs/2026-12-06-discordia-design.md`. Planos: `docs/superpowers/plans/`.
- Monorepo npm workspaces: `apps/desktop`, `apps/server`, `packages/shared` (consumido como fonte TS, sem build).
- Comandos: `npm run lint`, `npm run typecheck`, `npm test`, `npm run format`.
- Commits: mensagens curtas no estilo Conventional Commits. **Nunca** adicionar `Co-Authored-By` nem qualquer menção ao Claude em commits ou PRs.
- Interface do app em português do Brasil; código e identificadores em inglês.
- Segredos só em `.env` (fora do Git). Modelos em `.env.example`.
