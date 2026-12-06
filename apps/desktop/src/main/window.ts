import { join } from 'node:path';
import { BrowserWindow, shell } from 'electron';
import { APP_ORIGIN, devServerUrl, isAppOrigin, isHttpUrl } from './origin';

export function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 940,
    minHeight: 560,
    show: false,
    title: 'Discordia',
    backgroundColor: '#111214',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: true,
    },
  });

  win.once('ready-to-show', () => win.show());

  // links externos abrem no navegador padrão; nada de janelas novas dentro do app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isHttpUrl(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (isAppOrigin(url)) return;
    event.preventDefault();
    if (isHttpUrl(url)) void shell.openExternal(url);
  });

  const dev = devServerUrl();
  void win.loadURL(dev ?? `${APP_ORIGIN}/index.html`);
  return win;
}
