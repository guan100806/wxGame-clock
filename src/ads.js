/**
 * 微信流量主广告管理器（亲子友好型：激励视频为主 + 首页/选关页温和 Banner）
 * 未开通流量主前默认启用平滑模拟模式，方便开发调试与审核体验；
 * 开通流量主后在 src/config.js 中填入 adUnitId 并将 enableRealAds 设为 true 即可切换真实广告。
 */

import { AD_CONFIG } from './config.js';

export class AdManager {
  constructor(platform) {
    this.platform = platform;
    this.rewardedVideo = null;
    this.bannerAd = null;
    this.bannerVisible = false;
    this._pendingResolve = null;
    this._retryingLoad = false;
    this._isShowingRewarded = false;

    // 模拟广告播放状态（给主渲染循环绘制倒计时浮层）
    this.simState = {
      active: false,
      elapsed: 0,
      duration: AD_CONFIG.simDurationSec,
      reason: ''
    };
  }

  isRealRewardedEnabled() {
    return (
      this.platform.isWeChat &&
      AD_CONFIG.enableRealAds &&
      Boolean(AD_CONFIG.rewardedVideoAdUnitId) &&
      typeof wx.createRewardedVideoAd === 'function'
    );
  }

  isRealBannerEnabled() {
    return (
      this.platform.isWeChat &&
      AD_CONFIG.enableRealAds &&
      Boolean(AD_CONFIG.bannerAdUnitId) &&
      typeof wx.createBannerAd === 'function'
    );
  }

  /**
   * 展示激励视频广告
   * @returns {Promise<{completed: boolean, simulated: boolean, message?: string}>}
   */
  showRewardedVideo(reason = '领取道具补给包') {
    if (this.isRealRewardedEnabled()) {
      return this._showRealRewarded();
    }
    if (!AD_CONFIG.enableSimAdInPreview) {
      // V1.0 过审干净模式：未开通流量主前直接免费发放，绝不弹出假广告或模拟提示
      return Promise.resolve({ completed: true, simulated: false, freeMode: true });
    }
    return this._showSimulatedRewarded(reason);
  }

  /**
   * 提前初始化激励视频实例（微信会自动在后台预拉取广告，点击时秒播更丝滑）
   */
  preloadRewardedVideo() {
    if (!this.isRealRewardedEnabled()) return;
    this._ensureRewardedVideo();
  }

  _ensureRewardedVideo() {
    if (this.rewardedVideo) return this.rewardedVideo;
    this.rewardedVideo = wx.createRewardedVideoAd({
      adUnitId: AD_CONFIG.rewardedVideoAdUnitId
    });
    this.rewardedVideo.onError((err) => {
      console.warn('[AdManager] rewardedVideo error:', err);
      // 若正在自动 load() 重试拉流，不要提前结束本次等待，交由重试链路统一收口
      if (this._pendingResolve && !this._retryingLoad) {
        const fn = this._pendingResolve;
        this._pendingResolve = null;
        this._isShowingRewarded = false;
        fn({ completed: false, simulated: false, message: '广告加载失败，请稍后再试' });
      }
    });
    this.rewardedVideo.onClose((res) => {
      const isEnded = !res || res.isEnded;
      if (this._pendingResolve) {
        const fn = this._pendingResolve;
        this._pendingResolve = null;
        this._retryingLoad = false;
        this._isShowingRewarded = false;
        fn({ completed: Boolean(isEnded), simulated: false });
      }
    });
    return this.rewardedVideo;
  }

  _showRealRewarded() {
    if (this._isShowingRewarded) {
      return Promise.resolve({ completed: false, simulated: false, message: '广告正在加载中…' });
    }
    return new Promise((resolve) => {
      try {
        const video = this._ensureRewardedVideo();
        this._isShowingRewarded = true;
        this._retryingLoad = true;
        this._pendingResolve = resolve;
        this.platform.markInternalOverlayAction();

        video.show()
          .then(() => {
            this._retryingLoad = false;
          })
          .catch(() => {
            // 首次广告尚未缓存完成，主动拉取后再展示一次
            video.load()
              .then(() => {
                this._retryingLoad = false;
                this.platform.markInternalOverlayAction();
                return video.show();
              })
              .catch((err) => {
                console.warn('[AdManager] rewardedVideo retry failed:', err);
                this._retryingLoad = false;
                if (this._pendingResolve) {
                  const fn = this._pendingResolve;
                  this._pendingResolve = null;
                  this._isShowingRewarded = false;
                  fn({ completed: false, simulated: false, message: '暂无可用视频广告，请稍后再试' });
                }
              });
          });
      } catch (e) {
        this._retryingLoad = false;
        this._isShowingRewarded = false;
        resolve({ completed: false, simulated: false, message: '广告组件初始化失败' });
      }
    });
  }

  _showSimulatedRewarded(reason) {
    return new Promise((resolve) => {
      this.simState.active = true;
      this.simState.elapsed = 0;
      this.simState.duration = AD_CONFIG.simDurationSec;
      this.simState.reason = reason;
      this._pendingResolve = resolve;
    });
  }

  /**
   * 推进模拟广告倒计时（在主循环每帧调用）
   */
  update(dtSec) {
    if (!this.simState.active) return;
    this.simState.elapsed += dtSec;
    if (this.simState.elapsed >= this.simState.duration) {
      this.simState.active = false;
      if (this._pendingResolve) {
        const fn = this._pendingResolve;
        this._pendingResolve = null;
        fn({ completed: true, simulated: true });
      }
    }
  }

  cancelSimulated() {
    if (!this.simState.active) return;
    this.simState.active = false;
    if (this._pendingResolve) {
      const fn = this._pendingResolve;
      this._pendingResolve = null;
      fn({ completed: false, simulated: true });
    }
  }

  /**
   * 在首页/选关页底部展示温和 Banner 广告
   */
  showBanner() {
    this.bannerVisible = true;
    if (!this.isRealBannerEnabled()) return;
    try {
      if (!this.bannerAd) {
        const bannerWidth = Math.min(320, this.platform.width - 24);
        this.bannerAd = wx.createBannerAd({
          adUnitId: AD_CONFIG.bannerAdUnitId,
          style: {
            left: Math.round((this.platform.width - bannerWidth) / 2),
            top: this.platform.height - 96,
            width: bannerWidth
          }
        });
        this.bannerAd.onResize((size) => {
          this.bannerAd.style.top = this.platform.height - size.height - 6;
          this.bannerAd.style.left = Math.round((this.platform.width - size.width) / 2);
        });
        this.bannerAd.onError((err) => {
          console.warn('[AdManager] banner error:', err);
        });
      }
      this.bannerAd.show().catch(() => {});
    } catch (e) {
      // ignore
    }
  }

  /**
   * 进入游戏关卡时隐藏 Banner，避免干扰或误触
   */
  hideBanner() {
    this.bannerVisible = false;
    if (this.bannerAd) {
      try {
        this.bannerAd.hide();
      } catch (e) {
        // ignore
      }
    }
  }
}
