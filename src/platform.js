/**
 * 跨平台适配层：无缝兼容「微信小游戏真机/开发者工具（含开放数据域好友榜）」与「电脑浏览器本地预览」
 */

import { CLOUD_SCORE_KEY } from './config.js';

const SHARE_ENTRY_SCENES = new Set([1007, 1008, 1044, 1154, 1155]);

export class PlatformAdapter {
  constructor() {
    this.isWeChat = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
    this.canvas = null;
    this.ctx = null;
    this.sharedCanvas = null;
    this.openDataContext = null;
    this.width = 390;
    this.height = 844;
    this.dpr = 2;
    this.safeTop = 44;
    this.safeBottom = 20;
    this.capsuleRight = 0;

    this._touchHandlers = { start: [], move: [], end: [] };
    this._showHandlers = [];
    this._hideHandlers = [];
    this._pointerDown = false;

    this._hasHidden = false;
    this._ignoreNextShowReset = false;
    this._overlayActionStartedAt = 0;
    this._shareConfigProvider = null;
  }

  init(existingCanvas = null) {
    if (this.isWeChat) {
      this._initWeChat();
    } else {
      this._initWeb(existingCanvas);
    }
    return {
      canvas: this.canvas,
      ctx: this.ctx,
      width: this.width,
      height: this.height,
      dpr: this.dpr
    };
  }

  _initWeChat() {
    let winInfo;
    if (typeof wx.getWindowInfo === 'function') {
      winInfo = wx.getWindowInfo();
    } else {
      winInfo = wx.getSystemInfoSync();
    }

    this.width = winInfo.windowWidth || 375;
    this.height = winInfo.windowHeight || 667;
    this.dpr = Math.min(winInfo.pixelRatio || 2, 3);

    const statusBarHeight = winInfo.statusBarHeight || 24;
    this.safeTop = statusBarHeight + 12;
    if (typeof wx.getMenuButtonBoundingClientRect === 'function') {
      try {
        const menu = wx.getMenuButtonBoundingClientRect();
        if (menu && menu.bottom) {
          this.safeTop = Math.max(this.safeTop, menu.bottom + 8);
          this.capsuleRight = this.width - menu.left + 8;
        }
      } catch (e) {
        // ignore
      }
    }

    const safeArea = winInfo.safeArea;
    if (safeArea && safeArea.bottom) {
      this.safeBottom = Math.max(16, this.height - safeArea.bottom + 8);
    } else {
      this.safeBottom = 20;
    }

    this.canvas = wx.createCanvas();
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx = this.canvas.getContext('2d');
    this.ctx.scale(this.dpr, this.dpr);

    // 初始化微信开放数据域共享画布（用于好友排行榜）
    if (typeof wx.getOpenDataContext === 'function') {
      try {
        this.openDataContext = wx.getOpenDataContext();
        this.sharedCanvas = this.openDataContext.canvas;
        this.syncSharedCanvasSize(this.width - 48, Math.max(300, this.height - 280));
      } catch (e) {
        this.openDataContext = null;
        this.sharedCanvas = null;
      }
    }

    wx.onTouchStart((res) => {
      const t = res.changedTouches && res.changedTouches[0];
      if (!t) return;
      this._emit('start', t.clientX, t.clientY);
    });
    wx.onTouchMove((res) => {
      const t = res.changedTouches && res.changedTouches[0];
      if (!t) return;
      this._emit('move', t.clientX, t.clientY);
    });
    wx.onTouchEnd((res) => {
      const t = res.changedTouches && res.changedTouches[0];
      if (!t) return;
      this._emit('end', t.clientX, t.clientY);
    });

    // 生命周期监听：区分「退出重进 / 点好友分享卡片进入」与「游戏内点分享 / 看广告 / 授权返回」
    if (typeof wx.onHide === 'function') {
      wx.onHide(() => {
        this._hasHidden = true;
        // 若超过 4 秒才切到后台，说明不是刚才那次分享/弹窗触发的，视为正常退出
        if (this._ignoreNextShowReset && Date.now() - this._overlayActionStartedAt > 4000) {
          this._clearInternalOverlayFlag();
        }
        this._hideHandlers.forEach((fn) => {
          try {
            fn();
          } catch (e) {
            // ignore
          }
        });
      });
    }

    if (typeof wx.onShow === 'function') {
      wx.onShow((res) => {
        const scene = Number(res && res.scene);
        const query = (res && res.query) || {};
        const isShareEntry = SHARE_ENTRY_SCENES.has(scene) || query.from === 'share';
        const fromInternalOverlay = this._ignoreNextShowReset && !isShareEntry;

        this._clearInternalOverlayFlag();
        const shouldResetHome = isShareEntry || (this._hasHidden && !fromInternalOverlay);
        this._hasHidden = false;

        this._showHandlers.forEach((fn) => {
          try {
            fn({ res, shouldResetHome, isShareEntry, fromInternalOverlay });
          } catch (e) {
            // ignore
          }
        });
      });
    }

    if (typeof wx.showShareMenu === 'function') {
      try {
        wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] });
      } catch (e) {
        // ignore
      }
    }

    if (typeof wx.onShareAppMessage === 'function') {
      wx.onShareAppMessage(() => {
        this.markInternalOverlayAction();
        return this._buildSharePayload();
      });
    }

    if (typeof wx.onShareTimeline === 'function') {
      wx.onShareTimeline(() => {
        const payload = this._buildSharePayload();
        return {
          title: payload.title,
          imageUrl: payload.imageUrl || '',
          query: payload.query || 'from=share'
        };
      });
    }
  }

  _initWeb(existingCanvas) {
    this.canvas = existingCanvas || document.getElementById('gameCanvas') || document.createElement('canvas');
    if (!this.canvas.parentNode) {
      document.body.appendChild(this.canvas);
    }

    this.width = 390;
    this.height = 800;
    this.dpr = Math.min(window.devicePixelRatio || 2, 3);
    this.safeTop = 26;
    this.safeBottom = 18;
    this.capsuleRight = 0;

    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx = this.canvas.getContext('2d');
    this.ctx.scale(this.dpr, this.dpr);

    const getPos = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * this.width,
        y: ((clientY - rect.top) / rect.height) * this.height
      };
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this._pointerDown = true;
      const pos = getPos(e.clientX, e.clientY);
      this._emit('start', pos.x, pos.y);
    });
    window.addEventListener('pointermove', (e) => {
      if (!this._pointerDown) return;
      const pos = getPos(e.clientX, e.clientY);
      this._emit('move', pos.x, pos.y);
    });
    window.addEventListener('pointerup', (e) => {
      if (!this._pointerDown) return;
      this._pointerDown = false;
      const pos = getPos(e.clientX, e.clientY);
      this._emit('end', pos.x, pos.y);
    });
  }

  onTouchStart(fn) {
    this._touchHandlers.start.push(fn);
  }

  onTouchMove(fn) {
    this._touchHandlers.move.push(fn);
  }

  onTouchEnd(fn) {
    this._touchHandlers.end.push(fn);
  }

  onShow(fn) {
    this._showHandlers.push(fn);
  }

  onHide(fn) {
    this._hideHandlers.push(fn);
  }

  /**
   * 标记即将触发游戏内系统弹层（分享选人 / 激励广告 / 权限弹窗 / 设置页），
   * 返回时停留在当前页面而不重置回首页。
   */
  markInternalOverlayAction() {
    this._ignoreNextShowReset = true;
    this._overlayActionStartedAt = Date.now();
  }

  _clearInternalOverlayFlag() {
    this._ignoreNextShowReset = false;
    this._overlayActionStartedAt = 0;
  }

  setShareConfigProvider(fn) {
    this._shareConfigProvider = typeof fn === 'function' ? fn : null;
  }

  _buildSharePayload(override = {}) {
    const base = this._shareConfigProvider ? (this._shareConfigProvider() || {}) : {};
    const payload = {
      title: override.title || base.title || '这个闹钟越往后越怪！来《停准这一秒》比比谁的总分高！',
      query: override.query || base.query || 'from=share'
    };
    const imageUrl = override.imageUrl !== undefined ? override.imageUrl : base.imageUrl;
    if (imageUrl) {
      payload.imageUrl = imageUrl;
    }
    return payload;
  }

  _emit(type, x, y) {
    const list = this._touchHandlers[type];
    for (let i = 0; i < list.length; i++) {
      list[i](x, y);
    }
  }

  now() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  requestAnimationFrame(cb) {
    if (typeof requestAnimationFrame === 'function') {
      return requestAnimationFrame(cb);
    }
    return setTimeout(() => cb(this.now()), 16);
  }

  getStorage(key, fallback = null) {
    try {
      if (this.isWeChat) {
        const val = wx.getStorageSync(key);
        return val === '' || val === undefined || val === null ? fallback : val;
      }
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  setStorage(key, value) {
    try {
      if (this.isWeChat) {
        wx.setStorageSync(key, value);
      } else {
        window.localStorage.setItem(key, JSON.stringify(value));
      }
    } catch (e) {
      // ignore
    }
  }

  /**
   * 同步开放数据域共享画布尺寸，严格贴合排行榜视口宽高比避免字体拉伸
   */
  syncSharedCanvasSize(logicalW, logicalH) {
    if (!this.sharedCanvas) return;
    const scale = Math.min(this.dpr || 2, 2);
    const pw = Math.max(200, Math.round(logicalW * scale));
    const ph = Math.max(200, Math.round(logicalH * scale));
    if (this.sharedCanvas.width !== pw || this.sharedCanvas.height !== ph) {
      this.sharedCanvas.width = pw;
      this.sharedCanvas.height = ph;
    }
  }

  /**
   * 校验并申请微信隐私协议 + 好友关系授权（scope.WxFriendInteraction）
   * 注意：仅当用户明确拒绝隐私或好友关系授权时才返回 denied，
   * 若基础库不支持 wx.authorize 预授权该 scope，则直接放行由 getFriendCloudStorage 原生触发授权弹窗。
   */
  ensureFriendRankAccess() {
    if (!this.isWeChat) {
      return Promise.resolve({ authorized: true });
    }

    const isUserDenyErr = (err) => {
      const msg = String((err && err.errMsg) || '').toLowerCase();
      return msg.includes('deny') || msg.includes('cancel') || msg.includes('reject') || msg.includes('refuse');
    };

    const checkScope = () => new Promise((resolve) => {
      if (typeof wx.getSetting !== 'function') {
        resolve({ authorized: true });
        return;
      }
      wx.getSetting({
        success: (res) => {
          const auth = (res && res.authSetting) || {};
          const state = auth['scope.WxFriendInteraction'];
          if (state === true) {
            resolve({ authorized: true });
          } else if (state === false) {
            resolve({ authorized: false, denied: true });
          } else if (typeof wx.authorize === 'function') {
            this.markInternalOverlayAction();
            wx.authorize({
              scope: 'scope.WxFriendInteraction',
              success: () => {
                this._clearInternalOverlayFlag();
                resolve({ authorized: true });
              },
              fail: (err) => {
                this._clearInternalOverlayFlag();
                console.warn('[Platform] authorize WxFriendInteraction fail:', err);
                if (isUserDenyErr(err)) {
                  resolve({ authorized: false, denied: true });
                } else {
                  // 部分基础库不支持通过 wx.authorize 预申请该 scope，放行由开放数据域原生拉起授权
                  resolve({ authorized: true });
                }
              }
            });
          } else {
            resolve({ authorized: true });
          }
        },
        fail: () => resolve({ authorized: true })
      });
    });

    if (typeof wx.requirePrivacyAuthorize === 'function') {
      return new Promise((resolve) => {
        this.markInternalOverlayAction();
        wx.requirePrivacyAuthorize({
          success: () => {
            this._clearInternalOverlayFlag();
            checkScope().then(resolve);
          },
          fail: (err) => {
            this._clearInternalOverlayFlag();
            console.warn('[Platform] requirePrivacyAuthorize fail:', err);
            if (isUserDenyErr(err)) {
              resolve({ authorized: false, privacyRejected: true });
            } else {
              checkScope().then(resolve);
            }
          }
        });
      });
    }

    return checkScope();
  }

  /**
   * 引导用户前往小程序设置页开启「微信朋友信息」权限
   */
  openFriendRankSetting() {
    if (!this.isWeChat || typeof wx.openSetting !== 'function') {
      return Promise.resolve({ authorized: false });
    }
    return new Promise((resolve) => {
      this.markInternalOverlayAction();
      wx.openSetting({
        success: (res) => {
          const auth = (res && res.authSetting) || {};
          resolve({ authorized: Boolean(auth['scope.WxFriendInteraction']) });
        },
        fail: () => resolve({ authorized: false })
      });
    });
  }

  /**
   * 将最高分上报至微信好友排行榜托管数据
   */
  submitCloudScore(score) {
    const safeScore = Math.max(0, Math.round(Number(score) || 0));
    if (!this.isWeChat || typeof wx.setUserCloudStorage !== 'function') {
      return Promise.resolve({ ok: false, unsupported: true });
    }
    return new Promise((resolve) => {
      try {
        wx.setUserCloudStorage({
          KVDataList: [
            {
              key: CLOUD_SCORE_KEY,
              value: JSON.stringify({
                wxgame: {
                  score: safeScore,
                  update_time: Math.floor(Date.now() / 1000)
                }
              })
            }
          ],
          success: () => resolve({ ok: true }),
          fail: (err) => {
            console.warn('[Platform] setUserCloudStorage failed:', err);
            resolve({ ok: false, err });
          }
        });
      } catch (e) {
        console.warn('[Platform] setUserCloudStorage exception:', e);
        resolve({ ok: false, err: e });
      }
    });
  }

  /**
   * 通知开放数据域刷新好友排行榜
   */
  requestOpenDataRank(payload = {}) {
    if (this.openDataContext && typeof this.openDataContext.postMessage === 'function') {
      try {
        this.openDataContext.postMessage({
          type: 'SHOW_RANK',
          ...payload
        });
      } catch (e) {
        // ignore
      }
    }
  }

  vibrate(type = 'light', enabled = true) {
    if (!enabled) return;
    if (this.isWeChat && typeof wx.vibrateShort === 'function') {
      try {
        wx.vibrateShort({ type });
      } catch (e) {
        // ignore
      }
    } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ms = type === 'heavy' ? 35 : type === 'medium' ? 20 : 10;
      try {
        navigator.vibrate(ms);
      } catch (e) {
        // ignore
      }
    }
  }

  share(title, opts = {}) {
    if (this.isWeChat && typeof wx.shareAppMessage === 'function') {
      try {
        this.markInternalOverlayAction();
        const payload = this._buildSharePayload({ ...opts, title });
        wx.shareAppMessage(payload);
        return true;
      } catch (e) {
        return false;
      }
    }
    return false;
  }

  createAudioContext() {
    try {
      if (this.isWeChat && typeof wx.createWebAudioContext === 'function') {
        return wx.createWebAudioContext();
      }
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (AC) {
        return new AC();
      }
    } catch (e) {
      // ignore
    }
    return null;
  }
}
