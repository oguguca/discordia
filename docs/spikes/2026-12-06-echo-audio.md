# Spike: áudio do sistema sem eco da chamada

Data: 2026-12-06 · Electron 45.6.1 · Windows 11 · código em `spikes/echo-audio/`

## Pergunta

Ao compartilhar a tela com `audio: 'loopback'` (via `setDisplayMediaRequestHandler`), a
constraint `restrictOwnAudio: true` remove do áudio capturado o som tocado pelo próprio app
(as vozes da chamada)?

## Montagem

- O app toca dois tons "próprios", do mesmo jeito que o LiveKit toca áudio remoto:
  - 1000 Hz por um `<audio>` com arquivo WAV;
  - 1500 Hz por um `<audio>` com `srcObject` = `MediaStream` (Web Audio).
- Um processo separado (PowerShell `Media.SoundPlayer`) toca 440 Hz, simulando um jogo ou
  vídeo. Todos os tons têm a mesma amplitude (0,3).
- A captura é medida com `AnalyserNode` (FFT de 8192 pontos, média de 30 leituras).
- Os filtros de voz ficaram desligados (`echoCancellation`, `noiseSuppression` e
  `autoGainControl` em `false`), como será no app para áudio de jogo e música.

## Resultado

`getSupportedConstraints().restrictOwnAudio` = `true`.

| Captura | `deviceId` efetivo | 440 Hz (externo) | 1000 Hz (app) | 1500 Hz (app) |
| --- | --- | --- | --- | --- |
| com `restrictOwnAudio` | `loopbackWithoutChrome` | **-24,6 dB** | -110,1 dB | -111,2 dB |
| sem `restrictOwnAudio` | `loopback` | -85,8 dB | -123,0 dB | -123,9 dB |

Com `restrictOwnAudio`, o Chromium troca a captura para `loopbackWithoutChrome`: captura por
processo do Windows excluindo a árvore de processos do app. O som externo chega forte e os
tons do próprio app ficam cerca de **86 dB abaixo** dele, no nível de ruído.

A captura `loopback` comum (sem a constraint) veio fraca em todas as execuções deste PC
(o nível variou entre -37 e -86 dB entre rodadas), provavelmente por depender do volume ou
do estado do dispositivo de saída. Por isso a comparação foi feita contra o tom externo de
mesma amplitude, dentro da mesma captura, e não contra a captura sem a constraint.

## Conclusão

**Abordagem A aprovada.** Não precisamos de código nativo (abordagem B).

Regras para a implementação:

1. Pedir o áudio da tela com
   `{ restrictOwnAudio: true, echoCancellation: false, noiseSuppression: false, autoGainControl: false }`.
   Os filtros de voz vêm ligados por padrão e estragariam música e som de jogo.
2. Todo o áudio da chamada continua sendo tocado pelo próprio app (qualquer processo da
   árvore do Electron fica excluído da captura).
3. Conferir `track.getSettings().restrictOwnAudio === true` depois da captura. Se vier
   `false` (versão futura sem suporte), não publicar o áudio da tela e avisar o usuário, em
   vez de arriscar eco.
