// Synthesised sound effects through WebAudio: no audio files, nothing to
// load. Every sound is built from oscillators and filtered noise, and the
// context is created on the first user gesture so browsers allow it.
export function createSoundBank() {
  let context = null;
  let muted = false;
  let cheerNodes = [];

  function ensureContext() {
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

  /** Call from any user gesture so the context is allowed to start. */
  function unlock() {
    const ctx = ensureContext();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(frequency, duration, type, volume, slideTo) {
    const ctx = ensureContext();
    if (!ctx || muted) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration + 0.02);
  }

  function noiseBurst(duration, volume, lowpass) {
    const ctx = ensureContext();
    if (!ctx || muted) return null;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
    return { source, gain };
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (muted) this.stopCheer();
      return muted;
    },
    /** A soft thump when a foot meets the ball. */
    kick(power) {
      tone(150 + power * 60, 0.09, 'sine', 0.25 + power * 0.3, 55);
      noiseBurst(0.05, 0.12 + power * 0.15, 900);
    },
    /** A short pass tap. */
    pass() {
      tone(210, 0.06, 'triangle', 0.18, 120);
    },
    /** Ball against a post: a bright metallic ping. */
    post() {
      tone(1180, 0.22, 'square', 0.1, 880);
      tone(1760, 0.14, 'sine', 0.07, 1500);
    },
    /** Ball bouncing on the turf. */
    bounce() {
      tone(95, 0.05, 'sine', 0.1, 60);
    },
    /** The referee's whistle: one blast, or two short blasts for full time. */
    whistle(double) {
      tone(2350, 0.32, 'square', 0.09, 2250);
      if (double) {
        setTimeout(() => tone(2350, 0.5, 'square', 0.09, 2200), 380);
      }
    },
    /** The crowd roars after a goal and fades over a few seconds. */
    cheer() {
      this.stopCheer();
      const ctx = ensureContext();
      if (!ctx || muted) return;
      const length = Math.floor(ctx.sampleRate * 3.2);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        const envelope = i < length * 0.15 ? i / (length * 0.15) : 1 - (i - length * 0.15) / (length * 0.85);
        data[i] = (Math.random() * 2 - 1) * envelope * 0.5;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.32, ctx.currentTime);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      cheerNodes = [source];
    },
    stopCheer() {
      for (const node of cheerNodes) {
        try {
          node.stop();
        } catch {
          // Already stopped.
        }
      }
      cheerNodes = [];
    },
  };
}
