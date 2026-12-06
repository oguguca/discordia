import { defineConfig } from 'vitest/config';

export default defineConfig({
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
