/**
 * 跨平台适配层（纯单机合规版）：兼容「微信小游戏真机/开发者工具」与「电脑浏览器本地预览」
 * 不调用任何用户信息或好友关系隐私接口，100% 符合微信单机小游戏审核规范。
 */

const SHARE_ENTRY_SCENES = new Set([1007, 1008, 1044, 1154, 1155]);

export class PlatformAdapter {
  constructor() {
    this.isWeChat = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
    this.canvas = null;
    this.ctx = null;
    this.width = 390;
    this.height = 844;
    this.dpr = 2;
    this.safeTop = 44;
    this.safeBottom = 20;
    this.capsuleRight = 0;

    this._touchHandlers = { start: [], move: [], end: [] };
    this._showHandlers = [];
    this._hideHandlers = [];
    this._updateReadyHandlers = [];
    this._pointerDown = false;

    this._hasHidden = false;
    this._ignoreNextShowReset = false;
    this._overlayActionStartedAt = 0;
    this._shareConfigProvider = null;
    this._gameClubButton = null;
    this._gameClubVisible = false;
    this._updateManager = null;
    this._updateReady = false;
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

    // 生命周期监听：区分「退出重进 / 点好友分享卡片进入」与「游戏内点分享 / 看广告返回」
    if (typeof wx.onHide === 'function') {
      wx.onHide(() => {
        this._hasHidden = true;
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

    this._initUpdateManager();
  }

  /**
   * 微信小游戏新版本自动检测（下载就绪后通知游戏主控弹出游戏同款自定义更新卡片）
   */
  _initUpdateManager() {
    if (typeof wx.getUpdateManager !== 'function') return;
    try {
      const updateManager = wx.getUpdateManager();
      if (!updateManager) return;
      this._updateManager = updateManager;

      if (typeof updateManager.onCheckForUpdate === 'function') {
        updateManager.onCheckForUpdate((res) => {
          if (res && res.hasUpdate) {
            console.log('[Platform] 检测到新版本，正在后台下载…');
          }
        });
      }

      updateManager.onUpdateReady(() => {
        this._updateReady = true;
        this._updateReadyHandlers.forEach((fn) => {
          try {
            fn();
          } catch (e) {
            // ignore
          }
        });
      });

      updateManager.onUpdateFailed(() => {
        console.warn('[Platform] 新版本下载失败，将在下次冷启动时自动重试');
      });
    } catch (e) {
      // ignore
    }
  }

  onUpdateReady(fn) {
    if (typeof fn !== 'function') return;
    this._updateReadyHandlers.push(fn);
    if (this._updateReady) {
      try {
        fn();
      } catch (e) {
        // ignore
      }
    }
  }

  applyUpdate() {
    if (this._updateManager && typeof this._updateManager.applyUpdate === 'function') {
      try {
        this._updateManager.applyUpdate();
        return true;
      } catch (e) {
        console.warn('[Platform] applyUpdate failed:', e);
      }
    }
    return false;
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
   * 标记即将触发游戏内系统弹层（分享选人 / 激励视频广告），返回时留在原页面不重置回首页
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

  /**
   * 同步微信原生「内置游戏圈」按钮的显示与位置（仅在首页无弹窗时展示，切页或弹窗时立即隐藏）
   */
  syncGameClubButton(visible, rect) {
    if (!this.isWeChat || typeof wx.createGameClubButton !== 'function') {
      return false;
    }

    if (!visible) {
      if (this._gameClubButton && this._gameClubVisible) {
        try {
          this._gameClubButton.hide();
        } catch (e) {
          // ignore
        }
        this._gameClubVisible = false;
      }
      return true;
    }

    if (!rect) return true;

    try {
      if (!this._gameClubButton) {
        this._gameClubButton = wx.createGameClubButton({
          type: 'text',
          text: '游戏圈',
          style: {
            left: Math.round(rect.x),
            top: Math.round(rect.y),
            width: Math.round(rect.w),
            height: Math.round(rect.h),
            lineHeight: Math.round(rect.h),
            backgroundColor: '#FFFDF9',
            borderColor: '#E2CEB6',
            borderWidth: 1,
            borderRadius: Math.round(rect.h / 2),
            color: '#6B5647',
            fontSize: 13,
            textAlign: 'center'
          }
        });
        if (this._gameClubButton && typeof this._gameClubButton.onTap === 'function') {
          this._gameClubButton.onTap(() => {
            this.markInternalOverlayAction();
          });
        }
        if (this._gameClubButton && typeof this._gameClubButton.show === 'function') {
          this._gameClubButton.show();
        }
        this._gameClubVisible = true;
      } else if (!this._gameClubVisible) {
        this._gameClubButton.show();
        this._gameClubVisible = true;
      }
      return true;
    } catch (e) {
      console.warn('[Platform] createGameClubButton failed:', e);
      return false;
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
