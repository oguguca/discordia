// Sobe o LiveKit de desenvolvimento (chave devkey, segredo secret). Uso: npm run livekit
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const exePath = fileURLToPath(new URL('../tools/livekit-server.exe', import.meta.url));
const configPath = fileURLToPath(new URL('../livekit.dev.yaml', import.meta.url));

if (!existsSync(exePath)) {
  console.error('Rode `npm run livekit:download` primeiro');
  process.exit(1);
}

const child = spawn(exePath, ['--dev', '--config', configPath], { stdio: 'inherit' });
child.on('error', (err) => {
  console.error(err);
  process.exit(1);
});
child.on('exit', (code) => process.exit(code ?? 1));
