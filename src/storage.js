/**
 * 本地存档管理器（无尽积分版）：保存历史最高分、最高轮数、跨局道具背包与声音/震动偏好
 */

import { INITIAL_PROPS } from './config.js';

const STORAGE_KEY = 'diandian_time_endless_v1';

export class StorageManager {
  constructor(platform) {
    this.platform = platform;
    this.data = this._load();
  }

  _defaultData() {
    return {
      bestScore: 0,
      bestRound: 0,
      totalRuns: 0,
      totalPerfects: 0,
      props: { ...INITIAL_PROPS },
      soundEnabled: true,
      vibrateEnabled: true
    };
  }

  _load() {
    const saved = this.platform.getStorage(STORAGE_KEY, null);
    const def = this._defaultData();
    if (!saved || typeof saved !== 'object') {
      return def;
    }
    return {
      ...def,
      ...saved,
      props: { ...def.props, ...(saved.props || {}) }
    };
  }

  save() {
    this.platform.setStorage(STORAGE_KEY, this.data);
  }

  resetAll() {
    this.data = this._defaultData();
    this.save();
  }

  getPropCount(propKey) {
    return Math.max(0, this.data.props[propKey] || 0);
  }

  useProp(propKey) {
    if (this.getPropCount(propKey) <= 0) return false;
    this.data.props[propKey] -= 1;
    this.save();
    return true;
  }

  addProps(pack) {
    Object.keys(pack).forEach((k) => {
      this.data.props[k] = (this.data.props[k] || 0) + pack[k];
    });
    this.save();
  }

  /**
   * 结束一局无尽挑战时结算历史记录，并同步至微信好友排行榜
   */
  recordRunFinish(totalScore, roundsCleared, perfectsInRun) {
    this.data.totalRuns += 1;
    this.data.totalPerfects += perfectsInRun;

    const isNewBest = totalScore > this.data.bestScore;
    if (isNewBest) {
      this.data.bestScore = totalScore;
    }
    if (roundsCleared > this.data.bestRound) {
      this.data.bestRound = roundsCleared;
    }
    this.save();
    // 只要已有成绩就同步最高分到微信托管数据，避免此前因未授权/弱网漏传导致榜单看不到自己
    if (this.data.bestScore > 0) {
      this.platform.submitCloudScore(this.data.bestScore);
    }
    return { isNewBest, bestScore: this.data.bestScore, bestRound: this.data.bestRound };
  }

  toggleSound() {
    this.data.soundEnabled = !this.data.soundEnabled;
    this.save();
    return this.data.soundEnabled;
  }

  toggleVibrate() {
    this.data.vibrateEnabled = !this.data.vibrateEnabled;
    this.save();
    return this.data.vibrateEnabled;
  }
}
