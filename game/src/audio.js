// Sound, synthesized live with WebAudio: no audio files, no network. A tiny blip helper
// builds each effect from an oscillator and a gain envelope; thrust is a quiet looped
// oscillator whose pitch follows the burn.
export function createAudio() {
  let context = null;
  let muted = false;
  let thrustOsc = null;
  let thrustGain = null;

  /** The AudioContext only exists after a user gesture; creating it is safe to retry. */
  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function blip(freqStart, freqEnd, seconds, type, volume) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function twoTone(first, second, gap, seconds, type, volume) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i += 1) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = i === 0 ? first : second;
      const t = now + i * gap;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.02);
    }
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (muted) this.thrustOff();
      return muted;
    },
    isMuted() {
      return muted;
    },
    thrustOn() {
      if (muted) return;
      const ctx = ensure();
      if (!ctx || thrustOsc) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      thrustOsc = ctx.createOscillator();
      thrustGain = ctx.createGain();
      thrustOsc.type = 'sawtooth';
      thrustOsc.frequency.value = 52;
      thrustGain.gain.value = 0.035;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      thrustOsc.connect(filter);
      filter.connect(thrustGain);
      thrustGain.connect(ctx.destination);
      thrustOsc.start();
    },
    thrustOff() {
      if (!thrustOsc) return;
      try {
        thrustGain.gain.setTargetAtTime(0, context.currentTime, 0.05);
        thrustOsc.stop(context.currentTime + 0.2);
      } catch {
        // The context may already be gone; silence is silence.
      }
      thrustOsc = null;
      thrustGain = null;
    },
    scanStart() { blip(520, 940, 0.35, 'sine', 0.12); },
    scanDone() { twoTone(660, 990, 0.09, 0.22, 'sine', 0.14); },
    depot() { twoTone(520, 780, 0.1, 0.25, 'triangle', 0.14); },
    relic() { twoTone(880, 1320, 0.14, 0.4, 'sine', 0.14); },
    hit() { blip(220, 60, 0.3, 'square', 0.16); },
    warp() { blip(180, 1400, 0.5, 'sine', 0.14); },
    dock() { twoTone(523, 784, 0.12, 0.35, 'triangle', 0.16); },
    over() { blip(330, 110, 0.8, 'triangle', 0.14); },
    click() { blip(700, 700, 0.06, 'sine', 0.08); },
  };
}
