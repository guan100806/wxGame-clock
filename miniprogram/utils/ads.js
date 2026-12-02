/**
 * 微信小程序流量主激励视频适配（V1.0 过审干净模式：未开通流量主前直接免费发放；开通填 ID 后自动切换真实激励视频）
 */

const { AD_CONFIG } = require('./config.js');

let rewardedVideo = null;
let pendingResolve = null;

function isRealRewardedEnabled() {
  return Boolean(
    AD_CONFIG.enableRealAds &&
    AD_CONFIG.rewardedVideoAdUnitId &&
    typeof wx.createRewardedVideoAd === 'function'
  );
}

function isRealBannerEnabled() {
  return Boolean(AD_CONFIG.enableRealAds && AD_CONFIG.bannerAdUnitId);
}

function requestRewardedAction() {
  if (!isRealRewardedEnabled()) {
    return Promise.resolve({ completed: true, freeMode: true });
  }

  return new Promise((resolve) => {
    try {
      if (!rewardedVideo) {
        rewardedVideo = wx.createRewardedVideoAd({
          adUnitId: AD_CONFIG.rewardedVideoAdUnitId
        });
        rewardedVideo.onError(() => {
          if (pendingResolve) {
            const fn = pendingResolve;
            pendingResolve = null;
            fn({ completed: false, message: '视频加载失败，请稍后再试' });
          }
        });
        rewardedVideo.onClose((res) => {
          const isEnded = !res || res.isEnded;
          if (pendingResolve) {
            const fn = pendingResolve;
            pendingResolve = null;
            fn({ completed: Boolean(isEnded) });
          }
        });
      }
      pendingResolve = resolve;
      rewardedVideo.show().catch(() => {
        rewardedVideo.load().then(() => rewardedVideo.show()).catch(() => {
          if (pendingResolve) {
            const fn = pendingResolve;
            pendingResolve = null;
            fn({ completed: false, message: '暂无可用视频广告' });
          }
        });
      });
    } catch (e) {
      resolve({ completed: false, message: '广告组件初始化失败' });
    }
  });
}

module.exports = {
  isRealRewardedEnabled,
  isRealBannerEnabled,
  requestRewardedAction
};
