/// <reference types="vite/client" />
import type { DiscordiaApi } from '../../common/ipc';

declare global {
  interface Window {
    discordia: DiscordiaApi;
  }
}
