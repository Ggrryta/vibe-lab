// 星谷庄园物语 — 温暖田园风 Web Audio 合成器（四季旋律 + 雨声氛围 + 触感音效，零外部依赖）

const SEASON_SCORES = {
  spring: {
    // G 大调轻快五声田园长笛与木琴（清新明媚）
    tempoMs: 255,
    leadType: 'triangle',
    harmonyType: 'sine',
    leadGain: 0.036,
    harmonyGain: 0.022,
    bassGain: 0.028,
    leadDecay: 0.24,
    // 32步旋律（Hz，0为休止）
    melody: [
      392.00, 0, 493.88, 587.33, 659.25, 0, 587.33, 493.88,
      440.00, 0, 493.88, 587.33, 493.88, 0, 0, 0,
      587.33, 0, 659.25, 783.99, 659.25, 0, 587.33, 493.88,
      440.00, 493.88, 587.33, 0, 392.00, 0, 0, 0,
      783.99, 0, 659.25, 587.33, 659.25, 0, 493.88, 0,
      440.00, 493.88, 523.25, 493.88, 440.00, 0, 0, 0,
      392.00, 440.00, 493.88, 587.33, 659.25, 0, 587.33, 440.00,
      493.88, 0, 440.00, 0, 392.00, 0, 0, 0,
    ],
    harmony: [
      0, 293.66, 0, 392.00, 0, 329.63, 0, 293.66,
      0, 261.63, 0, 329.63, 0, 293.66, 0, 0,
      0, 392.00, 0, 493.88, 0, 392.00, 0, 329.63,
      0, 293.66, 0, 329.63, 0, 246.94, 0, 0,
      0, 493.88, 0, 392.00, 0, 329.63, 0, 293.66,
      0, 261.63, 0, 329.63, 0, 293.66, 0, 0,
      0, 293.66, 0, 392.00, 0, 329.63, 0, 293.66,
      0, 293.66, 0, 261.63, 0, 246.94, 0, 0,
    ],
    bass: [
      196.00, 0, 0, 0, 164.81, 0, 0, 0,
      130.81, 0, 0, 0, 146.83, 0, 0, 0,
      196.00, 0, 0, 0, 164.81, 0, 0, 0,
      146.83, 0, 0, 0, 196.00, 0, 0, 0,
      130.81, 0, 0, 0, 196.00, 0, 0, 0,
      130.81, 0, 0, 0, 146.83, 0, 0, 0,
      196.00, 0, 0, 0, 164.81, 0, 0, 0,
      146.83, 0, 0, 0, 196.00, 0, 0, 0,
    ],
  },
  summer: {
    // D 大调阳光木吉他/拇指琴拨弦（明亮温暖）
    tempoMs: 225,
    leadType: 'triangle',
    harmonyType: 'triangle',
    leadGain: 0.034,
    harmonyGain: 0.018,
    bassGain: 0.028,
    leadDecay: 0.21,
    melody: [
      587.33, 0, 659.25, 739.99, 880.00, 0, 739.99, 659.25,
      587.33, 659.25, 739.99, 0, 659.25, 0, 0, 0,
      739.99, 0, 880.00, 987.77, 880.00, 0, 739.99, 659.25,
      587.33, 0, 493.88, 587.33, 659.25, 0, 0, 0,
      880.00, 0, 739.99, 659.25, 739.99, 0, 587.33, 0,
      493.88, 587.33, 659.25, 739.99, 659.25, 0, 0, 0,
      587.33, 0, 739.99, 880.00, 739.99, 659.25, 587.33, 493.88,
      587.33, 0, 440.00, 0, 587.33, 0, 0, 0,
    ],
    harmony: [
      293.66, 369.99, 440.00, 0, 369.99, 440.00, 293.66, 0,
      246.94, 329.63, 369.99, 0, 329.63, 293.66, 0, 0,
      293.66, 369.99, 440.00, 0, 392.00, 493.88, 392.00, 0,
      329.63, 440.00, 329.63, 0, 293.66, 0, 0, 0,
      392.00, 493.88, 392.00, 0, 293.66, 369.99, 293.66, 0,
      246.94, 329.63, 369.99, 0, 329.63, 440.00, 0, 0,
      293.66, 369.99, 440.00, 0, 392.00, 369.99, 329.63, 0,
      293.66, 329.63, 220.00, 0, 293.66, 0, 0, 0,
    ],
    bass: [
      146.83, 0, 0, 0, 146.83, 0, 0, 0,
      196.00, 0, 0, 0, 220.00, 0, 0, 0,
      146.83, 0, 0, 0, 196.00, 0, 0, 0,
      220.00, 0, 0, 0, 146.83, 0, 0, 0,
      196.00, 0, 0, 0, 146.83, 0, 0, 0,
      123.47, 0, 0, 0, 220.00, 0, 0, 0,
      146.83, 0, 0, 0, 196.00, 0, 0, 0,
      220.00, 0, 0, 0, 146.83, 0, 0, 0,
    ],
  },
  autumn: {
    // A 小调 / F 大调柔和三拍子秋日华尔兹（醇厚微醺）
    tempoMs: 310,
    leadType: 'sine',
    harmonyType: 'triangle',
    leadGain: 0.04,
    harmonyGain: 0.017,
    bassGain: 0.03,
    leadDecay: 0.36,
    // 36步（12小节 3/4 拍）
    melody: [
      440.00, 0, 523.25, 659.25, 0, 587.33,
      523.25, 493.88, 440.00, 392.00, 0, 0,
      349.23, 0, 440.00, 523.25, 0, 493.88,
      440.00, 0, 392.00, 329.63, 0, 0,
      523.25, 0, 587.33, 659.25, 0, 523.25,
      493.88, 440.00, 392.00, 440.00, 0, 0,
    ],
    harmony: [
      0, 261.63, 329.63, 0, 261.63, 329.63,
      0, 246.94, 329.63, 0, 246.94, 293.66,
      0, 220.00, 261.63, 0, 220.00, 261.63,
      0, 196.00, 261.63, 0, 196.00, 246.94,
      0, 261.63, 329.63, 0, 220.00, 329.63,
      0, 246.94, 293.66, 0, 220.00, 261.63,
    ],
    bass: [
      110.00, 0, 0, 110.00, 0, 0,
      196.00, 0, 0, 196.00, 0, 0,
      174.61, 0, 0, 174.61, 0, 0,
      130.81, 0, 0, 164.81, 0, 0,
      174.61, 0, 0, 130.81, 0, 0,
      196.00, 0, 0, 110.00, 0, 0,
    ],
  },
  winter: {
    // 晶莹钢片琴/八音盒（静谧空灵）
    tempoMs: 360,
    leadType: 'sine',
    harmonyType: 'sine',
    leadGain: 0.032,
    harmonyGain: 0.015,
    bassGain: 0.022,
    leadDecay: 0.55,
    celesta: true,
    melody: [
      659.25, 0, 783.99, 0, 1046.50, 0, 987.77, 0,
      783.99, 0, 659.25, 0, 587.33, 0, 0, 0,
      523.25, 0, 659.25, 0, 783.99, 0, 659.25, 0,
      587.33, 0, 493.88, 0, 523.25, 0, 0, 0,
    ],
    harmony: [
      0, 392.00, 0, 523.25, 0, 493.88, 0, 392.00,
      0, 329.63, 0, 392.00, 0, 293.66, 0, 0,
      0, 329.63, 0, 392.00, 0, 329.63, 0, 293.66,
      0, 246.94, 0, 293.66, 0, 261.63, 0, 0,
    ],
    bass: [
      130.81, 0, 0, 0, 164.81, 0, 0, 0,
      196.00, 0, 0, 0, 146.83, 0, 0, 0,
      110.00, 0, 0, 0, 174.61, 0, 0, 0,
      196.00, 0, 0, 0, 130.81, 0, 0, 0,
    ],
  },
};

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.rainGain = null;
    this.rainSource = null;

    this.muted = false;
    this.bgmEnabled = true;
    this.season = 'spring';
    this.weather = 'sunny';
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.unlocked = false;

    this._noiseBuffer = null;
    this._bindAutoUnlock();
  }

  _bindAutoUnlock() {
    if (typeof window === 'undefined') return;
    const handler = () => {
      this.unlock();
      if (this.unlocked) {
        window.removeEventListener('pointerdown', handler);
        window.removeEventListener('keydown', handler);
      }
    };
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('keydown', handler, { passive: true });
  }

  unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    if (!this.muted && this.bgmEnabled && !this.bgmTimer) {
      this.startBGM(this.season);
    }
    this._syncRainBed();
    return true;
  }

  _ensureContext() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0.0001 : 0.9;
      this.masterGain.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmEnabled ? 0.72 : 0.0001;
      this.bgmGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 1.0;
      this.sfxGain.connect(this.masterGain);

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.0001;
      this.rainGain.connect(this.masterGain);

      // 预烘焙 2 秒循环粉红风格白噪用于雨声与自然音效
      const len = Math.floor(this.ctx.sampleRate * 2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        ch[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.14) * 1.4));
      }
      this._noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  isMuted() {
    return this.muted;
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0001 : 0.9, now, 0.04);
    }
    if (this.muted) {
      this.stopBGM();
      this._syncRainBed();
    } else {
      this._ensureContext();
      if (this.bgmEnabled) this.startBGM(this.season);
      this._syncRainBed();
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = !!enabled;
    if (this.ctx && this.bgmGain) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(this.bgmEnabled ? 0.72 : 0.0001, now, 0.08);
    }
    if (!this.bgmEnabled) {
      this.stopBGM();
    } else if (!this.muted && this.unlocked) {
      this.startBGM(this.season);
    }
    return this.bgmEnabled;
  }

  toggleBGM() {
    return this.setBgmEnabled(!this.bgmEnabled);
  }

  setSeason(season) {
    const valid = SEASON_SCORES[season] ? season : 'spring';
    if (valid === this.season && this.bgmTimer) return;
    this.season = valid;
    if (!this.muted && this.bgmEnabled && this.unlocked) {
      this.stopBGM();
      this.bgmStep = 0;
      this.startBGM(valid);
    }
  }

  setWeather(weather) {
    this.weather = weather || 'sunny';
    this._syncRainBed();
  }

  updateEnvironment(season, weather) {
    if (season) this.setSeason(season);
    if (weather) this.setWeather(weather);
  }

  _syncRainBed() {
    const shouldRain = !this.muted && this.unlocked && (this.weather === 'rain' || this.weather === 'storm');
    if (!this.ctx || !this.rainGain) return;
    const now = this.ctx.currentTime;

    if (shouldRain) {
      if (!this.rainSource && this._noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this._noiseBuffer;
        src.loop = true;

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = this.weather === 'storm' ? 1450 : 1050;

        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 260;

        src.connect(hp);
        hp.connect(lp);
        lp.connect(this.rainGain);
        src.start();
        this.rainSource = src;
      }
      const target = this.weather === 'storm' ? 0.09 : 0.055;
      this.rainGain.gain.cancelScheduledValues(now);
      this.rainGain.gain.setTargetAtTime(target, now, 0.4);
    } else {
      this.rainGain.gain.cancelScheduledValues(now);
      this.rainGain.gain.setTargetAtTime(0.0001, now, 0.35);
      if (this.rainSource) {
        const old = this.rainSource;
        this.rainSource = null;
        setTimeout(() => {
          try { old.stop(); old.disconnect(); } catch {}
        }, 900);
      }
    }
  }

  startBGM(season = this.season) {
    if (this.muted || !this.bgmEnabled) return;
    const valid = SEASON_SCORES[season] ? season : 'spring';
    this.season = valid;
    if (this.bgmTimer) this.stopBGM();
    const score = SEASON_SCORES[valid];

    this.bgmTimer = setInterval(() => {
      if (this.muted || !this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.bgmStep % score.melody.length;
      const mFreq = score.melody[idx];
      const hFreq = score.harmony[idx];
      const bFreq = score.bass[idx];

      if (mFreq > 0) {
        this._bgmNote(mFreq, score.leadDecay, score.leadType, score.leadGain, 0);
        if (score.celesta) {
          // 冬日八音盒泛音闪烁
          this._bgmNote(mFreq * 2, score.leadDecay * 0.7, 'sine', score.leadGain * 0.25, 0.005);
        }
      }
      if (hFreq > 0) {
        this._bgmNote(hFreq, score.leadDecay * 0.9, score.harmonyType, score.harmonyGain, 0.01);
      }
      if (bFreq > 0) {
        this._bgmNote(bFreq, score.leadDecay * 1.65, 'sine', score.bassGain, 0);
      }
      this.bgmStep += 1;
    }, score.tempoMs);
  }

  stopBGM() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  _bgmNote(freq, duration, type, gainVal, delay = 0) {
    if (!this.ctx || !this.bgmGain) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  _tone(freq, duration = 0.09, type = 'triangle', gainVal = 0.08, delay = 0, slideTo = null) {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  _noise(duration = 0.12, gainVal = 0.07, filterType = 'bandpass', freqStart = 1200, freqEnd = 450, delay = 0) {
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx || !this.sfxGain || !this._noiseBuffer) return;
    const now = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), now + duration);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now, Math.random() * 0.8, duration + 0.02);
  }

  // 统一调度入口（同时兼容 play('hoe') 与 playSfx('hoe') 与具名方法）
  play(name, opts) {
    if (this.muted || !name) return;
    if (typeof this[name] === 'function') {
      this[name](opts);
      return;
    }
    // 兼容常见别名与契约键名
    const alias = {
      click: 'uiClick',
      cancel: 'error',
      plant: 'seed',
      tilled: 'hoe',
      till: 'hoe',
      wood: 'chop',
      rock: 'mine',
      fish_cast: 'cast',
      fish_bite: 'bite',
      fish_catch: 'catch',
      fish_escape: 'escape',
      bundle: 'levelUp',
      upgrade: 'levelUp',
      packTear: 'tear',
      cardFlip: 'flip',
      pet: 'heart',
      gift: 'heart',
      dawn: 'rooster',
      morning: 'rooster',
      blip: 'dialogueBlip',
      talk: 'dialogueBlip',
    };
    const mapped = alias[name];
    if (mapped && typeof this[mapped] === 'function') {
      this[mapped](opts);
    }
  }

  playSfx(name, opts) {
    this.play(name, opts);
  }

  // ===== 触感田园音效库 =====

  hoe() {
    // 铁锄入土：低沉土块声 + 短促砂砾摩擦
    this._tone(165, 0.085, 'triangle', 0.14, 0, 72);
    this._noise(0.09, 0.085, 'bandpass', 950, 320, 0.01);
  }

  water() {
    // 浇水：轻快水花 + 清亮气泡音
    this._noise(0.18, 0.075, 'bandpass', 1800, 750, 0);
    this._tone(480, 0.06, 'sine', 0.045, 0.02, 720);
    this._tone(620, 0.07, 'sine', 0.04, 0.075, 920);
  }

  seed() {
    // 播撒种子：清脆轻巧两声点落
    this._tone(540, 0.04, 'triangle', 0.065, 0, 760);
    this._tone(680, 0.045, 'triangle', 0.055, 0.045, 880);
  }

  harvest() {
    // 收获作物：星露谷经典弹性「啵-叮！」
    this._tone(420, 0.065, 'sine', 0.095, 0, 740);
    this._tone(784, 0.09, 'triangle', 0.085, 0.055, 1046.5);
  }

  chop() {
    // 砍树：浑厚木头撞击 + 清脆木屑声
    this._tone(145, 0.09, 'triangle', 0.15, 0, 68);
    this._tone(290, 0.045, 'square', 0.04, 0, 140);
    this._noise(0.075, 0.07, 'bandpass', 1350, 480, 0.012);
  }

  mine() {
    // 采石：清脆金属镐击 + 碎石声
    this._tone(1320, 0.06, 'triangle', 0.08, 0, 980);
    this._tone(1980, 0.045, 'sine', 0.05, 0.005, 1650);
    this._noise(0.1, 0.065, 'highpass', 1400, 600, 0.015);
  }

  coin() {
    // 金币清脆叮当
    this._tone(987.77, 0.065, 'triangle', 0.075, 0);
    this._tone(1318.51, 0.13, 'sine', 0.085, 0.055);
  }

  ship() {
    // 投入出货箱：木箱合盖 + 暖音提示
    this._tone(190, 0.08, 'triangle', 0.11, 0, 115);
    this._tone(587.33, 0.08, 'sine', 0.06, 0.06);
    this._tone(880.00, 0.12, 'sine', 0.06, 0.12);
  }

  cast() {
    // 抛竿：轻盈呼啸 + 落水咕咚
    this._noise(0.14, 0.055, 'bandpass', 700, 2200, 0);
    this._tone(360, 0.08, 'sine', 0.065, 0.13, 190);
    this._tone(520, 0.06, 'sine', 0.04, 0.18, 690);
  }

  bite() {
    // 鱼咬钩！双连急促水花 + 亮音警报
    this._tone(880, 0.06, 'square', 0.06, 0, 1175);
    this._tone(1175, 0.09, 'square', 0.065, 0.07, 1568);
    this._noise(0.1, 0.07, 'bandpass', 1700, 650, 0.02);
  }

  catch() {
    // 钓鱼成功欢呼四连音
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this._tone(n, 0.14, 'triangle', 0.08, i * 0.065);
      this._tone(n * 1.5, 0.09, 'sine', 0.03, i * 0.065 + 0.015);
    });
  }

  escape() {
    // 鱼儿脱钩：水花轻溅 + 柔和下行叹息音
    this._noise(0.14, 0.06, 'bandpass', 1200, 420, 0);
    this._tone(440, 0.11, 'triangle', 0.065, 0.02, 260);
    this._tone(260, 0.14, 'sine', 0.055, 0.11, 175);
  }

  build() {
    // 木工建造落成：两声敲木锤 + 轻快完工音
    this._tone(160, 0.075, 'triangle', 0.13, 0, 88);
    this._tone(185, 0.075, 'triangle', 0.12, 0.085, 96);
    this._tone(523.25, 0.1, 'triangle', 0.065, 0.16);
    this._tone(659.25, 0.14, 'sine', 0.07, 0.23);
  }

  levelUp() {
    // 升级 / 收集包完成：温暖金色田园和弦号角
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
    notes.forEach((n, i) => {
      this._tone(n, 0.22, 'triangle', 0.075, i * 0.075);
      this._tone(n * 0.5, 0.26, 'sine', 0.05, i * 0.075);
    });
  }

  heart() {
    // 村民好感/爱抚动物：柔甜竖琴双音
    this._tone(659.25, 0.12, 'sine', 0.075, 0);
    this._tone(880.0, 0.18, 'sine', 0.08, 0.075);
    this._tone(1046.5, 0.16, 'triangle', 0.045, 0.14);
  }

  rooster() {
    // 清晨公鸡打鸣（柔和温暖不刺耳的晨晓提示）
    this._tone(620, 0.08, 'triangle', 0.055, 0, 860);
    this._tone(860, 0.09, 'triangle', 0.06, 0.09, 720);
    this._tone(740, 0.07, 'triangle', 0.055, 0.19, 980);
    this._tone(980, 0.24, 'sine', 0.06, 0.27, 680);
  }

  dialogueBlip(opts) {
    // 对话打字轻叩木音（支持按角色微调音高）
    const base = typeof opts === 'number' ? opts : (opts && opts.pitch ? opts.pitch : 480);
    const jitter = (Math.random() - 0.5) * 44;
    this._tone(base + jitter, 0.032, 'triangle', 0.036, 0, base + jitter + 35);
  }

  uiClick() {
    // 橡木按钮轻点
    this._tone(560, 0.035, 'triangle', 0.055, 0, 740);
  }

  error() {
    // 温和提示音（精力不足/金币不够）
    this._tone(240, 0.075, 'triangle', 0.07, 0, 185);
    this._tone(185, 0.09, 'triangle', 0.065, 0.075, 145);
  }

  step() {
    // 轻微脚步声（极低音量）
    this._noise(0.035, 0.022, 'lowpass', 520, 260, 0);
  }

  sleep() {
    // 入睡摇篮柔和下行三音
    this._tone(523.25, 0.24, 'sine', 0.055, 0);
    this._tone(440.0, 0.24, 'sine', 0.05, 0.16);
    this._tone(349.23, 0.38, 'sine', 0.05, 0.32);
  }

  // ===== 抽卡与派工专属触感音效 =====

  foilCrinkle(speedOrOpts = 0.5) {
    // 速度调制 ASMR 铝箔揉搓音：随真实拖拽速度 (0..1) 实时变化颗粒密度与频段！
    const s = typeof speedOrOpts === 'number'
      ? speedOrOpts
      : (speedOrOpts && typeof speedOrOpts.speed === 'number'
          ? speedOrOpts.speed
          : (speedOrOpts && typeof speedOrOpts.progress === 'number' ? speedOrOpts.progress : 0.5));
    const v = Math.max(0.05, Math.min(1, s));
    const f1 = 2400 + v * 2600;
    const f2 = 1200 + v * 1200;
    const dur = 0.026 + (1 - v) * 0.022;
    this._noise(dur, 0.042 + v * 0.045, 'highpass', f1, f2, 0);
    // 细碎金属箔二次爆点（高速拖拽更密集清脆）
    this._noise(0.018, 0.028 + v * 0.032, 'bandpass', f1 * 1.15, f2 * 0.9, 0.014);
    this._tone(780 + v * 720, 0.02, 'triangle', 0.016 + v * 0.014, 0.003, 980 + v * 680);
  }

  packRip() {
    // 两段式物理撕裂："shhhhh—SNAP!" + 暖金星光溢出
    // Stage 1: 高频铝箔撕开摩擦
    this._noise(0.16, 0.11, 'bandpass', 3800, 1400, 0);
    this._noise(0.12, 0.075, 'highpass', 2800, 1800, 0.04);
    // Stage 2: 末段脆断 SNAP + 金光微颤
    this._noise(0.05, 0.125, 'bandpass', 4800, 1100, 0.14);
    this._tone(310, 0.065, 'triangle', 0.095, 0.135, 860);
    this._tone(987.77, 0.18, 'sine', 0.05, 0.16, 1318.51);
    this._tone(1479.98, 0.24, 'sine', 0.036, 0.2);
  }

  cardSlide() {
    // 丝绒质感厚麻纹卡纸从袋口滑出声
    this._noise(0.12, 0.062, 'bandpass', 1400, 560, 0);
    this._noise(0.06, 0.032, 'lowpass', 900, 420, 0.04);
    this._tone(320, 0.065, 'triangle', 0.038, 0.015, 510);
  }

  anticipationHum(rarityOrOpts = 'SR') {
    // 高稀有度卡背悬念停顿的上升和声微鸣（SR / SSR / UR）
    const r = typeof rarityOrOpts === 'string'
      ? rarityOrOpts
      : (rarityOrOpts && rarityOrOpts.rarity ? rarityOrOpts.rarity : 'SR');
    if (r === 'UR') {
      this._tone(196.0, 0.56, 'sine', 0.058, 0, 293.66);
      this._tone(392.0, 0.54, 'triangle', 0.042, 0.04, 587.33);
      this._tone(783.99, 0.44, 'sine', 0.032, 0.14, 1174.66);
      this._tone(1174.66, 0.28, 'sine', 0.022, 0.3, 1567.98);
    } else if (r === 'SSR') {
      this._tone(220.0, 0.44, 'sine', 0.052, 0, 293.66);
      this._tone(440.0, 0.4, 'triangle', 0.036, 0.05, 587.33);
      this._tone(880.0, 0.3, 'sine', 0.026, 0.16, 1174.66);
    } else if (r === 'SR') {
      this._tone(261.63, 0.3, 'sine', 0.042, 0, 329.63);
      this._tone(523.25, 0.28, 'triangle', 0.03, 0.04, 659.25);
    }
  }

  expPop(stepOrOpts = 0) {
    // 级联经验胶囊飞入等级条时的逐级递增清脆音阶！
    const step = typeof stepOrOpts === 'number'
      ? stepOrOpts
      : (stepOrOpts && typeof stepOrOpts.step === 'number' ? stepOrOpts.step : 0);
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const freq = scale[Math.max(0, step) % scale.length];
    this._tone(freq, 0.11, 'triangle', 0.062, 0);
    this._tone(freq * 1.5, 0.08, 'sine', 0.026, 0.02);
  }

  radarFill() {
    // 五维能力雷达图由中心展开时的轻灵晶莹竖琴滑音
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    notes.forEach((n, i) => {
      this._tone(n, 0.14, 'sine', 0.032, i * 0.032);
    });
  }

  tear() {
    this.packRip();
  }

  flip() {
    // 翻开名士卡面：厚卡纸清脆翻转
    this._noise(0.07, 0.052, 'bandpass', 1900, 880, 0);
    this._tone(520, 0.055, 'triangle', 0.055, 0, 820);
  }

  rarity(tierOrOpts) {
    if (this._suppressRarityUntil && performance.now() < this._suppressRarityUntil) return;
    // 电影级稀有度揭晓和弦（兼容字符串或 { rarity: 'SSR' }）
    const tier = typeof tierOrOpts === 'string'
      ? tierOrOpts
      : (tierOrOpts && tierOrOpts.rarity ? tierOrOpts.rarity : 'N');
    if (tier === 'UR') {
      // 传说 UR：暖金九和弦宽广上升 + 晶莹星辰泛音
      this._tone(130.81, 0.85, 'sine', 0.075, 0);
      this._tone(196.00, 0.78, 'triangle', 0.05, 0.04);
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98, 2093.0];
      notes.forEach((n, i) => {
        this._tone(n, 0.34, 'triangle', 0.075, i * 0.062);
        this._tone(n * 0.5, 0.38, 'sine', 0.045, i * 0.062);
        this._tone(n * 2, 0.18, 'sine', 0.022, i * 0.062 + 0.02);
      });
    } else if (tier === 'SSR') {
      // 史诗 SSR：琥珀金华彩三和弦上扬 + 闪耀泛音
      this._tone(146.83, 0.62, 'sine', 0.068, 0);
      const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98];
      notes.forEach((n, i) => {
        this._tone(n, 0.25, 'triangle', 0.075, i * 0.062);
        this._tone(n * 0.5, 0.26, 'sine', 0.045, i * 0.062);
      });
    } else if (tier === 'SR') {
      // 稀有 SR：星紫竖琴四连清音
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        this._tone(n, 0.18, 'triangle', 0.065, i * 0.058);
        this._tone(n * 1.5, 0.12, 'sine', 0.022, i * 0.058 + 0.015);
      });
    } else if (tier === 'R') {
      this._tone(523.25, 0.1, 'triangle', 0.06, 0);
      this._tone(659.25, 0.14, 'sine', 0.065, 0.06);
    } else {
      this.flip();
    }
  }

  starUp() {
    // 重复名士升星（1★→5★）欢庆和弦
    const notes = [659.25, 783.99, 987.77, 1318.51];
    notes.forEach((n, i) => {
      this._tone(n, 0.18, 'triangle', 0.075, i * 0.06);
      this._tone(n * 1.5, 0.12, 'sine', 0.03, i * 0.06 + 0.02);
    });
  }

  assign() {
    // 派工上岗轻快木笛确认音
    this._tone(440, 0.06, 'triangle', 0.065, 0, 587.33);
    this._tone(659.25, 0.1, 'sine', 0.065, 0.055);
  }

  combo() {
    // 触发建筑相性连携提示音
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this._tone(n, 0.13, 'triangle', 0.065, i * 0.055));
  }
}
