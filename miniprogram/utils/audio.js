/**
 * 微信小程序轻量程序化音效与短震动工具
 */

let audioCtx = null;

function ensureCtx(enabled) {
  if (!enabled) return null;
  try {
    if (!audioCtx && typeof wx.createWebAudioContext === 'function') {
      audioCtx = wx.createWebAudioContext();
    }
    if (audioCtx && audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      audioCtx.resume();
    }
    return audioCtx;
  } catch (e) {
    return null;
  }
}

function tone(enabled, freq, duration, type = 'sine', volume = 0.14, delay = 0, endFreq = null) {
  const ctx = ensureCtx(enabled);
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
    // 静默兜底
  }
}

function vibrate(type = 'light', enabled = true) {
  if (!enabled) return;
  try {
    wx.vibrateShort({ type });
  } catch (e) {
    // ignore
  }
}

module.exports = {
  playClick(on) { tone(on, 520, 0.06, 'triangle', 0.12, 0, 680); },
  playStart(on) {
    tone(on, 440, 0.09, 'triangle', 0.14, 0, 520);
    tone(on, 660, 0.12, 'triangle', 0.14, 0.07, 780);
  },
  playTick(on, major) { tone(on, major ? 900 : 660, 0.035, 'sine', major ? 0.08 : 0.05, 0, 420); },
  playStop(on) { tone(on, 740, 0.07, 'triangle', 0.16, 0, 480); },
  playTweak(on, deltaCs) { tone(on, 620, 0.07, 'sine', 0.12, 0, deltaCs > 0 ? 820 : 460); },
  playSlow(on) {
    tone(on, 520, 0.16, 'sine', 0.12, 0, 340);
    tone(on, 390, 0.2, 'triangle', 0.1, 0.09, 290);
  },
  playWin(on, stars) {
    const notes = stars >= 3 ? [523, 659, 784, 1047, 1319] : (stars === 2 ? [523, 659, 784, 1047] : [523, 659, 784]);
    notes.forEach((n, idx) => tone(on, n, 0.15, 'triangle', 0.14, idx * 0.07));
  },
  playFail(on) {
    tone(on, 360, 0.14, 'triangle', 0.13, 0, 280);
    tone(on, 270, 0.22, 'triangle', 0.13, 0.13, 190);
  },
  playReward(on) {
    [587, 740, 880, 1175].forEach((n, idx) => tone(on, n, 0.14, 'sine', 0.14, idx * 0.06));
  },
  vibrate
};
