/**
 * 程序化萌趣音效引擎（零外部音频资源依赖，支持微信小游戏 WebAudio 与浏览器 AudioContext）
 */

export class AudioManager {
  constructor(platform, storage) {
    this.platform = platform;
    this.storage = storage;
    this.ctx = null;
  }

  _ensureCtx() {
    if (!this.storage.data.soundEnabled) return null;
    if (!this.ctx) {
      this.ctx = this.platform.createAudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      try {
        this.ctx.resume();
      } catch (e) {
        // ignore
      }
    }
    return this.ctx;
  }

  _tone(freq, duration, type = 'sine', volume = 0.14, delay = 0, endFreq = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (e) {
      // 静默兜底，确保音效异常不影响游戏主循环
    }
  }

  playClick() {
    this._tone(520, 0.06, 'triangle', 0.12, 0, 680);
  }

  playStart() {
    this._tone(440, 0.09, 'triangle', 0.14, 0, 520);
    this._tone(660, 0.12, 'triangle', 0.14, 0.07, 780);
  }

  playTick(isMajor = false) {
    this._tone(isMajor ? 920 : 680, 0.035, 'sine', isMajor ? 0.08 : 0.05, 0, 420);
  }

  playStop() {
    this._tone(740, 0.07, 'triangle', 0.16, 0, 480);
  }

  playCheckpoint() {
    this._tone(587, 0.08, 'sine', 0.14, 0);
    this._tone(880, 0.14, 'triangle', 0.16, 0.06);
  }

  playTweak(deltaCs) {
    if (deltaCs > 0) {
      this._tone(620, 0.07, 'sine', 0.12, 0, 820);
    } else {
      this._tone(620, 0.07, 'sine', 0.12, 0, 460);
    }
  }

  playSlow() {
    this._tone(520, 0.18, 'sine', 0.12, 0, 340);
    this._tone(390, 0.22, 'triangle', 0.10, 0.1, 290);
  }

  playWin(stars = 1) {
    const notes = stars >= 3
      ? [523, 659, 784, 1047, 1319]
      : stars === 2
        ? [523, 659, 784, 1047]
        : [523, 659, 784];

    notes.forEach((n, idx) => {
      this._tone(n, 0.16, 'triangle', 0.15, idx * 0.075);
    });

    // 三星完美追加清脆小闹钟铃声
    if (stars >= 3) {
      for (let i = 0; i < 4; i++) {
        this._tone(1480, 0.06, 'sine', 0.09, 0.42 + i * 0.07, 1620);
      }
    }
  }

  playFail() {
    this._tone(360, 0.14, 'triangle', 0.13, 0, 280);
    this._tone(270, 0.22, 'triangle', 0.13, 0.13, 190);
  }

  playReward() {
    [587, 740, 880, 1175].forEach((n, idx) => {
      this._tone(n, 0.14, 'sine', 0.14, idx * 0.06);
    });
  }
}
