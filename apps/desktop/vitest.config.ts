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
    name: 'desktop',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
