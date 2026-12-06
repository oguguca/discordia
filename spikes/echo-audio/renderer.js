// Toca 1000 Hz pelo próprio documento (simula a voz da chamada) e mede a captura loopback.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function wavBlob(freq, seconds) {
  const rate = 48000;
  const n = rate * seconds;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o, str) => [...str].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  w(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++)
    v.setInt16(44 + i * 2, Math.sin((2 * Math.PI * freq * i) / rate) * 0.3 * 32767, true);
  return new Blob([buf], { type: 'audio/wav' });
}

async function startOwnTones() {
  const a = new Audio(URL.createObjectURL(wavBlob(1000, 40)));
  await a.play();
  const ctx = new AudioContext();
  await ctx.resume();
  const osc = ctx.createOscillator();
  osc.frequency.value = 1500;
  const gain = ctx.createGain();
  gain.gain.value = 0.3;
  const dest = ctx.createMediaStreamDestination();
  osc.connect(gain).connect(dest);
  osc.start();
  const el = document.getElementById('call');
  el.srcObject = dest.stream;
  await el.play();
  console.log('OWN ctx=' + ctx.state + ' wavPaused=' + a.paused + ' streamPaused=' + el.paused);
}

async function measure(label, audioConstraints) {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: audioConstraints,
  });
  const track = stream.getAudioTracks()[0];
  const result = { label, hasAudio: !!track };
  if (track) {
    result.settings = track.getSettings();
    const ctx = new AudioContext({ sampleRate: 48000 });
    const src = ctx.createMediaStreamSource(new MediaStream([track]));
    const an = ctx.createAnalyser();
    an.fftSize = 8192;
    an.smoothingTimeConstant = 0;
    src.connect(an);
    const buf = new Float32Array(an.frequencyBinCount);
    const binHz = ctx.sampleRate / an.fftSize;
    const peak = (f) => {
      const c = Math.round(f / binHz);
      let m = -Infinity;
      for (let i = c - 3; i <= c + 3; i++) m = Math.max(m, buf[i]);
      return m;
    };
    await sleep(800);
    const s440 = [];
    const s1000 = [];
    const s1500 = [];
    for (let i = 0; i < 30; i++) {
      an.getFloatFrequencyData(buf);
      s440.push(peak(440));
      s1000.push(peak(1000));
      s1500.push(peak(1500));
      await sleep(100);
    }
    const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    result.db440 = Number(avg(s440).toFixed(1));
    result.db1000 = Number(avg(s1000).toFixed(1));
    result.db1500 = Number(avg(s1500).toFixed(1));
    await ctx.close();
  }
  stream.getTracks().forEach((t) => t.stop());
  console.log('RESULT ' + JSON.stringify(result));
}

(async () => {
  try {
    console.log(
      'SUPPORTED restrictOwnAudio=' +
        String(navigator.mediaDevices.getSupportedConstraints().restrictOwnAudio),
    );
    await startOwnTones();
    await sleep(1000);
    const raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    await measure('raw, without restrictOwnAudio', raw);
    await measure('raw, with restrictOwnAudio', { ...raw, restrictOwnAudio: true });
    await measure('raw, without restrictOwnAudio (again)', raw);
  } catch (e) {
    console.log('ERROR ' + (e && e.stack ? e.stack : String(e)));
  }
  console.log('DONE');
})();
