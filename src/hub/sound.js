const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
const STORAGE_KEY = 'vibe:sound';

function createImpulse(ctx, seconds = 3) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
  }
  return buf;
}

export function createSound(button) {
  let ctx = null;
  let master = null;
  let reverb = null;
  let enabled = false;
  let lastHoverIdx = -1;
  let lastHoverAt = 0;

  const updateButton = () => {
    if (!button) return;
    button.setAttribute('aria-pressed', String(enabled));
    button.classList.toggle('is-on', enabled);
  };

  function ensureContext() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    reverb = ctx.createConvolver();
    reverb.buffer = createImpulse(ctx, 3);
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    reverb.connect(wet);
    wet.connect(master);

    // 太空环境音 drone
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.8;
    filter.connect(master);
    filter.connect(reverb);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 300;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 110;
    const g1 = ctx.createGain();
    g1.gain.value = 0.45;
    osc1.connect(g1);
    g1.connect(filter);
    osc1.start();

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 164.81;
    const g2 = ctx.createGain();
    g2.gain.value = 0.16;
    osc2.connect(g2);
    g2.connect(filter);
    osc2.start();

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.value = 220;
    osc3.detune.value = 4;
    const g3 = ctx.createGain();
    g3.gain.value = 0.28;
    osc3.connect(g3);
    g3.connect(filter);
    osc3.start();
  }

  async function enable() {
    ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') await ctx.resume();
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0.07, now + 2.0);
    enabled = true;
    updateButton();
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  }

  function disable() {
    enabled = false;
    updateButton();
    try {
      localStorage.setItem(STORAGE_KEY, '0');
    } catch {
      // ignore
    }
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + 0.35);
    setTimeout(() => {
      if (!enabled && ctx && ctx.state === 'running') ctx.suspend();
    }, 400);
  }

  if (button) {
    button.addEventListener('click', () => {
      if (enabled) disable();
      else enable();
    });
  }

  try {
    if (localStorage.getItem(STORAGE_KEY) === '1') {
      const wake = () => {
        enable();
        removeEventListener('pointerdown', wake);
        removeEventListener('keydown', wake);
      };
      addEventListener('pointerdown', wake, { once: true });
      addEventListener('keydown', wake, { once: true });
    }
  } catch {
    // ignore
  }
  updateButton();

  return {
    hover(i) {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const nowMs = performance.now();
      if (i === lastHoverIdx && nowMs - lastHoverAt < 250) return;
      lastHoverIdx = i;
      lastHoverAt = nowMs;

      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = NOTES[Math.abs(i) % NOTES.length];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      osc.connect(g);
      g.connect(reverb);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 1.25);
    },
    warp() {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;

      // 低频引擎蓄力 + 跃迁释放落点
      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(55, t);
      sub.frequency.exponentialRampToValueAtTime(240, t + 0.85);
      sub.frequency.exponentialRampToValueAtTime(48, t + 1.45);
      subG.gain.setValueAtTime(0.0001, t);
      subG.gain.linearRampToValueAtTime(0.18, t + 0.35);
      subG.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(180, t);
      lp.frequency.exponentialRampToValueAtTime(1400, t + 0.85);
      lp.frequency.exponentialRampToValueAtTime(140, t + 1.45);

      sub.connect(lp);
      lp.connect(subG);
      subG.connect(master);
      subG.connect(reverb);
      sub.start(t);
      sub.stop(t + 1.55);
    },
    dive() {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * 1.15);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.2;
      bp.frequency.setValueAtTime(200, t);
      bp.frequency.exponentialRampToValueAtTime(3000, t + 1.1);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.28, t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);

      src.connect(bp);
      bp.connect(g);
      g.connect(master);
      src.start(t);
      src.stop(t + 1.15);
    },
  };
}
