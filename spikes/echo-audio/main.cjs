// Spike descartável: mede se restrictOwnAudio remove o áudio do próprio app da captura loopback.
const { app, BrowserWindow, desktopCapturer, session } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function writeToneWav(file, freq, seconds) {
  const rate = 48000;
  const n = rate * seconds;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * i) / rate) * 0.3 * 32767), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}

app.whenReady().then(() => {
  session.defaultSession.setDisplayMediaRequestHandler((_req, callback) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
      callback({ video: sources[0], audio: 'loopback' });
    });
  });

  // "Outro app" tocando 440 Hz (simula jogo/vídeo), em processo separado.
  const wav = path.join(os.tmpdir(), 'discordia-spike-440.wav');
  writeToneWav(wav, 440, 25);
  const player = spawn('powershell', [
    '-NoProfile',
    '-Command',
    `(New-Object Media.SoundPlayer '${wav}').PlaySync()`,
  ]);

  const win = new BrowserWindow({
    width: 600,
    height: 400,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  win.webContents.on('console-message', (event) => {
    const msg = event.message ?? '';
    console.log(msg);
    if (msg.startsWith('DONE')) {
      player.kill();
      app.quit();
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  setTimeout(() => {
    console.log('TIMEOUT');
    player.kill();
    app.quit();
  }, 60000);
});
