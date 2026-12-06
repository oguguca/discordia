import { type BrowserWindow, ipcMain, type IpcMainInvokeEvent, shell } from 'electron';
import { type AppConfig, IpcChannel } from '../common/ipc';
import { normalizeApiUrl, saveConfig } from './config';
import { isAppOrigin, isHttpUrl } from './origin';

interface IpcDeps {
  userDataDir: string;
  getConfig(): AppConfig;
  setConfig(config: AppConfig): void;
  getWindow(): BrowserWindow | null;
}

/** Só aceita chamadas vindas das páginas do próprio app. */
function assertTrusted(event: IpcMainInvokeEvent): void {
  if (!isAppOrigin(event.senderFrame?.url)) {
    throw new Error('Origem não autorizada');
  }
}

export function registerIpc(deps: IpcDeps): void {
  ipcMain.handle(IpcChannel.configGet, (event) => {
    assertTrusted(event);
    return deps.getConfig();
  });

  ipcMain.handle(IpcChannel.configSetApiUrl, (event, url: unknown) => {
    assertTrusted(event);
    if (typeof url !== 'string') throw new Error('URL inválida');
    const config = { ...deps.getConfig(), apiUrl: normalizeApiUrl(url) };
    saveConfig(deps.userDataDir, config);
    deps.setConfig(config);
    // recarrega para aplicar o novo CSP (connect-src depende da URL da API)
    deps.getWindow()?.webContents.reload();
  });

  ipcMain.handle(IpcChannel.shellOpenExternal, async (event, url: unknown) => {
    assertTrusted(event);
    if (typeof url !== 'string' || !isHttpUrl(url)) throw new Error('URL inválida');
    await shell.openExternal(url);
  });
}
