/** Microfone e áudio da chamada, do jeito que o usuário escolheu. */
export interface VoiceControls {
  micMuted: boolean;
  deafened: boolean;
  /** Estado do microfone antes de ensurdecer, para voltar a ele ao desensurdecer. */
  micMutedBeforeDeafen: boolean;
}

export const initialControls: VoiceControls = {
  micMuted: false,
  deafened: false,
  micMutedBeforeDeafen: false,
};

/** Ensurdecido: desmutar também desensurdece (como no Discord). */
export function toggleMute(c: VoiceControls): VoiceControls {
  if (c.deafened) return { micMuted: false, deafened: false, micMutedBeforeDeafen: false };
  return { ...c, micMuted: !c.micMuted };
}

/** Ensurdecer muta o microfone; desensurdecer devolve o microfone ao estado de antes. */
export function toggleDeafen(c: VoiceControls): VoiceControls {
  if (c.deafened) {
    return { micMuted: c.micMutedBeforeDeafen, deafened: false, micMutedBeforeDeafen: false };
  }
  return { micMuted: true, deafened: true, micMutedBeforeDeafen: c.micMuted };
}
