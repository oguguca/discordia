import { contextBridge, ipcRenderer } from 'electron';
import { type DiscordiaApi, IpcChannel } from '../common/ipc';

const api: DiscordiaApi = {
  config: {
    get: () => ipcRenderer.invoke(IpcChannel.configGet),
    setApiUrl: (url) => ipcRenderer.invoke(IpcChannel.configSetApiUrl, url),
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke(IpcChannel.shellOpenExternal, url),
  },
};

contextBridge.exposeInMainWorld('discordia', api);
