const { AD_CONFIG, INITIAL_PROPS, JUDGE_CONFIG } = require('../../utils/config.js');
const { formatCs, formatDiffCs, generateRound, getRoundSpeedRate } = require('../../utils/rounds.js');
const storage = require('../../utils/storage.js');
const audio = require('../../utils/audio.js');
const ads = require('../../utils/ads.js');
const cloud = require('../../utils/cloud.js');
const { drawAlarmClock } = require('../../utils/clockPainter.js');

Page({
  data: {
    scene: 'HOME',       // 'HOME' | 'PLAY'
    playPhase: 'READY',  // 'READY' | 'RUNNING' | 'TWEAK' | 'TRANSITION' | 'ELIMINATED'
    modal: '',           // '' | 'HELP' | 'AD_PROMPT' | 'REVIVE' | 'GAME_OVER'

    bestScore: 0,
    bestRound: 0,
    totalRuns: 0,
    soundEnabled: true,
    vibrateEnabled: true,
    props: { adjust10: 3, adjust1: 5, slow: 3 },
    refillsUsed: 0,
    maxRefillsPerRun: JUDGE_CONFIG.maxRefillsPerRun,

    adReady: false,
    showBannerAd: false,
    bannerAdUnitId: AD_CONFIG.bannerAdUnitId,

    roundNum: 1,
    totalScore: 0,
    tierName: '基础热身',
    tierShellColor: '#FF6B6B',
    tierShellDark: '#D94C4C',
    tierBgTint: '#FFF4E6',
    isReverse: false,
    startText: '00.00',
    targetText: '03.00',
    roundTip: '',
    gimmicks: [],
    slowActive: false,
    showFirstGuide: false,

    tweakStars: 1,
    tweakPoints: 10,
    tweakDiffText: '0.00秒',
    lastRoundGain: 0,

    failInfo: {},
    gameOverInfo: {}
  },

  onLoad(options) {
    this._animTime = 0;
    this._lastFrameMs = Date.now();
    this._rafId = null;
    this._canvas = null;
    this._ctx = null;
    this._cw = 260;
    this._ch = 205;

    this._roundCfg = generateRound(1);
    this._elapsedRealSec = 0;
    this._clockCsFloat = 0;
    this._stoppedCs = 0;
    this._currentSpeedRate = 1.0;
    this._lastTickHalfSec = -1;
    this._ringIntensity = 0;
    this._perfectsInRun = 0;
    this._revivesUsed = 0;
    this._refillsUsed = 0;
    this._transitionTimer = null;

    this._syncSaveState();

    // 同步云端身份；若通过好友卡片进入，自动双向绑定为 PK 好友
    const inviter = options && options.inviter ? decodeURIComponent(options.inviter) : '';
    cloud.syncUser(inviter).then((res) => {
      if (res && res.ok && res.boundFriend) {
        const f = res.boundFriend;
        wx.showToast({
          title: `已与好友「${f.nickname}」加入 PK 榜！`,
          icon: 'none',
          duration: 2400
        });
      }
    });
  },

  onShow() {
    this._syncSaveState();
    if (!this.data.modal) {
      this._initCanvas();
    }
  },

  onHide() {
    this._stopLoop();
  },

  onUnload() {
    this._stopLoop();
    if (this._transitionTimer) {
      clearTimeout(this._transitionTimer);
      this._transitionTimer = null;
    }
  },

  onShareAppMessage() {
    const score = this.data.scene === 'PLAY' && this.data.totalScore > 0
      ? this.data.totalScore
      : this.data.bestScore;
    const openid = cloud.getCachedOpenId();
    const query = openid ? `?inviter=${encodeURIComponent(openid)}` : '';
    return {
      title: score > 0
        ? `我在《停准这一秒》拿到 ${score} 分！点开和我加入好友排行榜 PK！`
        : '精准停在 0.00 秒拿 100 分！来《停准这一秒》测测你的手速！',
      path: `/pages/index/index${query}`
    };
  },

  _syncSaveState() {
    const save = storage.loadSave();
    this.setData({
      bestScore: save.bestScore,
      bestRound: save.bestRound,
      totalRuns: save.totalRuns,
      soundEnabled: save.soundEnabled,
      vibrateEnabled: save.vibrateEnabled,
      adReady: ads.isRealRewardedEnabled(),
      showBannerAd: ads.isRealBannerEnabled(),
      bannerAdUnitId: AD_CONFIG.bannerAdUnitId
    });
  },

  _initCanvas() {
    this._stopLoop();
    wx.nextTick(() => {
      const query = wx.createSelectorQuery().in(this);
      query.select('#clockCanvas').fields({ node: true, size: true }).exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const canvas = res[0].node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : 2;
        const w = res[0].width || 260;
        const h = res[0].height || 205;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.scale(dpr, dpr);

        this._canvas = canvas;
        this._ctx = ctx;
        this._cw = w;
        this._ch = h;
        this._lastFrameMs = Date.now();
        this._startLoop();
      });
    });
  },

  _startLoop() {
    if (!this._canvas) return;
    const step = () => {
      const now = Date.now();
      const dt = Math.min(0.05, Math.max(0.004, (now - this._lastFrameMs) / 1000));
      this._lastFrameMs = now;
      this._update(dt);
      this._drawClock();
      if (this._canvas) {
        this._rafId = this._canvas.requestAnimationFrame(step);
      }
    };
    this._rafId = this._canvas.requestAnimationFrame(step);
  },

  _stopLoop() {
    if (this._canvas && this._rafId) {
      try {
        this._canvas.cancelAnimationFrame(this._rafId);
      } catch (e) {
        // ignore
      }
    }
    this._rafId = null;
  },

  _update(dt) {
    this._animTime += dt;
    if (this._ringIntensity > 0) {
      this._ringIntensity = Math.max(0, this._ringIntensity - dt * 0.45);
    }

    if (this.data.scene === 'PLAY' && this.data.playPhase === 'RUNNING') {
      this._elapsedRealSec += dt;
      const baseRate = getRoundSpeedRate(this._roundCfg, this._elapsedRealSec);
      const finalRate = baseRate * (this.data.slowActive ? JUDGE_CONFIG.slowFactor : 1.0);
      this._currentSpeedRate = baseRate;

      const deltaCs = dt * 100 * finalRate;
      if (this._roundCfg.isReverse) {
        this._clockCsFloat = Math.max(0, this._clockCsFloat - deltaCs);
      } else {
        this._clockCsFloat += deltaCs;
      }

      const movedCs = this._roundCfg.isReverse
        ? Math.max(0, this._roundCfg.startCs - this._clockCsFloat)
        : this._clockCsFloat;
      const halfIdx = Math.floor(movedCs / 50);
      if (halfIdx > this._lastTickHalfSec) {
        this._lastTickHalfSec = halfIdx;
        audio.playTick(this.data.soundEnabled, halfIdx % 2 === 0);
      }

      if (this._roundCfg.isReverse && this._clockCsFloat <= 0) {
        this._clockCsFloat = 0;
        this.onPressStop();
      } else if (!this._roundCfg.isReverse && this._clockCsFloat >= 2000) {
        this._clockCsFloat = 2000;
        this.onPressStop();
      }
    }
  },

  _drawClock() {
    if (!this._ctx) return;
    const isHome = this.data.scene === 'HOME';
    const phase = this.data.playPhase;

    if (isHome) {
      drawAlarmClock(this._ctx, this._cw, this._ch, {
        displayCs: Math.round((this._animTime * 100) % 1000),
        targetCs: 500,
        shellColor: '#FF6B6B',
        shellDark: '#D94C4C',
        bellColor: '#FFD166',
        mood: 'idle',
        ringIntensity: (this._animTime % 5) < 0.55 ? 0.55 : 0,
        animTime: this._animTime
      });
      return;
    }

    let wobbleX = 0;
    let wobbleY = 0;
    let wobbleAngle = 0;
    if (phase === 'RUNNING' && this._roundCfg.wobbleAmpX > 0) {
      const t = this._elapsedRealSec * this._roundCfg.wobbleFreq;
      wobbleX = Math.sin(t) * (this._roundCfg.wobbleAmpX * 0.72);
      wobbleY = Math.abs(Math.cos(t * 1.5)) * -5;
      wobbleAngle = Math.sin(t * 0.9) * this._roundCfg.wobbleAngle;
    }

    let mood = 'idle';
    if (phase === 'RUNNING') {
      if (this.data.slowActive || this._currentSpeedRate < 0.92) mood = 'slow';
      else if (this._currentSpeedRate > 1.08) mood = 'fast';
      else if (this._roundCfg.wobbleAmpX > 0) mood = 'wobble';
      else mood = 'running';
    } else if (phase === 'TWEAK' || phase === 'TRANSITION') {
      mood = this.data.tweakStars === 3 ? 'perfect' : 'happy';
    } else if (phase === 'ELIMINATED') {
      mood = 'dizzy';
    }

    drawAlarmClock(this._ctx, this._cw, this._ch, {
      displayCs: phase === 'RUNNING' ? Math.round(this._clockCsFloat) : this._stoppedCs,
      targetCs: this._roundCfg.targetCs,
      shellColor: this._roundCfg.tier.shellColor,
      shellDark: this._roundCfg.tier.shellDark,
      bellColor: this._roundCfg.tier.bellColor,
      mood,
      ringIntensity: this._ringIntensity,
      isReverse: this._roundCfg.isReverse,
      wobbleX,
      wobbleY,
      wobbleAngle,
      speedRate: phase === 'RUNNING' ? this._currentSpeedRate : 1.0,
      slowActive: this.data.slowActive,
      animTime: this._animTime
    });
  },

  // ==================== 交互事件 ====================

  onToggleSound() {
    const save = storage.toggleSetting('soundEnabled');
    this.setData({ soundEnabled: save.soundEnabled });
    if (save.soundEnabled) audio.playClick(true);
    wx.showToast({ title: save.soundEnabled ? '音效已开启' : '音效已关闭', icon: 'none' });
  },

  onToggleVibrate() {
    const save = storage.toggleSetting('vibrateEnabled');
    this.setData({ vibrateEnabled: save.vibrateEnabled });
    audio.playClick(this.data.soundEnabled);
    if (save.vibrateEnabled) audio.vibrate('light', true);
    wx.showToast({ title: save.vibrateEnabled ? '震动已开启' : '震动已关闭', icon: 'none' });
  },

  _setModal(modalName) {
    if (modalName) {
      this._stopLoop();
      this.setData({ modal: modalName });
    } else {
      this.setData({ modal: '' }, () => {
        this._initCanvas();
      });
    }
  },

  onOpenHelp() {
    audio.playClick(this.data.soundEnabled);
    this._setModal('HELP');
  },

  onOpenAgeRating() {
    audio.playClick(this.data.soundEnabled);
    this._setModal('AGE_RATING');
  },

  onStopProp() {
    // 阻止点击弹窗内容区穿透关闭遮罩
  },

  onOpenRecords() {
    audio.playClick(this.data.soundEnabled);
    wx.navigateTo({ url: '/pages/records/records' });
  },

  onCloseModal() {
    audio.playClick(this.data.soundEnabled);
    this._setModal('');
  },

  onBackHome() {
    audio.playClick(this.data.soundEnabled);
    if (this._transitionTimer) {
      clearTimeout(this._transitionTimer);
      this._transitionTimer = null;
    }
    this._ringIntensity = 0;
    this.setData({ scene: 'HOME', modal: '' }, () => {
      this._initCanvas();
    });
  },

  onStartRun() {
    audio.playClick(this.data.soundEnabled);
    this._perfectsInRun = 0;
    this._revivesUsed = 0;
    this._refillsUsed = 0;
    // 每次重新从第 1 轮开始时，重置本局道具与补给次数，保证榜单公平竞技
    this.setData({
      scene: 'PLAY',
      modal: '',
      totalScore: 0,
      refillsUsed: 0,
      props: Object.assign({}, INITIAL_PROPS)
    }, () => {
      this._prepareRound(1);
      this._initCanvas();
    });
  },

  _prepareRound(roundNum) {
    this._roundCfg = generateRound(roundNum);
    this._elapsedRealSec = 0;
    this._clockCsFloat = this._roundCfg.startCs || 0;
    this._stoppedCs = this._roundCfg.startCs || 0;
    this._currentSpeedRate = 1.0;
    this._lastTickHalfSec = -1;
    this._ringIntensity = 0;

    this.setData({
      roundNum,
      playPhase: 'READY',
      slowActive: false,
      tierName: this._roundCfg.tier.name,
      tierShellColor: this._roundCfg.tier.shellColor,
      tierShellDark: this._roundCfg.tier.shellDark,
      tierBgTint: this._roundCfg.tier.bgTint,
      isReverse: this._roundCfg.isReverse,
      startText: this._roundCfg.startText,
      targetText: this._roundCfg.targetText,
      roundTip: this._roundCfg.tip,
      gimmicks: this._roundCfg.gimmicks,
      showFirstGuide: this.data.totalRuns === 0 && roundNum === 1
    });
  },

  _consumeRunProp(key) {
    const cur = this.data.props[key] || 0;
    if (cur <= 0) return false;
    const nextProps = Object.assign({}, this.data.props);
    nextProps[key] = cur - 1;
    this.setData({ props: nextProps });
    return true;
  },

  _tryOpenRefillModal() {
    if (this._refillsUsed >= JUDGE_CONFIG.maxRefillsPerRun) {
      audio.playFail(this.data.soundEnabled);
      wx.showToast({ title: '本局补给礼包已领过 1 次啦，凭实力冲分吧！', icon: 'none' });
      return;
    }
    audio.playClick(this.data.soundEnabled);
    this._setModal('AD_PROMPT');
  },

  onToggleSlow() {
    if (this.data.playPhase !== 'READY') return;
    if (this.data.slowActive) {
      wx.showToast({ title: '本轮已开启 0.5x 慢速练习', icon: 'none' });
      return;
    }
    if (!this._consumeRunProp('slow')) {
      this._tryOpenRefillModal();
      return;
    }
    audio.playSlow(this.data.soundEnabled);
    audio.vibrate('light', this.data.vibrateEnabled);
    this.setData({ slowActive: true });
    wx.showToast({ title: '慢速练习已激活 (0.5x)', icon: 'none' });
  },

  onPressStart() {
    if (this.data.playPhase !== 'READY') return;
    this._elapsedRealSec = 0;
    this._clockCsFloat = this._roundCfg.startCs || 0;
    this._lastTickHalfSec = 0;
    audio.playStart(this.data.soundEnabled);
    audio.vibrate('light', this.data.vibrateEnabled);
    this.setData({ playPhase: 'RUNNING' });
  },

  onPressStop() {
    if (this.data.playPhase !== 'RUNNING') return;
    this._stoppedCs = Math.round(this._clockCsFloat);
    this._clockCsFloat = this._stoppedCs;
    audio.playStop(this.data.soundEnabled);

    const diff = this._stoppedCs - this._roundCfg.targetCs;
    const absDiff = Math.abs(diff);

    if (absDiff > JUDGE_CONFIG.failOverCs) {
      audio.playFail(this.data.soundEnabled);
      audio.vibrate('heavy', this.data.vibrateEnabled);
      const failInfo = {
        targetText: this._roundCfg.targetText,
        stoppedText: formatCs(this._stoppedCs),
        diffText: formatDiffCs(diff)
      };
      this.setData({ playPhase: 'ELIMINATED', failInfo });
      if (this._revivesUsed < JUDGE_CONFIG.maxRevivesPerRun) {
        this._setModal('REVIVE');
      } else {
        this._finishAndShowGameOver(failInfo);
      }
      return;
    }

    audio.vibrate('medium', this.data.vibrateEnabled);
    this._updateTweakView(diff, absDiff);
    this.setData({
      playPhase: 'TWEAK',
      showFirstGuide: this.data.totalRuns === 0 && this.data.roundNum === 1
    });
    if (absDiff === 0) {
      this._ringIntensity = 0.85;
      wx.showToast({ title: '🎯 精准 0.00! +100 分！', icon: 'none' });
    }
  },

  _updateTweakView(diff, absDiff) {
    let stars = 1;
    if (absDiff === JUDGE_CONFIG.perfectCs) stars = 3;
    else if (absDiff <= JUDGE_CONFIG.star2Cs) stars = 2;
    const points = JUDGE_CONFIG.pointsByStars[stars];
    this.setData({
      tweakStars: stars,
      tweakPoints: points,
      tweakDiffText: formatDiffCs(diff)
    });
  },

  onUseTweak(e) {
    if (this.data.playPhase !== 'TWEAK') return;
    const key = e.currentTarget.dataset.key;
    const delta = Number(e.currentTarget.dataset.delta);

    const nextCs = Math.max(0, this._stoppedCs + delta);
    const nextAbsDiff = Math.abs(nextCs - this._roundCfg.targetCs);
    if (nextAbsDiff > JUDGE_CONFIG.failOverCs) {
      wx.showToast({ title: '方向点反啦，往目标数字靠近调哦！', icon: 'none' });
      return;
    }

    if (!this._consumeRunProp(key)) {
      this._tryOpenRefillModal();
      return;
    }

    this._stoppedCs = nextCs;
    this._clockCsFloat = nextCs;
    audio.playTweak(this.data.soundEnabled, delta);
    audio.vibrate('light', this.data.vibrateEnabled);

    const diff = this._stoppedCs - this._roundCfg.targetCs;
    this._updateTweakView(diff, Math.abs(diff));

    if (diff === 0) {
      this._ringIntensity = 0.9;
      audio.playReward(this.data.soundEnabled);
      wx.showToast({ title: '🎯 完美 0.00! 拿满 +100 分！', icon: 'none' });
    }
  },

  onConfirmScore() {
    if (this.data.playPhase !== 'TWEAK') return;
    const stars = this.data.tweakStars;
    const points = this.data.tweakPoints;
    const nextTotal = this.data.totalScore + points;
    if (stars === 3) this._perfectsInRun += 1;

    this._ringIntensity = stars >= 3 ? 1.0 : 0.45;
    audio.playWin(this.data.soundEnabled, stars);
    audio.vibrate(stars >= 3 ? 'heavy' : 'medium', this.data.vibrateEnabled);

    this.setData({
      totalScore: nextTotal,
      lastRoundGain: points,
      playPhase: 'TRANSITION',
      showFirstGuide: false
    });

    this._transitionTimer = setTimeout(() => {
      this._prepareRound(this.data.roundNum + 1);
    }, 750);
  },

  async onClaimPropPack() {
    if (this._refillsUsed >= JUDGE_CONFIG.maxRefillsPerRun) {
      this._setModal('');
      wx.showToast({ title: '本局补给礼包已领过啦', icon: 'none' });
      return;
    }
    audio.playClick(this.data.soundEnabled);
    this._setModal('');
    const res = await ads.requestRewardedAction();
    if (res.completed) {
      this._refillsUsed += 1;
      const nextProps = Object.assign({}, this.data.props);
      Object.keys(AD_CONFIG.rewardPack).forEach((k) => {
        nextProps[k] = (nextProps[k] || 0) + AD_CONFIG.rewardPack[k];
      });
      audio.playReward(this.data.soundEnabled);
      audio.vibrate('medium', this.data.vibrateEnabled);
      this.setData({ props: nextProps, refillsUsed: this._refillsUsed });
      wx.showToast({ title: '本局补给到账！±0.10×3、±0.01×5、慢速×2', icon: 'none', duration: 2200 });
    } else {
      wx.showToast({ title: res.message || '未完整观看，暂未发放道具', icon: 'none' });
    }
  },

  async onConfirmRevive() {
    audio.playClick(this.data.soundEnabled);
    this._setModal('');
    const res = await ads.requestRewardedAction();
    if (res.completed) {
      this._revivesUsed += 1;
      audio.playReward(this.data.soundEnabled);
      audio.vibrate('medium', this.data.vibrateEnabled);
      this._prepareRound(this.data.roundNum);
      wx.showToast({ title: `已保留 ${this.data.totalScore} 分，重测第 ${this.data.roundNum} 轮！`, icon: 'none' });
    } else {
      wx.showToast({ title: res.message || '未能继续本次测评', icon: 'none' });
      this._setModal('REVIVE');
    }
  },

  onDeclineRevive() {
    audio.playClick(this.data.soundEnabled);
    this._finishAndShowGameOver(this.data.failInfo);
  },

  _finishAndShowGameOver(failInfo) {
    const roundsCleared = Math.max(0, this.data.roundNum - 1);
    const outcome = storage.recordRunFinish(this.data.totalScore, roundsCleared, this._perfectsInRun);
    if (outcome.isNewBest && this.data.totalScore > 0) {
      audio.playReward(this.data.soundEnabled);
    }
    // 异步上报本局成绩至云开发排行榜
    cloud.submitScore(this.data.totalScore, roundsCleared, this._perfectsInRun);

    this._stopLoop();
    this.setData({
      bestScore: outcome.data.bestScore,
      bestRound: outcome.data.bestRound,
      totalRuns: outcome.data.totalRuns,
      gameOverInfo: {
        totalScore: this.data.totalScore,
        roundsCleared,
        failedRound: this.data.roundNum,
        perfectsInRun: this._perfectsInRun,
        bestScore: outcome.data.bestScore,
        bestRound: outcome.data.bestRound,
        isNewBest: outcome.isNewBest,
        targetText: failInfo.targetText,
        stoppedText: failInfo.stoppedText
      },
      modal: 'GAME_OVER'
    });
  }
});
