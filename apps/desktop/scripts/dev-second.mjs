// Abre uma segunda instância do app (perfil separado) usando o dev server já rodando.
// Uso: primeiro `npm run dev`, depois em outro terminal `npm run dev:second`.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');

if (!existsSync(join(appDir, 'out/main/index.js'))) {
  console.error('Rode `npm run dev` primeiro (ele compila o processo main em out/).');
  process.exit(1);
}

const electronPath = require('electron');
const child = spawn(electronPath, ['.', ...process.argv.slice(2)], {
  cwd: appDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    DISCORDIA_PROFILE: process.env.DISCORDIA_PROFILE || 'b',
    ELECTRON_RENDERER_URL: process.env.ELECTRON_RENDERER_URL || 'http://localhost:5320',
  },
});
child.on('exit', (code) => process.exit(code ?? 0));
