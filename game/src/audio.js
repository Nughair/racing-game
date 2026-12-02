// Sound: a small WebAudio synth — engine hum pitched by speed, skid hiss, countdown beeps.
// Everything is generated, nothing is loaded from a file. Created lazily on the first user
// gesture (browsers block audio before that) and silent when muted or unavailable.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      // Skid: looped noise through a bandpass.
      const len = ctx.sampleRate * 1;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1400;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      noise.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, dur, when = 0) {
    if (!ensure() || muted) return;
    try {
      const t = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    } catch {
      // Audio is decoration; never break the game.
    }
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    engine(speed, topSpeed, throttle, drifting) {
      if (!ensure() || muted || !engineOsc) return;
      const ratio = Math.max(0, Math.min(1, speed / topSpeed));
      const freq = 55 + ratio * 165 + throttle * 12;
      engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(0.028 + throttle * 0.03, ctx.currentTime, 0.08);
      if (skidGain) skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, ctx.currentTime, 0.05);
    },
    idle() {
      if (!ctx || !engineGain) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      if (skidGain) skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    countdownBeep(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.18);
    },
    scrape() {
      beep(140, 0.12);
    },
  };
}
