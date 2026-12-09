// Web Audio API 复古开罗风 + 抽卡拟真音效合成器（零外部素材依赖）

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmEnabled = true;
    this.bgmTimer = null;
    this.bgmStep = 0;
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.bgmEnabled && !this.bgmTimer) {
      this.startBGM();
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) this.stopBGM();
    else if (this.bgmEnabled) this.startBGM();
  }

  toggleBGM() {
    this.bgmEnabled = !this.bgmEnabled;
    if (!this.bgmEnabled) this.stopBGM();
    else if (!this.muted) this.startBGM();
    return this.bgmEnabled;
  }

  // 柔和轻快的 8-bit 星露谷/开罗风田园循环小调（纯 Web Audio 合成，极低音量不刺耳）
  startBGM() {
    if (this.bgmTimer || this.muted || !this.bgmEnabled) return;
    // C 大调五声音阶欢快田园旋律（Hz）
    const melody = [
      523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25,
      440.00, 0, 523.25, 659.25, 587.33, 0, 0, 0,
      523.25, 0, 659.25, 880.00, 783.99, 0, 659.25, 587.33,
      523.25, 587.33, 659.25, 0, 523.25, 0, 0, 0,
    ];
    const bass = [
      261.63, 0, 0, 0, 196.00, 0, 0, 0,
      220.00, 0, 0, 0, 196.00, 0, 0, 0,
      174.61, 0, 0, 0, 261.63, 0, 0, 0,
      196.00, 0, 0, 0, 261.63, 0, 0, 0,
    ];
    this.bgmTimer = setInterval(() => {
      if (this.muted || !this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.bgmStep % melody.length;
      const mFreq = melody[idx];
      const bFreq = bass[idx];
      if (mFreq > 0) this.tone(mFreq, 0.19, 'triangle', 0.022, 0);
      if (bFreq > 0) this.tone(bFreq, 0.34, 'sine', 0.024, 0);
      this.bgmStep += 1;
    }, 290);
  }

  stopBGM() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  tone(freq, duration = 0.08, type = 'square', gainVal = 0.08, delay = 0, slideTo = null) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noise(duration = 0.18, gainVal = 0.08, freqStart = 1800, freqEnd = 420) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount * 0.4);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  click() {
    this.tone(660, 0.045, 'square', 0.05, 0, 880);
  }

  cancel() {
    this.tone(380, 0.06, 'triangle', 0.06, 0, 220);
  }

  coin() {
    this.tone(987.77, 0.06, 'square', 0.045, 0);
    this.tone(1318.5, 0.11, 'square', 0.045, 0.055);
  }

  critCoin() {
    this.tone(1046.5, 0.06, 'square', 0.055, 0);
    this.tone(1318.5, 0.06, 'square', 0.055, 0.05);
    this.tone(1568, 0.14, 'square', 0.06, 0.1);
  }

  build() {
    this.tone(180, 0.08, 'triangle', 0.12, 0, 110);
    this.tone(440, 0.07, 'square', 0.05, 0.05, 587);
  }

  combo() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.11, 'square', 0.055, i * 0.06));
  }

  tear() {
    this.noise(0.28, 0.11, 2600, 620);
    this.tone(320, 0.12, 'triangle', 0.06, 0.04, 680);
  }

  flip() {
    this.noise(0.07, 0.05, 1600, 900);
    this.tone(520, 0.05, 'triangle', 0.045, 0, 740);
  }

  rarity(tier) {
    if (tier === 'UR') {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
      notes.forEach((n, i) => {
        this.tone(n, 0.18, 'square', 0.065, i * 0.065);
        this.tone(n * 0.5, 0.2, 'triangle', 0.06, i * 0.065);
      });
    } else if (tier === 'SSR') {
      const notes = [587.33, 739.99, 880, 1174.66];
      notes.forEach((n, i) => this.tone(n, 0.16, 'square', 0.06, i * 0.07));
    } else if (tier === 'SR') {
      this.tone(523.25, 0.09, 'triangle', 0.065, 0);
      this.tone(783.99, 0.14, 'triangle', 0.065, 0.07);
    } else {
      this.flip();
    }
  }

  fanfare() {
    const melody = [523.25, 523.25, 659.25, 783.99, 659.25, 1046.5];
    const times = [0, 0.1, 0.2, 0.32, 0.48, 0.6];
    melody.forEach((n, i) => this.tone(n, 0.15, 'square', 0.06, times[i]));
  }
}

export const sfx = new SoundEngine();
