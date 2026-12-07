import { describe, expect, it } from 'vitest';
import { initialControls, toggleDeafen, toggleMute } from './voiceControls';

describe('voiceControls', () => {
  it('starts with the mic on and the audio on', () => {
    expect(initialControls).toEqual({
      micMuted: false,
      deafened: false,
      micMutedBeforeDeafen: false,
    });
  });

  it('toggleMute flips the mic', () => {
    const muted = toggleMute(initialControls);
    expect(muted).toMatchObject({ micMuted: true, deafened: false });
    expect(toggleMute(muted)).toMatchObject({ micMuted: false, deafened: false });
  });

  it('deafen mutes the mic and undeafen restores it', () => {
    // partindo de não mutado
    const deafened = toggleDeafen(initialControls);
    expect(deafened).toMatchObject({ micMuted: true, deafened: true });
    expect(toggleDeafen(deafened)).toMatchObject({ micMuted: false, deafened: false });

    // partindo de mutado
    const mutedThenDeafened = toggleDeafen(toggleMute(initialControls));
    expect(mutedThenDeafened).toMatchObject({ micMuted: true, deafened: true });
    expect(toggleDeafen(mutedThenDeafened)).toMatchObject({ micMuted: true, deafened: false });
  });

  it('unmuting while deafened also undeafens', () => {
    // mesmo quem estava mutado antes de ensurdecer: desmutar liga o microfone
    for (const start of [initialControls, toggleMute(initialControls)]) {
      expect(toggleMute(toggleDeafen(start))).toMatchObject({ micMuted: false, deafened: false });
    }
  });

  it('a mute-deafen-undeafen sequence (button or shortcut) ends where it started', () => {
    const start = toggleMute(initialControls);
    const end = toggleDeafen(toggleDeafen(start));
    expect(end).toEqual(start);
    expect(toggleMute(end)).toEqual(initialControls);
  });
});
