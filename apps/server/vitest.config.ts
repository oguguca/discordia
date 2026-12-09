import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Pela fonte, sem passar pela junction do workspace (que alguns ambientes Windows recusam).
  resolve: {
    alias: {
      '@discordia/shared': fileURLToPath(
        new URL('../../packages/shared/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    name: 'server',
    environment: 'node',
    globalSetup: ['./test/globalSetup.ts'],
    // Os testes de integração compartilham o mesmo schema do banco.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 120000,
  },
});
