import { contextBridge, ipcRenderer } from 'electron';
import { type DiscordiaApi, IpcChannel } from '../common/ipc';

const api: DiscordiaApi = {
  config: {
    get: () => ipcRenderer.invoke(IpcChannel.configGet),
    setApiUrl: (url) => ipcRenderer.invoke(IpcChannel.configSetApiUrl, url),
    syncVoiceUrl: () => ipcRenderer.invoke(IpcChannel.configSyncVoiceUrl),
  },
  auth: {
    register: (input) => ipcRenderer.invoke(IpcChannel.authRegister, input),
    login: (input) => ipcRenderer.invoke(IpcChannel.authLogin, input),
    restore: () => ipcRenderer.invoke(IpcChannel.authRestore),
    refresh: () => ipcRenderer.invoke(IpcChannel.authRefresh),
    logout: () => ipcRenderer.invoke(IpcChannel.authLogout),
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke(IpcChannel.shellOpenExternal, url),
  },
  clipboard: {
    writeText: (text) => ipcRenderer.invoke(IpcChannel.clipboardWriteText, text),
  },
  voice: {
    setShortcutActive: (active) => ipcRenderer.invoke(IpcChannel.voiceSetShortcutActive, active),
    setMuteShortcut: (accelerator) =>
      ipcRenderer.invoke(IpcChannel.voiceSetMuteShortcut, accelerator),
    onToggleMute(listener) {
      // o evento do IPC não passa para a página: só o aviso de que o atalho foi apertado
      const handler = () => listener();
      ipcRenderer.on(IpcChannel.voiceToggleMute, handler);
      return () => {
        ipcRenderer.removeListener(IpcChannel.voiceToggleMute, handler);
      };
    },
  },
};

contextBridge.exposeInMainWorld('discordia', api);
