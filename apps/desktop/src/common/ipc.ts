/** Contrato entre o renderer e o processo main (exposto como window.discordia). */

export interface AppConfig {
  apiUrl: string;
}

export interface DiscordiaApi {
  config: {
    get(): Promise<AppConfig>;
    /** Salva a nova URL da API e recarrega a janela (o CSP muda junto). */
    setApiUrl(url: string): Promise<void>;
  };
  shell: {
    openExternal(url: string): Promise<void>;
  };
}

export const IpcChannel = {
  configGet: 'config:get',
  configSetApiUrl: 'config:set-api-url',
  shellOpenExternal: 'shell:open-external',
} as const;
