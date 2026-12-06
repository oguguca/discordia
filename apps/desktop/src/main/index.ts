import { join } from 'node:path';
import { app, type BrowserWindow, net, safeStorage, session } from 'electron';
import type { AppConfig } from '../common/ipc';
import { createAuthClient } from './auth/authClient';
import { createTokenStore } from './auth/tokenStore';
import { loadConfig } from './config';
import { buildCsp } from './csp';
import { registerIpc } from './ipc';
import { devServerUrl, isAppOrigin } from './origin';
import { resolveUserDataDir } from './profile';
import { handleAppScheme, registerAppScheme } from './protocol';
import { createMainWindow } from './window';

const DEFAULT_API_URL = import.meta.env.MAIN_VITE_API_URL ?? 'http://localhost:4000';

// 1. Pasta de dados (perfil separado em desenvolvimento), antes do lock de instância única.
const userDataDir = resolveUserDataDir(
  join(app.getPath('appData'), 'Discordia'),
  process.env['DISCORDIA_PROFILE'],
  app.isPackaged,
);
app.setPath('userData', userDataDir);

// 2. Instância única (por pasta de dados).
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  start();
}

function start(): void {
  let mainWindow: BrowserWindow | null = null;
  let config: AppConfig = loadConfig(userDataDir, { apiUrl: DEFAULT_API_URL });

  const getCsp = () =>
    buildCsp({
      apiUrl: config.apiUrl,
      mediaUrls: [],
      dev: !app.isPackaged,
      devServerUrl: devServerUrl(),
    });

  registerAppScheme();
  app.setAppUserModelId('com.discordia.app');

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  // Nada de <webview> nem navegação para fora do app em nenhuma janela.
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (e) => e.preventDefault());
  });

  void app.whenReady().then(() => {
    const ses = session.defaultSession;

    handleAppScheme(join(__dirname, '../renderer'), getCsp);

    // Em desenvolvimento o renderer vem do Vite: aplica o mesmo CSP pelos cabeçalhos.
    const dev = devServerUrl();
    if (dev) {
      const devOrigin = new URL(dev).origin;
      ses.webRequest.onHeadersReceived((details, callback) => {
        if (!details.url.startsWith(devOrigin)) return callback({});
        callback({
          responseHeaders: {
            ...details.responseHeaders,
            'Content-Security-Policy': [getCsp()],
          },
        });
      });
    }

    const allowed = new Set([
      'media',
      'display-capture',
      'notifications',
      'fullscreen',
      'clipboard-sanitized-write',
    ]);
    ses.setPermissionRequestHandler((_wc, permission, callback, details) => {
      callback(allowed.has(permission) && isAppOrigin(details.requestingUrl));
    });
    ses.setPermissionCheckHandler((_wc, permission, origin) => {
      return allowed.has(permission) && isAppOrigin(origin);
    });

    // safeStorage só funciona depois do `ready` (DPAPI no Windows)
    const auth = createAuthClient({
      getApiUrl: () => config.apiUrl,
      store: createTokenStore(join(userDataDir, 'session.bin'), {
        isAvailable: () => safeStorage.isEncryptionAvailable(),
        encrypt: (plain) => safeStorage.encryptString(plain),
        decrypt: (data) => safeStorage.decryptString(data),
      }),
      fetch: (input, init) => net.fetch(input instanceof URL ? input.toString() : input, init),
    });

    registerIpc({
      auth,
      userDataDir,
      getConfig: () => config,
      setConfig: (c) => {
        config = c;
      },
      getWindow: () => mainWindow,
    });

    mainWindow = createMainWindow();
    mainWindow.on('closed', () => {
      mainWindow = null;
    });
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
