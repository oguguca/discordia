/** Contrato entre o renderer e o processo main (exposto como window.discordia). */
import type { AuthUser, ErrorCode, LoginInput, RegisterInput } from '@discordia/shared';

export interface AppConfig {
  apiUrl: string;
  /** URL do LiveKit (ws ou wss) informada pela API; entra no CSP. */
  livekitUrl: string | null;
  /** Accelerator do Electron para mutar o microfone, ex.: CommandOrControl+Shift+M. */
  muteShortcut: string;
}

export interface AuthSession {
  user: AuthUser;
  accessToken: string;
}

export type AuthErrorCode = ErrorCode | 'NETWORK';

/**
 * Resultado das chamadas de autenticação. Erros viram dados porque o contextBridge
 * não preserva propriedades extras (como `code`) de objetos Error.
 */
export type IpcResult<T> =
  { ok: true; value: T } | { ok: false; error: { code: AuthErrorCode; message: string } };

export interface DiscordiaApi {
  config: {
    get(): Promise<AppConfig>;
    /** Salva a nova URL da API, encerra a sessão e recarrega a janela (o CSP muda junto). */
    setApiUrl(url: string): Promise<void>;
    /**
     * Busca de novo a URL do LiveKit na API e guarda se mudou. `url` é a resposta da API
     * (`null` se falhou); com `changed`, a página precisa recarregar para pegar o novo CSP.
     */
    syncVoiceUrl(): Promise<{ url: string | null; changed: boolean }>;
  };
  auth: {
    register(input: RegisterInput): Promise<IpcResult<AuthSession>>;
    login(input: LoginInput): Promise<IpcResult<AuthSession>>;
    /** Sessão salva ("lembrar de mim") ou ainda viva em memória; `null` se não houver. */
    restore(): Promise<IpcResult<AuthSession | null>>;
    /** Novo access token. */
    refresh(): Promise<IpcResult<string>>;
    logout(): Promise<void>;
  };
  shell: {
    openExternal(url: string): Promise<void>;
  };
  clipboard: {
    /** Pelo main: o `navigator.clipboard` depende de uma permissão que o app não libera. */
    writeText(text: string): Promise<void>;
  };
  voice: {
    /** false: não conseguiu registrar o atalho (em uso por outro programa). */
    setShortcutActive(active: boolean): Promise<boolean>;
    /** Troca o atalho de mutar e o guarda no config; devolve o accelerator salvo. */
    setMuteShortcut(accelerator: string): Promise<IpcResult<string>>;
    /** Devolve a função que cancela a inscrição. */
    onToggleMute(listener: () => void): () => void;
  };
}

/** Maior texto aceito pelo `clipboard.writeText`. */
export const CLIPBOARD_MAX_LENGTH = 2000;

export const IpcChannel = {
  configGet: 'config:get',
  configSetApiUrl: 'config:set-api-url',
  authRegister: 'auth:register',
  authLogin: 'auth:login',
  authRestore: 'auth:restore',
  authRefresh: 'auth:refresh',
  authLogout: 'auth:logout',
  shellOpenExternal: 'shell:open-external',
  clipboardWriteText: 'clipboard:write-text',
  configSyncVoiceUrl: 'config:sync-voice-url',
  voiceSetShortcutActive: 'voice:set-shortcut-active',
  voiceSetMuteShortcut: 'voice:set-mute-shortcut',
  /** main → renderer: o atalho global de mutar foi apertado. */
  voiceToggleMute: 'voice:toggle-mute',
} as const;
