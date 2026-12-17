// Synthesized Web Audio API Ambient Soundscape (Rain / Café / Lo-Fi) + Gentle UI Chimes
// Zero external MP3 dependencies — works reliably on every browser & free hosting!
window.AddaAmbient = (() => {
  let ctx = null;
  let activeNodes = [];
  let masterGain = null;
  let currentMode = 'off';
  let volume = 0.25;
  let lofiInterval = null;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = volume;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function stopAmbient() {
    if (lofiInterval) {
      clearInterval(lofiInterval);
      lofiInterval = null;
    }
    for (const n of activeNodes) {
      try {
        if (n.stop) n.stop();
        if (n.disconnect) n.disconnect();
      } catch {}
    }
    activeNodes = [];
    currentMode = 'off';
  }

  function createNoiseBuffer(audioCtx, seconds = 3) {
    const bufferSize = audioCtx.sampleRate * seconds;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    return buffer;
  }

  function setMode(mode) {
    if (mode === currentMode) return;
    stopAmbient();
    if (!mode || mode === 'off') return;

    const audioCtx = ensureCtx();
    if (!audioCtx) return;
    currentMode = mode;

    if (mode === 'rain') {
      const src = audioCtx.createBufferSource();
      src.buffer = createNoiseBuffer(audioCtx, 4);
      src.loop = true;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      filter.Q.value = 0.6;

      const gain = audioCtx.createGain();
      gain.gain.value = 0.55;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      src.start();
      activeNodes.push(src, filter, gain);
    } else if (mode === 'cafe') {
      const src = audioCtx.createBufferSource();
      src.buffer = createNoiseBuffer(audioCtx, 4);
      src.loop = true;

      const low = audioCtx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 420;

      const gain = audioCtx.createGain();
      gain.gain.value = 0.7;

      src.connect(low);
      low.connect(gain);
      gain.connect(masterGain);
      src.start();
      activeNodes.push(src, low, gain);
    } else if (mode === 'lofi') {
      const chords = [
        [261.63, 329.63, 392.0, 493.88], // Cmaj7
        [220.0, 261.63, 329.63, 392.0],  // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [196.0, 246.94, 293.66, 349.23]  // G7
      ];
      let idx = 0;

      const playChord = () => {
        if (!ctx || currentMode !== 'lofi') return;
        const notes = chords[idx % chords.length];
        idx++;
        const now = ctx.currentTime;
        notes.forEach((freq) => {
          const osc = ctx.createOscillator();
          const filt = ctx.createBiquadFilter();
          const g = ctx.createGain();

          osc.type = 'triangle';
          osc.frequency.value = freq * 0.5;
          filt.type = 'lowpass';
          filt.frequency.value = 720;

          g.gain.setValueAtTime(0.001, now);
          g.gain.exponentialRampToValueAtTime(0.08, now + 0.7);
          g.gain.exponentialRampToValueAtTime(0.001, now + 3.6);

          osc.connect(filt);
          filt.connect(g);
          g.connect(masterGain);
          osc.start(now);
          osc.stop(now + 3.7);
        });
      };

      playChord();
      lofiInterval = setInterval(playChord, 3800);
    }
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (masterGain) masterGain.gain.value = volume;
  }

  function playChime(kind = 'msg') {
    const audioCtx = ensureCtx();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();

    if (kind === 'nudge') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.14);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    } else if (kind === 'match') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.1);
      osc.frequency.setValueAtTime(659.25, now + 0.2);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      g.gain.setValueAtTime(0.05, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    }

    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  return { setMode, setVolume, stopAmbient, playChime, getMode: () => currentMode };
})();
