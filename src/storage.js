/**
 * 本地存档管理器（纯单机无尽积分版）：保存历史最高分、最高轮数、每局历史战绩与声音/震动偏好
 * （每局道具与看视频次数为单局状态，不跨局持久化，新开一局或退出重进均重置为初始值）
 */

import { INITIAL_PROPS } from './config.js';

const STORAGE_KEY = 'diandian_time_endless_v1';
const MAX_HISTORY_ITEMS = 30;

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
      history: [],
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

    const merged = {
      ...def,
      ...saved,
      history: Array.isArray(saved.history) ? saved.history.slice(0, MAX_HISTORY_ITEMS) : [],
      props: { ...def.props, ...(saved.props || {}) }
    };

    // 兼容旧版本升级：若已有最高分但尚无战绩明细，自动生成一条最佳战绩记录，打开即见
    if (merged.bestScore > 0 && merged.history.length === 0) {
      merged.history.push({
        score: merged.bestScore,
        rounds: merged.bestRound || 0,
        perfects: merged.totalPerfects || 0,
        ts: 0,
        isBest: true
      });
    }

    return merged;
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
   * 结束一局无尽挑战时结算历史记录并写入本地战绩列表
   */
  recordRunFinish(totalScore, roundsCleared, perfectsInRun) {
    this.data.totalRuns += 1;
    this.data.totalPerfects += perfectsInRun;

    const isNewBest = totalScore > this.data.bestScore;
    if (isNewBest) {
      this.data.bestScore = totalScore;
      if (Array.isArray(this.data.history)) {
        this.data.history.forEach((item) => {
          item.isBest = false;
        });
      }
    }
    if (roundsCleared > this.data.bestRound) {
      this.data.bestRound = roundsCleared;
    }

    if (!Array.isArray(this.data.history)) {
      this.data.history = [];
    }
    this.data.history.unshift({
      score: Math.max(0, Math.round(totalScore)),
      rounds: Math.max(0, Math.round(roundsCleared)),
      perfects: Math.max(0, Math.round(perfectsInRun)),
      ts: Date.now(),
      isBest: isNewBest && totalScore > 0
    });
    if (this.data.history.length > MAX_HISTORY_ITEMS) {
      // 截断时确保最高分那条记录不会被挤掉
      const bestIdx = this.data.history.findIndex((h) => h.score === this.data.bestScore && h.score > 0);
      if (bestIdx >= MAX_HISTORY_ITEMS) {
        const [bestEntry] = this.data.history.splice(bestIdx, 1);
        this.data.history = [bestEntry, ...this.data.history.slice(0, MAX_HISTORY_ITEMS - 1)];
      } else {
        this.data.history = this.data.history.slice(0, MAX_HISTORY_ITEMS);
      }
    }

    this.save();
    return { isNewBest, bestScore: this.data.bestScore, bestRound: this.data.bestRound };
  }

  /**
   * 获取排序后的历史战绩列表
   * @param {'best' | 'recent'} sortBy
   */
  getHistoryList(sortBy = 'best') {
    const raw = Array.isArray(this.data.history) ? [...this.data.history] : [];
    if (sortBy === 'recent') {
      return raw.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    }
    return raw.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.rounds !== a.rounds) return b.rounds - a.rounds;
      return (b.ts || 0) - (a.ts || 0);
    });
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
