/**
 * 本地持久化存储（最高分、道具库存、训练历史与偏好开关）
 */

const { INITIAL_PROPS } = require('./config.js');

const STORAGE_KEY = 'tingzhun_mp_save_v1';

function defaultData() {
  return {
    bestScore: 0,
    bestRound: 0,
    totalRuns: 0,
    totalPerfects: 0,
    props: Object.assign({}, INITIAL_PROPS),
    soundEnabled: true,
    vibrateEnabled: true,
    history: []
  };
}

function loadSave() {
  try {
    const raw = wx.getStorageSync(STORAGE_KEY);
    const def = defaultData();
    if (!raw || typeof raw !== 'object') return def;
    return Object.assign({}, def, raw, {
      props: Object.assign({}, def.props, raw.props || {}),
      history: Array.isArray(raw.history) ? raw.history : []
    });
  } catch (e) {
    return defaultData();
  }
}

function writeSave(data) {
  try {
    wx.setStorageSync(STORAGE_KEY, data);
  } catch (e) {
    // ignore
  }
}

function useProp(propKey) {
  const data = loadSave();
  if ((data.props[propKey] || 0) <= 0) return { ok: false, data };
  data.props[propKey] -= 1;
  writeSave(data);
  return { ok: true, data };
}

function addProps(pack) {
  const data = loadSave();
  Object.keys(pack).forEach((k) => {
    data.props[k] = (data.props[k] || 0) + pack[k];
  });
  writeSave(data);
  return data;
}

function formatNowShort() {
  const d = new Date();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}月${day}日 ${hh}:${mm}`;
}

function recordRunFinish(totalScore, roundsCleared, perfectsInRun) {
  const data = loadSave();
  data.totalRuns += 1;
  data.totalPerfects += perfectsInRun;

  const isNewBest = totalScore > data.bestScore;
  if (isNewBest) {
    data.bestScore = totalScore;
  }
  if (roundsCleared > data.bestRound) {
    data.bestRound = roundsCleared;
  }

  data.history.unshift({
    id: Date.now(),
    time: formatNowShort(),
    score: totalScore,
    rounds: roundsCleared,
    perfects: perfectsInRun,
    isBest: isNewBest && totalScore > 0
  });
  if (data.history.length > 20) {
    data.history = data.history.slice(0, 20);
  }

  writeSave(data);
  return { data, isNewBest };
}

function toggleSetting(key) {
  const data = loadSave();
  data[key] = !data[key];
  writeSave(data);
  return data;
}

module.exports = {
  loadSave,
  writeSave,
  useProp,
  addProps,
  recordRunFinish,
  toggleSetting
};
