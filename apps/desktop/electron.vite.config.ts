import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

export default defineConfig({
  main: {
    // o pacote do workspace é código-fonte TS: precisa ser empacotado, não externalizado
    build: { externalizeDeps: { exclude: ['@discordia/shared'] } },
  },
  preload: {
    // preload com sandbox: tudo num único bundle (só 'electron' fica de fora)
    build: { externalizeDeps: false },
  },
  renderer: {
    resolve: { alias: { '@renderer': resolve('src/renderer/src') } },
    plugins: [react(), tailwindcss()],
    server: { port: 5320, strictPort: true },
  },
});
