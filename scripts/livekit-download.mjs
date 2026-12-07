// Baixa o servidor LiveKit para Windows em tools/ (fora do Git). Uso: npm run livekit:download
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '1.13.11';
const ZIP_NAME = `livekit_${VERSION}_windows_amd64.zip`;
const DOWNLOAD_URL = `https://github.com/livekit/livekit/releases/download/v${VERSION}/${ZIP_NAME}`;

const toolsDir = fileURLToPath(new URL('../tools/', import.meta.url));
const exePath = join(toolsDir, 'livekit-server.exe');
const zipPath = join(toolsDir, ZIP_NAME);
// O tar do Windows abre zip; o do Git Bash (GNU) não, por isso o caminho completo.
const windowsTar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');

if (existsSync(exePath)) {
  console.log(`O LiveKit já está em ${exePath}`);
  process.exit(0);
}

await mkdir(toolsDir, { recursive: true });
console.log(`Baixando ${DOWNLOAD_URL}`);
const res = await fetch(DOWNLOAD_URL);
if (!res.ok) {
  console.error(`Falha no download: HTTP ${res.status}`);
  process.exit(1);
}
await writeFile(zipPath, Buffer.from(await res.arrayBuffer()));
try {
  execFileSync(windowsTar, ['-xf', zipPath, '-C', toolsDir], { stdio: 'inherit' });
} finally {
  await rm(zipPath, { force: true });
}

if (!existsSync(exePath)) {
  console.error(`O zip não trouxe o livekit-server.exe (pasta ${toolsDir})`);
  process.exit(1);
}
console.log(`LiveKit ${VERSION} pronto em ${exePath}`);
