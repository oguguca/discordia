import { describe, expect, it } from 'vitest';
import { createVoiceState } from './voiceState';

describe('voiceState', () => {
  it('join and leave update the list in join order', () => {
    const state = createVoiceState();
    expect(state.join('c1', 'ana', 'PA_ana')).toBe(true);
    expect(state.join('c1', 'bia', 'PA_bia')).toBe(true);
    expect(state.join('c2', 'caio', 'PA_caio')).toBe(true);
    // O mesmo webhook repetido não muda nada.
    expect(state.join('c1', 'ana', 'PA_ana')).toBe(false);
    expect(state.userIds('c1')).toEqual(['ana', 'bia']);
    expect(state.channelIds()).toEqual(['c1', 'c2']);

    expect(state.leave('c1', 'ana', 'PA_ana')).toBe(true);
    expect(state.leave('c1', 'ana', 'PA_ana')).toBe(false);
    expect(state.userIds('c1')).toEqual(['bia']);
    expect(state.join('c1', 'ana', 'PA_ana2')).toBe(true);
    expect(state.userIds('c1')).toEqual(['bia', 'ana']);

    expect(state.clear('c2')).toBe(true);
    expect(state.clear('c2')).toBe(false);
    expect(state.userIds('c2')).toEqual([]);
    expect(state.channelIds()).toEqual(['c1']);
  });

  it('ignores participant_left from a replaced session', () => {
    const state = createVoiceState();
    expect(state.join('c1', 'ana', 'PA_old')).toBe(true);
    // Reconectou: o LiveKit derruba a sessão antiga, cujo participant_left chega depois.
    expect(state.join('c1', 'ana', 'PA_new')).toBe(false);
    expect(state.leave('c1', 'ana', 'PA_old')).toBe(false);
    expect(state.userIds('c1')).toEqual(['ana']);

    expect(state.leave('c1', 'ana', 'PA_new')).toBe(true);
    expect(state.userIds('c1')).toEqual([]);
  });

  it('ignores a late participant_joined for a session that already left', () => {
    const state = createVoiceState();
    state.join('c1', 'ana', 'PA_1');
    state.leave('c1', 'ana', 'PA_1');
    expect(state.join('c1', 'ana', 'PA_1')).toBe(false);
    // O participant_left chegou antes do participant_joined da mesma sessão.
    expect(state.leave('c1', 'bia', 'PA_2')).toBe(false);
    expect(state.join('c1', 'bia', 'PA_2')).toBe(false);
    // Nem a sincronização traz de volta uma sessão encerrada.
    expect(state.replace('c1', [{ identity: 'bia', sid: 'PA_2' }])).toBe(false);
    expect(state.userIds('c1')).toEqual([]);
    // Sessões encerradas pelo fim da sala também.
    state.join('c2', 'caio', 'PA_3');
    state.clear('c2');
    expect(state.join('c2', 'caio', 'PA_3')).toBe(false);
  });

  it('remembers only the last 1000 ended sessions', () => {
    const state = createVoiceState();
    state.leave('c1', 'ana', 'PA_first');
    for (let i = 0; i < 1000; i++) state.leave('c1', 'ana', `PA_${i}`);
    expect(state.join('c1', 'ana', 'PA_999')).toBe(false);
    // A mais antiga saiu da memória.
    expect(state.join('c1', 'ana', 'PA_first')).toBe(true);
  });

  it('replace reports a change only when the list differs', () => {
    const state = createVoiceState();
    state.join('c1', 'ana', 'PA_ana');
    state.join('c1', 'bia', 'PA_bia');

    // Mesmas pessoas, em outra ordem: mantém a ordem de entrada.
    expect(
      state.replace('c1', [
        { identity: 'bia', sid: 'PA_bia' },
        { identity: 'ana', sid: 'PA_ana' },
      ]),
    ).toBe(false);
    expect(state.userIds('c1')).toEqual(['ana', 'bia']);

    // Só o sid mudou: a lista é a mesma, mas o sid novo passa a valer.
    expect(
      state.replace('c1', [
        { identity: 'ana', sid: 'PA_ana2' },
        { identity: 'bia', sid: 'PA_bia' },
      ]),
    ).toBe(false);
    expect(state.leave('c1', 'ana', 'PA_ana')).toBe(false);
    expect(state.userIds('c1')).toEqual(['ana', 'bia']);

    expect(
      state.replace('c1', [
        { identity: 'caio', sid: 'PA_caio' },
        { identity: 'bia', sid: 'PA_bia' },
      ]),
    ).toBe(true);
    expect(state.userIds('c1')).toEqual(['bia', 'caio']);

    expect(state.replace('c1', [])).toBe(true);
    expect(state.replace('c1', [])).toBe(false);
    expect(state.channelIds()).toEqual([]);

    expect(state.replace('c2', [{ identity: 'dani', sid: 'PA_dani' }])).toBe(true);
    expect(state.userIds('c2')).toEqual(['dani']);
  });
});
