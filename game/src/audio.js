// Stadium Strikers — all sound is synthesised with WebAudio. No audio files:
// crowd noise from a looped noise buffer through filters, whistles from
// oscillators, kicks from a pitch-dropping sine. Nothing plays until the
// first user gesture creates the AudioContext.

export function createAudio() {
  const api = {
    ctx: null,
    master: null,
    crowdGain: null,
    crowdLevel: 0.045,
    muted: false,
    cheerUntil: 0,

    ensure() {
      if (api.ctx) {
        if (api.ctx.state === 'suspended') api.ctx.resume();
        return;
      }
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        api.ctx = new Ctx();
        api.master = api.ctx.createGain();
        api.master.gain.value = api.muted ? 0 : 1;
        api.master.connect(api.ctx.destination);
        // Crowd bed: 2 seconds of noise, looped, band-passed.
        const len = api.ctx.sampleRate * 2;
        const buf = api.ctx.createBuffer(1, len, api.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = api.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const bp = api.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 520;
        bp.Q.value = 0.6;
        api.crowdGain = api.ctx.createGain();
        api.crowdGain.gain.value = api.crowdLevel;
        src.connect(bp);
        bp.connect(api.crowdGain);
        api.crowdGain.connect(api.master);
        src.start();
      } catch {
        api.ctx = null;
      }
    },

    setMuted(m) {
      api.muted = m;
      if (api.master) api.master.gain.value = m ? 0 : 1;
    },

    // The crowd swells after a goal and settles back over a few seconds.
    cheer() {
      if (!api.ctx || !api.crowdGain) return;
      api.cheerUntil = api.ctx.currentTime + 3.2;
      api.crowdGain.gain.cancelScheduledValues(api.ctx.currentTime);
      api.crowdGain.gain.setValueAtTime(api.crowdGain.gain.value, api.ctx.currentTime);
      api.crowdGain.gain.linearRampToValueAtTime(0.24, api.ctx.currentTime + 0.25);
      api.crowdGain.gain.linearRampToValueAtTime(api.crowdLevel, api.ctx.currentTime + 3.2);
    },

    whistle(kind) {
      if (!api.ctx) return;
      const bursts = kind === 'fulltime' ? [0, 0.55, 1.1] : kind === 'goal' ? [0] : [0];
      const dur = kind === 'fulltime' ? 0.45 : 0.32;
      for (const off of bursts) {
        const t0 = api.ctx.currentTime + off;
        const osc = api.ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = 2350;
        const lfo = api.ctx.createOscillator();
        lfo.frequency.value = 28;
        const lfoGain = api.ctx.createGain();
        lfoGain.gain.value = 90;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        const g = api.ctx.createGain();
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(0.11, t0 + 0.02);
        g.gain.setValueAtTime(0.11, t0 + dur - 0.05);
        g.gain.linearRampToValueAtTime(0, t0 + dur);
        osc.connect(g);
        g.connect(api.master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
        lfo.start(t0);
        lfo.stop(t0 + dur + 0.05);
      }
    },

    kick(power) {
      if (!api.ctx) return;
      const t0 = api.ctx.currentTime;
      const osc = api.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, t0);
      osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.09);
      const g = api.ctx.createGain();
      g.gain.setValueAtTime(0.28 + power * 0.25, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      osc.connect(g);
      g.connect(api.master);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    },

    pass() {
      if (!api.ctx) return;
      const t0 = api.ctx.currentTime;
      const osc = api.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 340;
      const g = api.ctx.createGain();
      g.gain.setValueAtTime(0.1, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.06);
      osc.connect(g);
      g.connect(api.master);
      osc.start(t0);
      osc.stop(t0 + 0.07);
    },

    thud() {
      if (!api.ctx) return;
      const t0 = api.ctx.currentTime;
      const osc = api.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(95, t0);
      osc.frequency.exponentialRampToValueAtTime(55, t0 + 0.07);
      const g = api.ctx.createGain();
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
      osc.connect(g);
      g.connect(api.master);
      osc.start(t0);
      osc.stop(t0 + 0.1);
    },
  };
  return api;
}
