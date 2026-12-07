import { join } from 'node:path';
import { app, type BrowserWindow, globalShortcut, net, safeStorage, session } from 'electron';
import { type AppConfig, IpcChannel } from '../common/ipc';
import { createAuthClient } from './auth/authClient';
import { createTokenStore } from './auth/tokenStore';
import { loadConfig, saveConfig } from './config';
import { buildCsp } from './csp';
import { registerIpc } from './ipc';
import { createMuteShortcut } from './muteShortcut';
import { devServerUrl, isAppOrigin } from './origin';
import { resolveUserDataDir } from './profile';
import { handleAppScheme, registerAppScheme } from './protocol';
import { fetchVoiceUrl } from './voiceConfig';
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
      mediaUrls: config.livekitUrl ? [config.livekitUrl] : [],
      dev: !app.isPackaged,
      devServerUrl: devServerUrl(),
    });

  const netFetch: typeof fetch = (input, init) =>
    net.fetch(input instanceof URL ? input.toString() : input, init);

  /** Pergunta à API a URL do LiveKit e guarda se mudou (o CSP é montado com ela). */
  async function syncVoiceUrl(): Promise<{ url: string | null; changed: boolean }> {
    const url = await fetchVoiceUrl(config.apiUrl, netFetch);
    // sem resposta da API: fica a URL salva
    if (url === null || url === config.livekitUrl) return { url, changed: false };
    const next = { ...config, livekitUrl: url };
    saveConfig(userDataDir, next);
    config = next;
    return { url, changed: true };
  }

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

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });

  void app.whenReady().then(async () => {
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
      fetch: netFetch,
    });

    // globalShortcut também só funciona depois do `ready`
    const muteShortcut = createMuteShortcut({
      register(accelerator, onPress) {
        try {
          return globalShortcut.register(accelerator, onPress);
        } catch {
          // accelerator que o Electron não entende
          return false;
        }
      },
      unregister: (accelerator) => globalShortcut.unregister(accelerator),
      getAccelerator: () => config.muteShortcut,
      onPress: () => mainWindow?.webContents.send(IpcChannel.voiceToggleMute),
    });

    registerIpc({
      auth,
      userDataDir,
      getConfig: () => config,
      setConfig: (c) => {
        config = c;
      },
      getWindow: () => mainWindow,
      muteShortcut,
      syncVoiceUrl,
    });

    // a URL do LiveKit precisa estar no CSP antes da primeira página carregar
    try {
      await syncVoiceUrl();
    } catch (err) {
      console.error(err);
    }

    mainWindow = createMainWindow();
    // página recarregada: a chamada acabou junto, então o atalho volta a ficar livre
    mainWindow.webContents.on('did-navigate', () => muteShortcut.deactivate());
    mainWindow.on('closed', () => {
      mainWindow = null;
    });
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
