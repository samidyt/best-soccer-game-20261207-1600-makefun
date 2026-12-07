// All sound is synthesised with WebAudio — no audio files, nothing fetched.
// A kick is a filtered thump, the whistle is two detuned square tones, the
// crowd is looped noise through a band-pass that swells on a goal.
export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let muted = false;
  let crowdStarted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      // Crowd bed: brown-ish noise, quiet, always on once the game starts.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 480;
      filter.Q.value = 0.6;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.0;
      noise.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(master);
      noise.start();
      crowdStarted = true;
      return true;
    } catch {
      return false;
    }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function thump(power) {
    if (!ensure()) return;
    resume();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + 90 * power, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    gain.gain.setValueAtTime(0.55 * (0.4 + 0.6 * power), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  function whistle(blasts) {
    if (!ensure()) return;
    resume();
    const t0 = ctx.currentTime;
    for (let b = 0; b < blasts; b += 1) {
      const t = t0 + b * 0.28;
      for (const freq of [2350, 2470]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
        gain.gain.setValueAtTime(0.12, t + 0.16);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t);
        osc.stop(t + 0.24);
      }
    }
  }

  function cheer(big) {
    if (!ensure()) return;
    resume();
    const t = ctx.currentTime;
    crowdGain.gain.cancelScheduledValues(t);
    crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
    crowdGain.gain.linearRampToValueAtTime(big ? 0.5 : 0.22, t + 0.25);
    crowdGain.gain.linearRampToValueAtTime(0.05, t + (big ? 3.2 : 1.4));
  }

  function click() {
    if (!ensure()) return;
    resume();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  return {
    unlock() {
      if (ensure()) resume();
    },
    kick(power) {
      thump(power);
    },
    pass() {
      thump(0.35);
    },
    whistle(blasts = 1) {
      whistle(blasts);
    },
    goalCheer() {
      cheer(true);
    },
    nearMiss() {
      cheer(false);
    },
    click() {
      click();
    },
    setCrowd(level) {
      if (!ensure() || !crowdStarted) return;
      crowdGain.gain.setTargetAtTime(level, ctx.currentTime, 0.4);
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
