import { loginInput, registerInput } from '@discordia/shared';
import { type BrowserWindow, clipboard, ipcMain, type IpcMainInvokeEvent, shell } from 'electron';
import type { z } from 'zod';
import { type AppConfig, CLIPBOARD_MAX_LENGTH, IpcChannel, type IpcResult } from '../common/ipc';
import { AuthError, type AuthClient } from './auth/authClient';
import { normalizeApiUrl, saveConfig } from './config';
import type { MuteShortcut } from './muteShortcut';
import { isAppOrigin, isHttpUrl } from './origin';

interface IpcDeps {
  userDataDir: string;
  getConfig(): AppConfig;
  setConfig(config: AppConfig): void;
  getWindow(): BrowserWindow | null;
  auth: AuthClient;
  muteShortcut: MuteShortcut;
  /** Busca a URL do LiveKit na API configurada e guarda se mudou. */
  syncVoiceUrl(): Promise<{ url: string | null; changed: boolean }>;
}

/** Maior accelerator aceito (os do app têm uns 30 caracteres). */
const ACCELERATOR_MAX_LENGTH = 64;

/** Só aceita chamadas vindas das páginas do próprio app. */
function assertTrusted(event: IpcMainInvokeEvent): void {
  if (!isAppOrigin(event.senderFrame?.url)) {
    throw new Error('Origem não autorizada');
  }
}

async function toResult<T>(work: () => Promise<T>): Promise<IpcResult<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (err) {
    if (err instanceof AuthError) {
      return { ok: false, error: { code: err.code, message: err.message } };
    }
    console.error(err);
    return { ok: false, error: { code: 'INTERNAL', message: 'Erro inesperado' } };
  }
}

/** O renderer não é confiável: valida a entrada aqui também. */
function validated<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AuthError('VALIDATION', result.error.issues[0]?.message ?? 'Dados inválidos');
  }
  return result.data;
}

export function registerIpc(deps: IpcDeps): void {
  const { auth } = deps;

  ipcMain.handle(IpcChannel.configGet, (event) => {
    assertTrusted(event);
    return deps.getConfig();
  });

  ipcMain.handle(IpcChannel.configSetApiUrl, async (event, url: unknown) => {
    assertTrusted(event);
    if (typeof url !== 'string') throw new Error('URL inválida');
    const config = { ...deps.getConfig(), apiUrl: normalizeApiUrl(url) };
    // a sessão pertence ao servidor antigo
    await auth.logout();
    saveConfig(deps.userDataDir, config);
    deps.setConfig(config);
    // o LiveKit vem do servidor novo; uma falha aqui mantém a URL salva
    await deps.syncVoiceUrl();
    // recarrega para aplicar o novo CSP (connect-src depende da URL da API)
    deps.getWindow()?.webContents.reload();
  });

  // sem argumentos: a URL vem sempre da API configurada, nunca do renderer
  ipcMain.handle(IpcChannel.configSyncVoiceUrl, (event) => {
    assertTrusted(event);
    return deps.syncVoiceUrl();
  });

  ipcMain.handle(IpcChannel.authRegister, (event, input: unknown) => {
    assertTrusted(event);
    return toResult(() => auth.register(validated(registerInput, input)));
  });

  ipcMain.handle(IpcChannel.authLogin, (event, input: unknown) => {
    assertTrusted(event);
    return toResult(() => auth.login(validated(loginInput, input)));
  });

  ipcMain.handle(IpcChannel.authRestore, (event) => {
    assertTrusted(event);
    return toResult(() => auth.restore());
  });

  ipcMain.handle(IpcChannel.authRefresh, (event) => {
    assertTrusted(event);
    return toResult(() => auth.refresh());
  });

  ipcMain.handle(IpcChannel.authLogout, async (event) => {
    assertTrusted(event);
    await auth.logout();
  });

  ipcMain.handle(IpcChannel.shellOpenExternal, async (event, url: unknown) => {
    assertTrusted(event);
    if (typeof url !== 'string' || !isHttpUrl(url)) throw new Error('URL inválida');
    await shell.openExternal(url);
  });

  ipcMain.handle(IpcChannel.clipboardWriteText, (event, text: unknown) => {
    assertTrusted(event);
    if (typeof text !== 'string' || text.length > CLIPBOARD_MAX_LENGTH) {
      throw new Error('Texto inválido');
    }
    clipboard.writeText(text);
  });

  ipcMain.handle(IpcChannel.voiceSetShortcutActive, (event, active: unknown) => {
    assertTrusted(event);
    if (typeof active !== 'boolean') throw new Error('Valor inválido');
    if (active) return deps.muteShortcut.activate();
    deps.muteShortcut.deactivate();
    return true;
  });

  ipcMain.handle(IpcChannel.voiceSetMuteShortcut, (event, accelerator: unknown) => {
    assertTrusted(event);
    return toResult(async () => {
      if (
        typeof accelerator !== 'string' ||
        accelerator.length === 0 ||
        accelerator.length > ACCELERATOR_MAX_LENGTH
      ) {
        throw new AuthError('VALIDATION', 'Atalho inválido');
      }
      const result = deps.muteShortcut.change(accelerator);
      if (!result.ok) throw new AuthError('VALIDATION', result.message);
      // só grava quando o atalho novo foi aceito
      const config = { ...deps.getConfig(), muteShortcut: accelerator };
      saveConfig(deps.userDataDir, config);
      deps.setConfig(config);
      return accelerator;
    });
  });
}
