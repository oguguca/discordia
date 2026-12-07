import { contextBridge, ipcRenderer } from 'electron';
import { type DiscordiaApi, IpcChannel } from '../common/ipc';

const api: DiscordiaApi = {
  config: {
    get: () => ipcRenderer.invoke(IpcChannel.configGet),
    setApiUrl: (url) => ipcRenderer.invoke(IpcChannel.configSetApiUrl, url),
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
};

contextBridge.exposeInMainWorld('discordia', api);
