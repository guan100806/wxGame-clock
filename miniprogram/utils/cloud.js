/**
 * 微信云开发客户端封装（优雅降级：未开通云开发或断网时自动兜底，不阻塞主玩法）
 */

const { CLOUD_CONFIG } = require('./config.js');
const storage = require('./storage.js');

let cloudReady = false;
let cachedProfile = null;

function initCloud() {
  if (!CLOUD_CONFIG.enabled) return false;
  if (typeof wx === 'undefined' || !wx.cloud) return false;
  if (cloudReady) return true;

  try {
    const initOpts = { traceUser: true };
    if (CLOUD_CONFIG.envId) {
      initOpts.env = CLOUD_CONFIG.envId;
    }
    wx.cloud.init(initOpts);
    cloudReady = true;
    return true;
  } catch (e) {
    console.warn('[cloud] init failed:', e);
    return false;
  }
}

async function callRank(action, payload = {}) {
  if (!initCloud()) {
    return { ok: false, unconfigured: true, message: '请先在微信开发者工具开通云开发并部署 rankService' };
  }
  try {
    const res = await wx.cloud.callFunction({
      name: 'rankService',
      data: Object.assign({ action }, payload)
    });
    const result = (res && res.result) || { ok: false, message: '云函数返回为空' };
    if (result.profile) {
      cachedProfile = result.profile;
      const save = storage.loadSave();
      save.openid = result.profile.openid || save.openid;
      save.nickname = result.profile.nickname || save.nickname;
      save.avatarUrl = result.profile.avatarUrl || save.avatarUrl;
      storage.writeSave(save);
    }
    return result;
  } catch (err) {
    console.warn(`[cloud] ${action} error:`, err);
    return {
      ok: false,
      unconfigured: true,
      message: '请先开通微信云开发并右键上传部署 rankService 云函数'
    };
  }
}

function getCachedOpenId() {
  if (cachedProfile && cachedProfile.openid) return cachedProfile.openid;
  const save = storage.loadSave();
  return save.openid || '';
}

async function syncUser(inviterOpenId = '') {
  const save = storage.loadSave();
  return callRank('syncUser', {
    inviterOpenId,
    localBestScore: save.bestScore || 0,
    localBestRound: save.bestRound || 0
  });
}

async function submitScore(score, rounds, perfects) {
  return callRank('submitScore', { score, rounds, perfects });
}

async function getRanks(tab = 'friends') {
  return callRank('getRanks', { tab });
}

async function uploadAvatarAndSaveProfile(nickname, tempAvatarPath) {
  if (!initCloud()) {
    return { ok: false, message: '云开发尚未就绪，请先开通并部署云函数' };
  }

  let avatarFileID = '';
  if (tempAvatarPath && !tempAvatarPath.startsWith('cloud://') && !tempAvatarPath.startsWith('http')) {
    try {
      const openid = getCachedOpenId() || `u_${Date.now()}`;
      const cloudPath = `avatars/${openid}_${Date.now()}.jpg`;
      const up = await wx.cloud.uploadFile({
        cloudPath,
        filePath: tempAvatarPath
      });
      avatarFileID = up.fileID || '';
    } catch (e) {
      console.warn('[cloud] upload avatar failed:', e);
    }
  } else if (tempAvatarPath) {
    avatarFileID = tempAvatarPath;
  }

  return callRank('updateProfile', {
    nickname,
    avatarUrl: avatarFileID
  });
}

module.exports = {
  initCloud,
  getCachedOpenId,
  syncUser,
  submitScore,
  getRanks,
  uploadAvatarAndSaveProfile
};
