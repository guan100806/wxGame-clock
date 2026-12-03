/**
 * 《停准这一秒》无尽积分挑战版 核心主控与场景状态机（v1.0.5 创意怪招 + 黄金翻倍版）
 * 场景：HOME（首页）、RANK（个人历史战绩）、PLAY（无尽轮次挑战与微调）
 * 弹窗：HELP（玩法说明）、AD_PROMPT（道具补给）、REVIVE（超差淘汰时每局限 1 次看视频复活）、BUFF_REWARD（黄金翻倍轮惊喜 Buff）、GAME_OVER（总分结算与炫耀）
 */

import { AD_CONFIG, COLORS, COMBO_CONFIG, GAME_INFO, GOLDEN_BUFFS, INITIAL_PROPS, JUDGE_CONFIG, MILESTONE_TITLES } from './config.js';
import { formatCs, formatDiffCs, generateRound, getRoundSpeedRate } from './rounds.js';
import { drawCartoonAlarmClock } from './clockRenderer.js';
import { DEMO_CATEGORIES, DemoShowcaseController } from './demoShowcase.js';
import { ParticleSystem } from './particles.js';
import { generateShareCardImage } from './shareCard.js';
import { UIRegistry, drawCandyButton, drawCard, drawGimmickIcon, drawStar, drawStarsRow, drawWrappedText, roundRect } from './ui.js';

function formatRecordTime(ts) {
  if (!ts) return '历史最佳纪录';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '历史记录';
  const pad2 = (n) => String(n).padStart(2, '0');
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export class TimeTapGame {
  constructor(platform, storage, audio, ads) {
    this.platform = platform;
    this.storage = storage;
    this.audio = audio;
    this.ads = ads;

    this.ui = new UIRegistry();
    this.particles = new ParticleSystem();
    this.demoParticles = new ParticleSystem();
    this.demoShowcase = new DemoShowcaseController(this.audio, this.demoParticles);

    this.scene = 'HOME'; // 'HOME' | 'RANK' | 'GUIDE' | 'PLAY'
    this.modal = null;   // null | 'HELP' | 'AD_PROMPT' | 'REVIVE' | 'BUFF_REWARD' | 'GAME_OVER' | 'UPDATE_READY'
    this.guideTab = 'DEMO'; // 'DEMO' | 'RULES'
    this._demoStageCenter = { x: 195, y: 270 };

    this.animTime = 0;
    this.lastFrameMs = 0;
    this.toast = { text: '', life: 0, maxLife: 2.0 };

    // 无尽单局状态（每次新开一局或退出重进均重置道具、连击、Buff 与看视频次数）
    this.roundNum = 1;
    this.totalScore = 0;
    this.perfectsInRun = 0;
    this.comboStreak = 0;
    this.activeBuff = null;       // null | 'shield' | 'magnet'（本轮生效）
    this.nextRoundBuff = null;    // null | 'shield' | 'magnet'（下一轮生效）
    this.pendingBuffReward = null;
    this.milestoneBanner = { text: '', life: 0, maxLife: 3.2 };
    this.unlockedMilestones = new Set();
    this.revivesUsed = 0;
    this.propRefillsUsed = 0;
    this.runProps = { ...INITIAL_PROPS };
    this.roundCfg = generateRound(1);

    // 单轮计时状态
    this.playPhase = 'READY'; // 'READY' | 'RUNNING' | 'TWEAK' | 'TRANSITION' | 'ELIMINATED'
    this.elapsedRealSec = 0;
    this.clockCsFloat = 0;
    this.stoppedCs = 0;
    this.slowActive = false;
    this.currentSpeedRate = 1.0;
    this.spinAngle = 0;
    this.lastTickHalfSec = -1;
    this.ringIntensity = 0;
    this.transitionTimer = 0;
    this.lastRoundGain = 0;

    // 结算与淘汰信息
    this.failInfo = null;
    this.gameOverInfo = null;

    // 个人历史战绩排序方式：'best'（按高分排名） | 'recent'（按最新时间）
    this.recordsSortBy = 'best';

    // 新版本更新就绪标记（若玩家正在计时则等空闲/回首页后再温和弹出）
    this._pendingUpdatePrompt = false;

    this._bindEvents();
  }

  _bindEvents() {
    this.platform.onTouchStart((x, y) => {
      this.ui.handleTouchStart(x, y);
    });
    this.platform.onTouchEnd((x, y) => {
      this.ui.handleTouchEnd(x, y);
    });

    // 右上角菜单转发 & 朋友圈默认分享配置（始终使用首页风 5:4 精美封面）
    this.platform.setShareConfigProvider(() => this._buildDefaultShareConfig());

    // 退出重新进入或从好友分享卡片打开时，统一回到首页重新开始
    this.platform.onShow(({ shouldResetHome }) => {
      if (shouldResetHome) {
        this.resetToHome();
      }
    });

    // 新版本在后台下载就绪后，展示与游戏画风一致的暖奶油糖果更新弹窗
    this.platform.onUpdateReady(() => {
      if (this.scene === 'PLAY' && this.playPhase === 'RUNNING') {
        this._pendingUpdatePrompt = true;
      } else if (!this.modal) {
        this.modal = 'UPDATE_READY';
      } else {
        this._pendingUpdatePrompt = true;
      }
    });
  }

  start() {
    this.lastFrameMs = this.platform.now();
    this._syncBannerVisibility();
    this.ads.preloadRewardedVideo();
    const tick = (nowMs) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;
      this.update(dt);
      this.render();
      this.platform.requestAnimationFrame(tick);
    };
    this.platform.requestAnimationFrame(tick);
  }

  showToast(text, duration = 2.0) {
    this.toast.text = text;
    this.toast.life = duration;
    this.toast.maxLife = duration;
  }

  _buildDefaultShareConfig() {
    const best = this.storage.data.bestScore || 0;
    const title = best > 0
      ? `我在《停准这一秒》最高拿了 ${best} 分！越往后闹钟越怪，敢来破纪录吗？`
      : '精准停在 0.00 秒拿 100 分！来《停准这一秒》测测你的手速！';
    const imageUrl = generateShareCardImage({ score: best, isRunBoast: false });
    return { title, imageUrl, query: 'from=share' };
  }

  _triggerShare(title, opts = {}) {
    const score = opts.score !== undefined ? opts.score : (this.storage.data.bestScore || 0);
    const isRunBoast = Boolean(opts.isRunBoast);
    const imageUrl = generateShareCardImage({ score, isRunBoast });
    if (!this.platform.share(title, { imageUrl, query: 'from=share' })) {
      this.showToast('微信小游戏真机中将直接拉起好友转发卡片！');
    }
  }

  _syncBannerVisibility() {
    if (this.scene === 'HOME' || this.scene === 'RANK') {
      this.ads.showBanner();
    } else {
      this.ads.hideBanner();
    }
  }

  _resetRunProps() {
    this.runProps = { ...INITIAL_PROPS };
    this.propRefillsUsed = 0;
  }

  getRunPropCount(propKey) {
    return Math.max(0, (this.runProps && this.runProps[propKey]) || 0);
  }

  useRunProp(propKey) {
    if (this.getRunPropCount(propKey) <= 0) return false;
    this.runProps[propKey] -= 1;
    return true;
  }

  addRunProps(pack) {
    Object.keys(pack).forEach((k) => {
      this.runProps[k] = (this.runProps[k] || 0) + pack[k];
    });
  }

  canRefillPropsInRun() {
    return this.propRefillsUsed < JUDGE_CONFIG.maxPropRefillsPerRun;
  }

  _getCurrentFailOverCs() {
    return this.activeBuff === 'shield' ? JUDGE_CONFIG.shieldFailOverCs : JUDGE_CONFIG.failOverCs;
  }

  _getComboBonus(streak) {
    if (streak < 2) return 0;
    return COMBO_CONFIG.bonusByStreak[streak] || COMBO_CONFIG.maxBonus;
  }

  _isAmbushTriggered() {
    if (this.playPhase !== 'RUNNING' || !this.roundCfg.ambush) return false;
    return this.roundCfg.isReverse
      ? this.clockCsFloat <= this.roundCfg.targetCs + this.roundCfg.ambush.triggerRemainCs
      : this.clockCsFloat >= this.roundCfg.targetCs - this.roundCfg.ambush.triggerRemainCs;
  }

  _getFakeoutStyle() {
    if (this.playPhase !== 'RUNNING' || !this.roundCfg.fakeout) return null;
    if (this.elapsedRealSec < this.roundCfg.fakeout.afterSec) return null;
    return this.roundCfg.fakeout.style;
  }

  _checkMilestoneUnlock() {
    let newest = null;
    for (let i = 0; i < MILESTONE_TITLES.length; i++) {
      const m = MILESTONE_TITLES[i];
      if (this.totalScore >= m.score && !this.unlockedMilestones.has(m.score)) {
        this.unlockedMilestones.add(m.score);
        newest = m;
      }
    }
    if (newest) {
      this.milestoneBanner.text = newest.text;
      this.milestoneBanner.life = 3.2;
      this.milestoneBanner.maxLife = 3.2;
      this.particles.burstConfetti(this.platform.width / 2, this.platform.safeTop + 72, 34);
    }
  }

  /**
   * 静默重置到首页初始状态（用于退出重进 / 好友通过分享链接打开）
   */
  resetToHome() {
    this.scene = 'HOME';
    this.modal = null;
    this.playPhase = 'READY';
    this.roundNum = 1;
    this.totalScore = 0;
    this.perfectsInRun = 0;
    this.comboStreak = 0;
    this.activeBuff = null;
    this.nextRoundBuff = null;
    this.pendingBuffReward = null;
    this.milestoneBanner = { text: '', life: 0, maxLife: 3.2 };
    this.unlockedMilestones = new Set();
    this.revivesUsed = 0;
    this._resetRunProps();
    this.failInfo = null;
    this.gameOverInfo = null;
    this.spinAngle = 0;
    this.ringIntensity = 0;
    this.transitionTimer = 0;
    this.particles.clear();
    this.demoParticles.clear();
    this._syncBannerVisibility();
  }

  goHome() {
    this.audio.playClick();
    this.resetToHome();
  }

  goRank() {
    this.audio.playClick();
    this.scene = 'RANK';
    this.modal = null;
    this.ringIntensity = 0;
    this._syncBannerVisibility();
  }

  goGuide(tab = 'DEMO') {
    this.scene = 'GUIDE';
    this.modal = null;
    this.guideTab = tab;
    this.ringIntensity = 0;
    if (tab === 'DEMO') {
      const stageCx = this.platform.width / 2;
      const stageCy = this.platform.safeTop + 230;
      this._demoStageCenter = { x: stageCx, y: stageCy };
      this.demoShowcase.selectDemo('ambush', stageCx, stageCy);
    } else {
      this.audio.playClick();
    }
    this._syncBannerVisibility();
  }

  /**
   * 开启一局全新的无尽挑战（从第 startRound 轮起，默认第 1 轮；道具、连击、Buff 与广告机会均重置为初始状态）
   */
  startNewRun(startRound = 1) {
    this.roundNum = Math.max(1, startRound);
    this.totalScore = 0;
    this.perfectsInRun = 0;
    this.comboStreak = 0;
    this.activeBuff = null;
    this.nextRoundBuff = null;
    this.pendingBuffReward = null;
    this.milestoneBanner = { text: '', life: 0, maxLife: 3.2 };
    this.unlockedMilestones = new Set();
    this.revivesUsed = 0;
    this._resetRunProps();
    this.failInfo = null;
    this.gameOverInfo = null;
    this.scene = 'PLAY';
    this.modal = null;
    this.particles.clear();
    this._prepareRound(this.roundNum);
    this._syncBannerVisibility();
  }

  _prepareRound(roundNum, reuseExistingCfg = false, preserveActiveBuff = false) {
    this.roundNum = roundNum;
    if (!reuseExistingCfg) {
      this.roundCfg = generateRound(roundNum);
      if (!preserveActiveBuff) {
        this.activeBuff = this.nextRoundBuff;
        this.nextRoundBuff = null;
      }
    }
    this.playPhase = 'READY';
    this.elapsedRealSec = 0;
    this.clockCsFloat = this.roundCfg.startCs || 0;
    this.stoppedCs = this.roundCfg.startCs || 0;
    this.slowActive = false;
    this.currentSpeedRate = 1.0;
    this.spinAngle = 0;
    this.lastTickHalfSec = -1;
    this.ringIntensity = 0;
    this.transitionTimer = 0;
  }

  // ==================== 游玩操作逻辑 ====================

  onPressStartTimer() {
    if (this.playPhase !== 'READY') return;
    this.playPhase = 'RUNNING';
    this.elapsedRealSec = 0;
    this.clockCsFloat = this.roundCfg.startCs || 0;
    this.lastTickHalfSec = 0;
    this.audio.playStart();
    this.platform.vibrate('light', this.storage.data.vibrateEnabled);
  }

  onPressStopTimer() {
    if (this.playPhase !== 'RUNNING') return;
    this.stoppedCs = Math.round(this.clockCsFloat);
    this.clockCsFloat = this.stoppedCs;
    this.audio.playStop();

    let diff = this.stoppedCs - this.roundCfg.targetCs;
    let absDiff = Math.abs(diff);
    let magnetSnapped = false;

    // 🧲 磁力吸盘 Buff：误差 <= 0.05 秒直接自动吸进 0.00！
    if (this.activeBuff === 'magnet' && absDiff > 0 && absDiff <= JUDGE_CONFIG.magnetSnapCs) {
      this.stoppedCs = this.roundCfg.targetCs;
      this.clockCsFloat = this.stoppedCs;
      diff = 0;
      absDiff = 0;
      magnetSnapped = true;
    }

    const failOverCs = this._getCurrentFailOverCs();
    const mult = this.roundCfg.scoreMultiplier || 1;

    // 核心淘汰规则：停表瞬间误差 > 容错线（常规 0.50 秒，护盾 0.70 秒），直接淘汰
    if (absDiff > failOverCs) {
      this.playPhase = 'ELIMINATED';
      this.audio.playFail();
      this.platform.vibrate('heavy', this.storage.data.vibrateEnabled);
      this.failInfo = {
        diffCs: diff,
        absDiffCs: absDiff,
        failOverCs,
        targetCs: this.roundCfg.targetCs,
        stoppedCs: this.stoppedCs
      };
      this.particles.addPopup(this.platform.width / 2, this.platform.height * 0.36, `超差 ${formatDiffCs(diff)}!`, COLORS.danger, 20);

      if (this.revivesUsed < JUDGE_CONFIG.maxRevivesPerRun) {
        this.modal = 'REVIVE';
      } else {
        this._finishRunAndShowGameOver();
      }
      return;
    }

    // 在容错范围内：进入微调确认窗口（可直接使用道具凑满分）
    this.playPhase = 'TWEAK';
    this.platform.vibrate('medium', this.storage.data.vibrateEnabled);
    if (magnetSnapped) {
      this.ringIntensity = 0.9;
      this.audio.playCheckpoint();
      this.particles.burstSparkles(this.platform.width / 2, this.platform.height * 0.42, COLORS.starGold, 28);
      this.particles.addPopup(this.platform.width / 2, this.platform.height * 0.34, '🧲 吸溜！自动吸进 0.00！', COLORS.sunDark, 21);
    } else if (diff === 0) {
      this.ringIntensity = 0.75;
      this.particles.burstSparkles(this.platform.width / 2, this.platform.height * 0.42, COLORS.starGold, 22);
      this.particles.addPopup(this.platform.width / 2, this.platform.height * 0.35, `精准 0.00! +${100 * mult}分!`, COLORS.sunDark, 21);
    } else if (this.activeBuff === 'shield' && absDiff > JUDGE_CONFIG.failOverCs) {
      this.particles.burstSparkles(this.platform.width / 2, this.platform.height * 0.42, COLORS.mint, 18);
      this.particles.addPopup(this.platform.width / 2, this.platform.height * 0.35, '🛡️ 护盾稳稳接住啦！', COLORS.mintDark, 19);
    } else if (this.roundCfg.fakeout && this.elapsedRealSec >= this.roundCfg.fakeout.afterSec) {
      this.particles.addPopup(this.platform.width / 2, this.platform.height * 0.35, '🎭 没被戏精骗到，稳！', '#D96B00', 18);
    }
  }

  onToggleSlowProp() {
    if (this.playPhase !== 'READY') return;
    if (this.slowActive) {
      this.showToast('本轮已开启蜗牛慢放 0.5x');
      return;
    }
    if (this.getRunPropCount('slow') <= 0) {
      this.openAdPrompt();
      return;
    }
    this.useRunProp('slow');
    this.slowActive = true;
    this.audio.playSlow();
    this.platform.vibrate('light', this.storage.data.vibrateEnabled);
    this.particles.burstSparkles(this.platform.width / 2, this.platform.height * 0.44, COLORS.sky, 14);
    this.showToast('蜗牛慢放已开启！本轮计时 0.5 倍速');
  }

  onUseTweakProp(propKey, deltaCs) {
    if (this.playPhase !== 'TWEAK') return;
    if (this.getRunPropCount(propKey) <= 0) {
      this.openAdPrompt();
      return;
    }

    const nextCs = Math.max(0, this.stoppedCs + deltaCs);
    const nextAbsDiff = Math.abs(nextCs - this.roundCfg.targetCs);
    const failOverCs = this._getCurrentFailOverCs();
    // 防误操作保护：防止点反方向把自己调出淘汰线
    if (nextAbsDiff > failOverCs) {
      this.showToast('方向点反啦，往目标数字靠近的方向调哦！');
      return;
    }

    this.useRunProp(propKey);
    this.stoppedCs = nextCs;
    this.clockCsFloat = nextCs;
    this.audio.playTweak(deltaCs);
    this.platform.vibrate('light', this.storage.data.vibrateEnabled);

    const label = deltaCs > 0 ? `+${(deltaCs / 100).toFixed(2)}` : `${(deltaCs / 100).toFixed(2)}`;
    const color = deltaCs > 0 ? COLORS.mintDark : COLORS.skyDark;
    this.particles.addPopup(this.platform.width / 2, this.platform.height * 0.37, label, color, 20);

    if (nextCs === this.roundCfg.targetCs) {
      const mult = this.roundCfg.scoreMultiplier || 1;
      this.ringIntensity = 0.9;
      this.audio.playCheckpoint();
      this.particles.burstSparkles(this.platform.width / 2, this.platform.height * 0.42, COLORS.starGold, 24);
      this.particles.addPopup(this.platform.width / 2, this.platform.height * 0.32, `完美 0.00! +${100 * mult}分!`, COLORS.sunDark, 22);
    }
  }

  onConfirmScore() {
    if (this.playPhase !== 'TWEAK') return;
    const { absDiff, stars, points, multiplier } = this._evaluateCurrentTweak();

    // 完美连击加分：连续停进 <= 0.10 秒续上连击，第 2 连击起送 +20 / +30 / +40 / +50 暴击加分
    if (absDiff <= COMBO_CONFIG.maxDiffCs) {
      this.comboStreak += 1;
    } else {
      this.comboStreak = 0;
    }
    const comboBonus = this._getComboBonus(this.comboStreak);
    const totalGain = points + comboBonus;

    this.totalScore += totalGain;
    if (stars === 3) {
      this.perfectsInRun += 1;
    }
    this.lastRoundGain = totalGain;
    this.ringIntensity = stars >= 3 ? 1.0 : 0.45;
    this.audio.playWin(stars);
    this.platform.vibrate(stars >= 3 ? 'heavy' : 'medium', this.storage.data.vibrateEnabled);

    const W = this.platform.width;
    const H = this.platform.height;
    this.particles.burstConfetti(W / 2, H * 0.4, stars >= 3 ? 52 : 26);
    const mainPopup = stars === 3
      ? (multiplier > 1 ? `🌟 翻倍完美 +${points} 分！` : '完美 +100 分！')
      : `+${points} 分！`;
    this.particles.addPopup(
      W / 2,
      H * 0.33,
      mainPopup,
      stars === 3 ? COLORS.sunDark : COLORS.mintDark,
      24
    );
    if (comboBonus > 0) {
      this.particles.addPopup(W / 2, H * 0.41, `🔥 ${this.comboStreak}连击 暴击 +${comboBonus} 分！`, '#E65100', 19);
    }

    // 检查是否跨过单局实时俏皮段位里程碑
    this._checkMilestoneUnlock();

    // 🌟 黄金翻倍轮通关：随机抽取 1 个俏皮惊喜 Buff，并弹出醒目夸夸祝贺卡！
    if (this.roundCfg.isGolden) {
      const buff = GOLDEN_BUFFS[Math.floor(Math.random() * GOLDEN_BUFFS.length)];
      if (buff.type === 'gift_props') {
        this.addRunProps({ slow: 1, adjust10: 1, adjust1: 1 });
      } else {
        this.nextRoundBuff = buff.type;
      }
      this.pendingBuffReward = buff;
      this.playPhase = 'TRANSITION';
      this.transitionTimer = 9999;
      this.modal = 'BUFF_REWARD';
      this.audio.playReward();
      this.particles.burstConfetti(W / 2, H * 0.36, 48);
      return;
    }

    // 普通轮：短暂庆祝后自动进入下一轮（无尽模式流畅衔接）
    this.playPhase = 'TRANSITION';
    this.transitionTimer = 0.72;
  }

  onAcceptBuffReward() {
    this.audio.playClick();
    this.modal = null;
    this.pendingBuffReward = null;
    this._prepareRound(this.roundNum + 1);
  }

  openAdPrompt() {
    this.audio.playClick();
    if (!this.canRefillPropsInRun()) {
      this.showToast('本局道具补给次数已用完', 2.0);
      return;
    }
    this.modal = 'AD_PROMPT';
  }

  async onConfirmWatchPropAd() {
    if (this._watchingAd) return;
    if (!this.canRefillPropsInRun()) {
      this.modal = null;
      this.showToast('本局道具补给次数已用完', 2.0);
      return;
    }
    this._watchingAd = true;
    this.audio.playClick();
    this.modal = null;
    try {
      const res = await this.ads.showRewardedVideo('领取道具大礼包');
      if (res.completed) {
        this.propRefillsUsed += 1;
        this.addRunProps(AD_CONFIG.rewardPack);
        this.audio.playReward();
        this.platform.vibrate('medium', this.storage.data.vibrateEnabled);
        this.particles.burstSparkles(this.platform.width / 2, this.platform.height * 0.5, COLORS.starGold, 24);
        const p = AD_CONFIG.rewardPack;
        this.showToast(`补给到账！±0.10×${p.adjust10}、±0.01×${p.adjust1}、蜗牛×${p.slow}`, 2.4);
      } else {
        this.showToast(res.message || '未完整观看视频，暂未发放道具');
      }
    } finally {
      this._watchingAd = false;
    }
  }

  async onConfirmWatchReviveAd() {
    if (this._watchingAd) return;
    this._watchingAd = true;
    this.audio.playClick();
    this.modal = null;
    try {
      const res = await this.ads.showRewardedVideo('复活并保留总分');
      if (res.completed) {
        this.revivesUsed += 1;
        this.audio.playReward();
        this.platform.vibrate('medium', this.storage.data.vibrateEnabled);
        // 保留总分与本轮护盾/磁力 Buff，重新生成本轮目标并恢复 READY 状态
        this._prepareRound(this.roundNum, false, true);
        this.particles.burstSparkles(this.platform.width / 2, this.platform.height * 0.42, COLORS.mint, 26);
        this.showToast(`复活成功！保留 ${this.totalScore} 分继续第 ${this.roundNum} 轮！`, 2.4);
      } else {
        this.showToast(res.message || '未完整观看视频，未能复活');
        this.modal = 'REVIVE';
      }
    } finally {
      this._watchingAd = false;
    }
  }

  onDeclineRevive() {
    this.audio.playClick();
    this._finishRunAndShowGameOver();
  }

  _finishRunAndShowGameOver() {
    const roundsCleared = Math.max(0, this.roundNum - 1);
    const outcome = this.storage.recordRunFinish(this.totalScore, roundsCleared, this.perfectsInRun);
    this.gameOverInfo = {
      totalScore: this.totalScore,
      roundsCleared,
      failedRound: this.roundNum,
      perfectsInRun: this.perfectsInRun,
      failInfo: this.failInfo,
      ...outcome
    };
    this.modal = 'GAME_OVER';
    if (outcome.isNewBest && this.totalScore > 0) {
      this.particles.burstConfetti(this.platform.width / 2, this.platform.height * 0.34, 60);
      this.audio.playReward();
    }
  }

  _evaluateCurrentTweak() {
    const diff = this.stoppedCs - this.roundCfg.targetCs;
    const absDiff = Math.abs(diff);
    const failOverCs = this._getCurrentFailOverCs();
    let stars = 1;
    if (absDiff === JUDGE_CONFIG.perfectCs) {
      stars = 3;
    } else if (absDiff <= JUDGE_CONFIG.star2Cs) {
      stars = 2;
    } else if (absDiff <= failOverCs) {
      stars = 1;
    } else {
      stars = 0;
    }
    const multiplier = this.roundCfg.scoreMultiplier || 1;
    const basePoints = JUDGE_CONFIG.pointsByStars[stars] || 0;
    const points = basePoints * multiplier;
    return { diff, absDiff, stars, basePoints, multiplier, points };
  }

  // ==================== 主循环更新 ====================

  update(dt) {
    this.animTime += dt;
    this.particles.update(dt);
    this.ads.update(dt);

    if (this.toast.life > 0) {
      this.toast.life = Math.max(0, this.toast.life - dt);
    }

    if (this.milestoneBanner.life > 0) {
      this.milestoneBanner.life = Math.max(0, this.milestoneBanner.life - dt);
    }

    if (this.ringIntensity > 0) {
      this.ringIntensity = Math.max(0, this.ringIntensity - dt * 0.48);
    }

    if (this.scene === 'GUIDE' && this.guideTab === 'DEMO' && !this.modal) {
      this.demoShowcase.update(dt, this._demoStageCenter.x, this._demoStageCenter.y);
      return;
    }

    if (this.scene === 'PLAY' && this.playPhase === 'TRANSITION') {
      // 黄金轮惊喜 Buff 弹窗开启时暂停倒计时，等待玩家亲手点击收下惊喜
      if (this.modal === 'BUFF_REWARD') {
        return;
      }
      this.transitionTimer -= dt;
      if (this.transitionTimer <= 0) {
        this._prepareRound(this.roundNum + 1);
      }
      return;
    }

    if (this.scene === 'PLAY' && this.playPhase === 'RUNNING' && !this.ads.simState.active) {
      this.elapsedRealSec += dt;
      const baseRate = getRoundSpeedRate(this.roundCfg, this.elapsedRealSec, this.clockCsFloat);
      const slowMult = this.slowActive ? JUDGE_CONFIG.slowFactor : 1.0;
      const finalRate = baseRate * slowMult;
      this.currentSpeedRate = baseRate;

      if (this.roundCfg.spinSpeed) {
        this.spinAngle += this.roundCfg.spinSpeed * slowMult * dt;
      }

      const deltaCs = dt * 100 * finalRate;
      if (this.roundCfg.isReverse) {
        this.clockCsFloat = Math.max(0, this.clockCsFloat - deltaCs);
      } else {
        this.clockCsFloat += deltaCs;
      }

      // 每经过 0.5 秒响一次清脆机械滴答节拍
      const movedCs = this.roundCfg.isReverse
        ? Math.max(0, this.roundCfg.startCs - this.clockCsFloat)
        : this.clockCsFloat;
      const halfSecIndex = Math.floor(movedCs / 50);
      if (halfSecIndex > this.lastTickHalfSec) {
        this.lastTickHalfSec = halfSecIndex;
        this.audio.playTick(halfSecIndex % 2 === 0);
      }

      // 边界自动停表防呆保护
      if (this.roundCfg.isReverse && this.clockCsFloat <= 0) {
        this.clockCsFloat = 0;
        this.onPressStopTimer();
      } else if (!this.roundCfg.isReverse && this.clockCsFloat >= 2000) {
        this.clockCsFloat = 2000;
        this.onPressStopTimer();
      }
    }
  }

  // ==================== 渲染总控 ====================

  render() {
    const ctx = this.platform.ctx;
    const W = this.platform.width;
    const H = this.platform.height;

    this.ui.clear();
    this._drawBackground(ctx, W, H);

    // 同步微信原生「内置游戏圈」按钮显隐：仅在首页且无任何弹窗/遮罩时显示
    const showGameClub = this.scene === 'HOME' && !this.modal && !this.ads.simState.active;
    const gameClubRect = { x: 86, y: this.platform.safeTop + 2, w: 64, h: 30 };
    this.platform.syncGameClubButton(showGameClub, gameClubRect);

    if (this.scene === 'HOME') {
      this._renderHome(ctx, W, H);
    } else if (this.scene === 'RANK') {
      this._renderRank(ctx, W, H);
    } else if (this.scene === 'GUIDE') {
      this._renderGuide(ctx, W, H);
    } else if (this.scene === 'PLAY') {
      this._renderPlay(ctx, W, H);
    }

    this.particles.render(ctx);

    if (this.modal === 'HELP') {
      this._renderHelpModal(ctx, W, H);
    } else if (this.modal === 'AGE_RATING') {
      this._renderAgeRatingModal(ctx, W, H);
    } else if (this.modal === 'AD_PROMPT') {
      this._renderAdPromptModal(ctx, W, H);
    } else if (this.modal === 'REVIVE') {
      this._renderReviveModal(ctx, W, H);
    } else if (this.modal === 'BUFF_REWARD') {
      this._renderBuffRewardModal(ctx, W, H);
    } else if (this.modal === 'GAME_OVER') {
      this._renderGameOverModal(ctx, W, H);
    } else if (this.modal === 'UPDATE_READY') {
      this._renderUpdateModal(ctx, W, H);
    } else if (this._pendingUpdatePrompt && this.scene === 'HOME') {
      this._pendingUpdatePrompt = false;
      this.modal = 'UPDATE_READY';
      this._renderUpdateModal(ctx, W, H);
    }

    if (this.ads.simState.active) {
      this._renderSimAdOverlay(ctx, W, H);
    }

    if (this.milestoneBanner.life > 0) {
      this._renderMilestoneBanner(ctx, W);
    }

    if (this.toast.life > 0) {
      this._renderToast(ctx, W);
    }
  }

  _drawBackground(ctx, W, H) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    if (this.scene === 'PLAY') {
      grad.addColorStop(0, this.roundCfg.tier.bgTint);
      grad.addColorStop(1, '#FFF8EE');
    } else {
      grad.addColorStop(0, '#FFFBF4');
      grad.addColorStop(1, '#F9ECDB');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    if (this.scene === 'PLAY') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      const bubbles = [
        { x: W * 0.14, y: H * 0.14, r: 34 },
        { x: W * 0.88, y: H * 0.22, r: 46 },
        { x: W * 0.1, y: H * 0.72, r: 42 },
        { x: W * 0.86, y: H * 0.8, r: 30 }
      ];
      bubbles.forEach((b, idx) => {
        const dy = Math.sin(this.animTime * 0.9 + idx * 1.5) * 6;
        ctx.beginPath();
        ctx.arc(b.x, b.y + dy, b.r, 0, Math.PI * 2);
        ctx.fill();
      });
    } else {
      // 治愈系暖奶白极淡波点肌理
      ctx.fillStyle = 'rgba(196, 155, 114, 0.16)';
      const step = 18;
      for (let y = 10; y < H; y += step) {
        for (let x = 10; x < W; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // ==================== 首页渲染 ====================

  _renderHome(ctx, W, H) {
    const top = this.platform.safeTop;
    const bottom = H - this.platform.safeBottom;

    // 1. 顶部对称轻胶囊：左上「规则」+ 右上「音 | 震」
    const pillH = 30;
    const helpPill = { x: 18, y: top + 2, w: 60, h: pillH };
    drawCard(ctx, helpPill.x, helpPill.y, helpPill.w, helpPill.h, {
      radius: 15,
      fill: this.ui.isPressed('home_help') ? '#F6EEE3' : 'rgba(255, 255, 255, 0.88)',
      border: 'rgba(226, 206, 182, 0.78)',
      borderWidth: 1,
      shadow: 'rgba(130, 88, 52, 0.05)'
    });
    ctx.font = '700 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#6B5647';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('玩法', helpPill.x + helpPill.w / 2, helpPill.y + pillH / 2 + 0.5);
    this.ui.register('home_help', helpPill, () => {
      this.goGuide('DEMO');
    });

    // 非微信环境（电脑浏览器预览）绘制同款「游戏圈」轻胶囊占位；微信真机由原生 wx.createGameClubButton 渲染
    if (!this.platform.isWeChat) {
      const clubPill = { x: 86, y: top + 2, w: 64, h: pillH };
      drawCard(ctx, clubPill.x, clubPill.y, clubPill.w, clubPill.h, {
        radius: 15,
        fill: this.ui.isPressed('home_club') ? '#F6EEE3' : 'rgba(255, 255, 255, 0.88)',
        border: 'rgba(226, 206, 182, 0.78)',
        borderWidth: 1,
        shadow: 'rgba(130, 88, 52, 0.05)'
      });
      ctx.font = '700 13px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#6B5647';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('游戏圈', clubPill.x + clubPill.w / 2, clubPill.y + pillH / 2 + 0.5);
      this.ui.register('home_club', clubPill, () => {
        this.audio.playClick();
        this.showToast('微信小游戏真机中将直接进入官方游戏圈！');
      });
    }

    const toggleW = 74;
    const togglePill = { x: W - 18 - toggleW, y: top + 2, w: toggleW, h: pillH };
    drawCard(ctx, togglePill.x, togglePill.y, togglePill.w, togglePill.h, {
      radius: 15,
      fill: 'rgba(255, 255, 255, 0.88)',
      border: 'rgba(226, 206, 182, 0.78)',
      borderWidth: 1,
      shadow: 'rgba(130, 88, 52, 0.05)'
    });

    const sndRect = { x: togglePill.x, y: togglePill.y, w: toggleW / 2, h: pillH };
    const vibRect = { x: togglePill.x + toggleW / 2, y: togglePill.y, w: toggleW / 2, h: pillH };

    ctx.save();
    ctx.strokeStyle = 'rgba(214, 193, 170, 0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(togglePill.x + toggleW / 2, togglePill.y + 8);
    ctx.lineTo(togglePill.x + toggleW / 2, togglePill.y + pillH - 8);
    ctx.stroke();

    ctx.font = '700 13px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = this.storage.data.soundEnabled ? '#E85D51' : '#B49F8E';
    ctx.fillText(this.storage.data.soundEnabled ? '音' : '静', sndRect.x + sndRect.w / 2, togglePill.y + pillH / 2 + 0.5);
    ctx.fillStyle = this.storage.data.vibrateEnabled ? '#E85D51' : '#B49F8E';
    ctx.fillText(this.storage.data.vibrateEnabled ? '震' : '无', vibRect.x + vibRect.w / 2, togglePill.y + pillH / 2 + 0.5);
    ctx.restore();

    this.ui.register('home_sound', sndRect, () => {
      const on = this.storage.toggleSound();
      if (on) this.audio.playClick();
      this.showToast(on ? '音效已开启' : '音效已关闭');
    });
    this.ui.register('home_vib', vibRect, () => {
      const on = this.storage.toggleVibrate();
      this.audio.playClick();
      if (on) this.platform.vibrate('light', true);
      this.showToast(on ? '震动反馈已开启' : '震动反馈已关闭');
    });

    // 2. 标题区（留足顶部透气空间）
    const titleY = top + 72;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 38px -apple-system, "PingFang SC", "Helvetica Neue", sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#FFFFFF';
    ctx.strokeText(GAME_INFO.name, W / 2, titleY);
    ctx.fillStyle = '#F06256';
    ctx.fillText(GAME_INFO.name, W / 2, titleY);

    ctx.font = '600 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#8E7663';
    ctx.fillText(GAME_INFO.subtitle, W / 2, titleY + 32);
    ctx.restore();

    // 3. 纵向呼吸布局：中央大闹钟 + 单行状态胶囊 + 一主两辅按钮 + 底部忠告与 8+
    const bannerReserve = this.ads.isRealBannerEnabled() ? 64 : 6;
    const footerH = 56;
    const footerY = bottom - bannerReserve - footerH;
    const buttonsBlockH = 110; // 主按钮 52 + 间距 12 + 副按钮 46
    const buttonsTop = footerY - 22 - buttonsBlockH;
    const statusH = 28;
    const statusY = buttonsTop - 16 - statusH;
    const clockAreaTop = titleY + 52;
    const clockAvailH = Math.max(150, statusY - 12 - clockAreaTop);
    const clockR = Math.min(W * 0.27, clockAvailH * 0.39, 98);
    const clockCy = clockAreaTop + clockAvailH * 0.50;

    const demoCs = Math.round((this.animTime * 100) % 1000);
    drawCartoonAlarmClock(ctx, {
      cx: W / 2,
      cy: clockCy,
      radius: clockR,
      displayCs: demoCs,
      targetCs: 500,
      shellColor: COLORS.coral,
      shellDark: COLORS.coralDark,
      bellColor: COLORS.sun,
      mood: 'idle',
      ringIntensity: (this.animTime % 5) < 0.55 ? 0.55 : 0,
      animTime: this.animTime
    });

    // 4. 闹钟下方单行轻量玩法提示胶囊
    const statusText = '误差±0.50秒内过关 · 越准分越高（最高100分）';
    ctx.save();
    const statusFontSize = W < 360 ? 11 : 12;
    ctx.font = `700 ${statusFontSize}px -apple-system, "PingFang SC", sans-serif`;
    const textW = ctx.measureText(statusText).width;
    const statusW = Math.min(W - 36, textW + 28);
    const statusX = (W - statusW) / 2;
    drawCard(ctx, statusX, statusY, statusW, statusH, {
      radius: 14,
      fill: 'rgba(255, 255, 255, 0.76)',
      border: 'rgba(232, 214, 192, 0.72)',
      borderWidth: 1,
      shadow: null
    });
    ctx.fillStyle = '#7D6654';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(statusText, W / 2, statusY + statusH / 2 + 0.5, statusW - 18);
    ctx.restore();

    // 5. 一主两辅 · 降噪居中操作区（左右留白更透气）
    const btnW = Math.round(Math.min(316, W * 0.84));
    const btnX = (W - btnW) / 2;

    const startRect = { x: btnX, y: buttonsTop, w: btnW, h: 52 };
    drawCandyButton(ctx, startRect, {
      label: '开始挑战',
      bg: '#F06256',
      shadow: '#CE453A',
      radius: 26,
      fontSize: 18,
      pressed: this.ui.isPressed('home_start')
    });
    this.ui.register('home_start', startRect, () => {
      this.audio.playClick();
      this.startNewRun(1);
    });

    const halfW = (btnW - 12) / 2;
    const subY = buttonsTop + 64;
    const rankRect = { x: btnX, y: subY, w: halfW, h: 44 };
    this._drawSoftWhitePillButton(ctx, rankRect, '历史记录', this.ui.isPressed('home_rank'));
    this.ui.register('home_rank', rankRect, () => this.goRank());

    const shareRect = { x: btnX + halfW + 12, y: subY, w: halfW, h: 44 };
    this._drawSoftWhitePillButton(ctx, shareRect, '分享给好友', this.ui.isPressed('home_share'));
    this.ui.register('home_share', shareRect, () => {
      this.audio.playClick();
      const best = this.storage.data.bestScore || 0;
      const title = best > 0
        ? `我在《停准这一秒》最高拿了 ${best} 分！越往后闹钟越怪，敢来破纪录吗？`
        : '精准停在 0.00 秒拿 100 分！来《停准这一秒》测测你的手速！';
      this._triggerShare(title, { score: best, isRunBoast: false });
    });

    // 6. 底部：左侧《健康游戏忠告》+ 右侧官方标准「8+ CADPA 适龄提示」图标（144:183 标准比例）
    const ageW = 44;
    const ageH = 56;
    const ageRect = {
      x: W - 18 - ageW,
      y: footerY + Math.max(0, (footerH - ageH) / 2),
      w: ageW,
      h: ageH
    };

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const adviceMaxW = ageRect.x - 28;
    const adviceFontSize = Math.min(10, Math.max(8.5, Math.floor(adviceMaxW / 27)));
    ctx.font = `800 ${adviceFontSize + 0.5}px -apple-system, "PingFang SC", sans-serif`;
    ctx.fillStyle = '#6B5748';
    ctx.fillText('《健康游戏忠告》', 18, footerY + 11);

    ctx.font = `500 ${adviceFontSize}px -apple-system, "PingFang SC", sans-serif`;
    ctx.fillStyle = '#8E7968';
    ctx.fillText('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。', 18, footerY + 28, adviceMaxW);
    ctx.fillText('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。', 18, footerY + 44, adviceMaxW);
    ctx.restore();

    this._drawCadpa8Badge(ctx, ageRect, this.ui.isPressed('home_age_rating'));
    this.ui.register('home_age_rating', ageRect, () => {
      this.audio.playClick();
      this.modal = 'AGE_RATING';
    });

    this._renderBannerPlaceholder(ctx, W, bottom - 52);
  }

  _drawSoftWhitePillButton(ctx, rect, label, pressed = false) {
    const { x, y, w, h } = rect;
    const dy = pressed ? 1.5 : 0;
    const r = h / 2;
    ctx.save();
    if (!pressed) {
      roundRect(ctx, x, y + 3, w, h, r);
      ctx.fillStyle = 'rgba(130, 88, 52, 0.08)';
      ctx.fill();
    }
    roundRect(ctx, x, y + dy, w, h, r);
    ctx.fillStyle = pressed ? '#F8F1E7' : '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#EFE2D2';
    ctx.stroke();

    ctx.font = '800 15px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textMain;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + dy + h / 2 + 0.5);
    ctx.restore();
  }

  // ==================== 个人历史战绩渲染 ====================

  _renderRank(ctx, W, H) {
    const top = this.platform.safeTop;
    const bottom = H - this.platform.safeBottom;

    // 1. 顶部导航栏：返回 + 个人历史战绩 + 排序切换按钮
    const backRect = { x: 16, y: top, w: 68, h: 36 };
    drawCandyButton(ctx, backRect, {
      label: '返回',
      bg: '#FFFFFF',
      shadow: '#E5D3BE',
      textColor: COLORS.textMain,
      radius: 14,
      fontSize: 14,
      pressed: this.ui.isPressed('rank_back')
    });
    this.ui.register('rank_back', backRect, () => this.goHome());

    const sortW = 84;
    const sortRect = { x: W - 16 - sortW, y: top, w: sortW, h: 36 };
    const isBestSort = this.recordsSortBy === 'best';
    drawCandyButton(ctx, sortRect, {
      label: isBestSort ? '高分榜' : '最近局',
      bg: '#FFFFFF',
      shadow: '#E5D3BE',
      textColor: COLORS.coralDark,
      radius: 14,
      fontSize: 13,
      pressed: this.ui.isPressed('rank_sort')
    });
    this.ui.register('rank_sort', sortRect, () => {
      this.audio.playClick();
      this.recordsSortBy = isBestSort ? 'recent' : 'best';
      this.showToast(this.recordsSortBy === 'best' ? '已按个人最高分排序' : '已按最近游玩时间排序', 1.4);
    });

    ctx.font = '800 20px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textMain;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('历史记录', W / 2, top + 18);

    // 2. 顶部个人生涯三格统计卡片
    const summaryY = top + 50;
    const summaryH = 72;
    const summaryRect = { x: 18, y: summaryY, w: W - 36, h: summaryH };
    drawCard(ctx, summaryRect.x, summaryRect.y, summaryRect.w, summaryRect.h, {
      radius: 18,
      fill: '#FFF6E6',
      border: '#F2D8B6',
      borderWidth: 2,
      shadow: 'rgba(130, 88, 52, 0.06)'
    });

    const stats = [
      { label: '历史最高分', value: `${this.storage.data.bestScore || 0}`, unit: '分', color: COLORS.coralDark },
      { label: '最高闯关', value: `${this.storage.data.bestRound || 0}`, unit: '轮', color: COLORS.mintDark },
      { label: '完美 0.00', value: `${this.storage.data.totalPerfects || 0}`, unit: '次', color: '#B87200' }
    ];
    const colW = summaryRect.w / 3;
    ctx.save();
    stats.forEach((st, idx) => {
      const colCx = summaryRect.x + colW * (idx + 0.5);
      if (idx > 0) {
        ctx.strokeStyle = 'rgba(218, 191, 160, 0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(summaryRect.x + colW * idx, summaryY + 14);
        ctx.lineTo(summaryRect.x + colW * idx, summaryY + summaryH - 14);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 11.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = COLORS.textSub;
      ctx.fillText(st.label, colCx, summaryY + 22);

      const numFont = '900 22px "DIN Alternate", "Avenir Next", sans-serif';
      const uFont = '700 12px -apple-system, "PingFang SC", sans-serif';
      ctx.font = numFont;
      const nw = ctx.measureText(st.value).width;
      ctx.font = uFont;
      const uw = ctx.measureText(st.unit).width;
      const totalW = nw + 3 + uw;
      const sx = colCx - totalW / 2;

      ctx.textAlign = 'left';
      ctx.font = numFont;
      ctx.fillStyle = st.color;
      ctx.fillText(st.value, sx, summaryY + 48);
      ctx.font = uFont;
      ctx.fillStyle = COLORS.textMain;
      ctx.fillText(st.unit, sx + nw + 3, summaryY + 50);
    });
    ctx.restore();

    // 3. 历史战绩列表容器
    const boxTop = summaryY + summaryH + 12;
    const shareBtnH = 50;
    const bannerReserve = this.ads.isRealBannerEnabled() ? 66 : 14;
    const boxH = Math.max(240, bottom - bannerReserve - shareBtnH - 22 - boxTop);
    const boxRect = { x: 18, y: boxTop, w: W - 36, h: boxH };

    drawCard(ctx, boxRect.x, boxRect.y, boxRect.w, boxRect.h, {
      radius: 22,
      fill: '#FFFDF8',
      border: '#F2DCBE',
      borderWidth: 2
    });

    const list = this.storage.getHistoryList(this.recordsSortBy);
    const bestScore = this.storage.data.bestScore || 0;

    if (!list || list.length === 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 16px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = COLORS.textMain;
      ctx.fillText('还没有历史记录哦', W / 2, boxTop + boxH * 0.38);

      ctx.font = '600 13px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = COLORS.textSub;
      ctx.fillText('快去开启第一局挑战，冲刺 +100 分完美卡点吧！', W / 2, boxTop + boxH * 0.48);
      ctx.restore();

      const playBtnW = Math.min(210, boxRect.w - 64);
      const playBtn = { x: W / 2 - playBtnW / 2, y: boxTop + boxH * 0.58, w: playBtnW, h: 46 };
      drawCandyButton(ctx, playBtn, {
        label: '立即开启第一局',
        bg: COLORS.mint,
        shadow: COLORS.mintDark,
        radius: 16,
        fontSize: 15,
        pressed: this.ui.isPressed('rank_empty_start')
      });
      this.ui.register('rank_empty_start', playBtn, () => {
        this.audio.playClick();
        this.startNewRun(1);
      });
    } else {
      ctx.save();
      ctx.font = '600 11.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = COLORS.textLight;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const subtitle = isBestSort
        ? `个人高分榜 · 共挑战 ${Math.max(list.length, this.storage.data.totalRuns || 0)} 局（点右上角切换最近局）`
        : `最近游玩记录 · 共挑战 ${Math.max(list.length, this.storage.data.totalRuns || 0)} 局（点右上角切换高分榜）`;
      ctx.fillText(subtitle, W / 2, boxTop + 20, boxRect.w - 24);
      ctx.restore();

      const listTop = boxTop + 36;
      const gap = 8;
      const availH = boxH - 46;
      const maxRows = Math.max(4, Math.min(7, Math.floor((availH + gap) / (50 + gap))));
      const visible = list.slice(0, maxRows);
      const rowH = Math.min(54, Math.floor((availH - gap * Math.max(0, visible.length - 1)) / Math.max(4, visible.length)));
      const medalColors = ['#FFB800', '#A7B4C2', '#D9895B'];

      let markedTopBest = false;
      visible.forEach((item, idx) => {
        const ry = listTop + idx * (rowH + gap);
        const isTopBest = !markedTopBest && bestScore > 0 && item.score === bestScore;
        if (isTopBest) markedTopBest = true;

        drawCard(ctx, boxRect.x + 12, ry, boxRect.w - 24, rowH, {
          radius: 14,
          fill: isTopBest ? '#FFF6DB' : '#FFFFFF',
          border: isTopBest ? COLORS.starGold : '#EFE0CE',
          borderWidth: isTopBest ? 2.2 : 1.4,
          shadow: null
        });

        const cx = boxRect.x + 36;
        const cy = ry + rowH / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 13.5, 0, Math.PI * 2);
        if (isBestSort) {
          ctx.fillStyle = medalColors[idx] || '#E7D8C9';
        } else {
          ctx.fillStyle = isTopBest ? '#FFB800' : '#E7D8C9';
        }
        ctx.fill();

        ctx.font = '800 13px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = (isBestSort && idx < 3) || isTopBest ? '#FFFFFF' : COLORS.textSub;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), cx, cy + 0.5);

        // 右侧分数先测宽，确保中间战绩说明不挤压重叠
        const scoreStr = `${item.score} 分`;
        ctx.font = '900 18px "DIN Alternate", "Avenir Next", sans-serif';
        const scoreW = ctx.measureText(scoreStr).width;
        const scoreRightX = boxRect.x + boxRect.w - 24;
        ctx.textAlign = 'right';
        ctx.fillStyle = isTopBest ? COLORS.coralDark : COLORS.textMain;
        ctx.fillText(scoreStr, scoreRightX, cy + 0.5);

        // 中间双行：闯关轮数/完美次数 + 游玩时间
        const infoX = cx + 24;
        const infoMaxW = Math.max(90, scoreRightX - scoreW - infoX - 12);
        ctx.textAlign = 'left';
        ctx.font = '800 13.5px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = COLORS.textMain;
        const mainLine = `闯过 ${item.rounds || 0} 轮 · 完美 ${item.perfects || 0} 次${isTopBest ? ' · 最佳' : ''}`;
        ctx.fillText(mainLine, infoX, cy - 8, infoMaxW);

        ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = COLORS.textLight;
        ctx.fillText(formatRecordTime(item.ts), infoX, cy + 10, infoMaxW);
        ctx.restore();
      });
    }

    // 4. 底部分享按钮（使用 5:4 首页风格精美封面）
    const inviteRect = { x: 24, y: boxTop + boxH + 14, w: W - 48, h: shareBtnH };
    drawCandyButton(ctx, inviteRect, {
      label: bestScore > 0 ? '炫耀最高记录给好友' : '分享给微信好友一起来玩',
      bg: COLORS.coral,
      shadow: COLORS.coralDark,
      radius: 18,
      fontSize: 17,
      pressed: this.ui.isPressed('rank_invite')
    });
    this.ui.register('rank_invite', inviteRect, () => {
      this.audio.playClick();
      const title = bestScore > 0
        ? `我在《停准这一秒》最高拿了 ${bestScore} 分！越往后闹钟越怪，敢来破纪录吗？`
        : '这个闹钟越往后越怪！来《停准这一秒》比比谁的总分最高！';
      this._triggerShare(title, { score: bestScore, isRunBoast: false });
    });

    this._renderBannerPlaceholder(ctx, W, bottom - 52);
  }

  // ==================== 玩法与实机动画演示图鉴渲染 ====================

  _renderGuide(ctx, W, H) {
    const top = this.platform.safeTop;
    const bottom = H - this.platform.safeBottom;

    // 1. 顶部导航栏：返回 + 标题
    const backRect = { x: 16, y: top, w: 68, h: 36 };
    drawCandyButton(ctx, backRect, {
      label: '返回',
      bg: '#FFFFFF',
      shadow: '#E5D3BE',
      textColor: COLORS.textMain,
      radius: 14,
      fontSize: 14,
      pressed: this.ui.isPressed('guide_back')
    });
    this.ui.register('guide_back', backRect, () => this.goHome());

    ctx.save();
    ctx.font = '800 20px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textMain;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('玩法与演示', W / 2, top + 18);
    ctx.restore();

    // 2. 双标签切换栏：「动画演示」 | 「基础规则」
    const segY = top + 46;
    const segH = 38;
    const segRect = { x: 18, y: segY, w: W - 36, h: segH };
    drawCard(ctx, segRect.x, segRect.y, segRect.w, segRect.h, {
      radius: 19,
      fill: '#F3E5D3',
      border: '#E7D4BC',
      borderWidth: 1.5,
      shadow: null
    });

    const tabPad = 3;
    const tabW = (segRect.w - tabPad * 2) / 2;
    const tabH = segH - tabPad * 2;
    const tabs = [
      { id: 'DEMO', uiId: 'guide_tab_demo', label: '🎬 动画演示' },
      { id: 'RULES', uiId: 'guide_tab_rules', label: '📖 基础规则' }
    ];

    tabs.forEach((t, idx) => {
      const tx = segRect.x + tabPad + idx * tabW;
      const ty = segRect.y + tabPad;
      const active = this.guideTab === t.id;
      if (active) {
        drawCard(ctx, tx, ty, tabW, tabH, {
          radius: 16,
          fill: '#FFFFFF',
          border: '#F0D5B2',
          borderWidth: 1.5,
          shadow: 'rgba(130, 88, 52, 0.08)'
        });
      }
      ctx.save();
      ctx.font = `${active ? '900' : '700'} 14px -apple-system, "PingFang SC", sans-serif`;
      ctx.fillStyle = active ? COLORS.coralDark : COLORS.textSub;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.label, tx + tabW / 2, ty + tabH / 2 + 0.5);
      ctx.restore();

      this.ui.register(t.uiId, { x: tx, y: ty, w: tabW, h: tabH }, () => {
        if (this.guideTab === t.id) return;
        this.guideTab = t.id;
        if (t.id === 'DEMO') {
          this.demoShowcase.replay(this._demoStageCenter.x, this._demoStageCenter.y);
        } else {
          this.audio.playClick();
        }
      });
    });

    const contentTop = segY + segH + 10;
    if (this.guideTab === 'DEMO') {
      this._renderGuideDemoTab(ctx, W, H, contentTop, bottom);
    } else {
      this._renderGuideRulesTab(ctx, W, H, contentTop, bottom);
    }
  }

  _renderGuideDemoTab(ctx, W, H, contentTop, bottom) {
    const item = this.demoShowcase.activeItem;
    const totalAvail = Math.max(420, bottom - 10 - contentTop);
    const pickerH = Math.min(248, Math.max(204, Math.floor(totalAvail * 0.41)));
    const stageH = Math.max(210, totalAvail - pickerH - 10);

    // ==================== 上半区：实机动画演示大舞台 ====================
    const stageRect = { x: 16, y: contentTop, w: W - 32, h: stageH };
    drawCard(ctx, stageRect.x, stageRect.y, stageRect.w, stageRect.h, {
      radius: 22,
      fill: item.isGolden ? '#FFFDF2' : '#FFFDF9',
      border: item.isGolden ? COLORS.starGold : '#F0D9BE',
      borderWidth: 2.5,
      shadow: 'rgba(130, 88, 52, 0.08)'
    });

    // 舞台点击重播热区（先注册，顶部按钮后注册优先命中）
    this.ui.register('demo_stage_tap', stageRect, () => {
      this.demoShowcase.replay(this._demoStageCenter.x, this._demoStageCenter.y);
    });

    // 舞台顶栏：左侧目标时刻胶囊 + 右侧「实机演示中 / 再看一遍」按钮
    const headY = stageRect.y + 12;
    const targetBadgeText = item.isReverse
      ? `${item.name} · 倒数 ${formatCs(item.startCs)}→${formatCs(item.targetCs)}`
      : `${item.name} · 目标 ${formatCs(item.targetCs)}`;

    ctx.save();
    ctx.font = '800 12px -apple-system, "PingFang SC", sans-serif';
    const maxBadgeW = stageRect.w - 122;
    const tbW = Math.min(maxBadgeW, ctx.measureText(targetBadgeText).width + 20);
    roundRect(ctx, stageRect.x + 12, headY, tbW, 28, 14);
    ctx.fillStyle = item.solidBg;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(targetBadgeText, stageRect.x + 22, headY + 14.5, tbW - 16);
    ctx.restore();

    const replayW = 88;
    const replayRect = { x: stageRect.x + stageRect.w - 12 - replayW, y: headY, w: replayW, h: 28 };
    if (this.demoShowcase.phase === 'DONE') {
      drawCandyButton(ctx, replayRect, {
        label: '↻ 再看一遍',
        bg: COLORS.coral,
        shadow: COLORS.coralDark,
        radius: 14,
        fontSize: 12,
        depth: 2.5,
        pressed: this.ui.isPressed('demo_replay')
      });
      this.ui.register('demo_replay', replayRect, () => {
        this.demoShowcase.replay(this._demoStageCenter.x, this._demoStageCenter.y);
      });
    } else {
      ctx.save();
      roundRect(ctx, replayRect.x, replayRect.y, replayRect.w, replayRect.h, 14);
      ctx.fillStyle = '#FFF0DA';
      ctx.fill();
      ctx.font = '800 11.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#C96A00';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('● 演示中…', replayRect.x + replayRect.w / 2, replayRect.y + 14.5);
      ctx.restore();
    }

    // 舞台中央：真实闹钟渲染 + 演示彩带粒子（预留倒立/360° 旋转时的上下安全余量）
    const captionH = 42;
    const clockAreaTop = headY + 34;
    const clockAreaBottom = stageRect.y + stageRect.h - captionH - 12;
    const clockAreaH = Math.max(118, clockAreaBottom - clockAreaTop);
    const clockR = Math.min(stageRect.w * 0.22, clockAreaH * 0.33, 68);
    const clockCy = clockAreaTop + clockAreaH * 0.50;
    this._demoStageCenter = { x: W / 2, y: clockCy };

    drawCartoonAlarmClock(ctx, this.demoShowcase.getClockRenderOptions(W / 2, clockCy, clockR, this.animTime));
    this.demoParticles.render(ctx);

    // 舞台底部实时解说条（随机关触发与高光定格动态切换文案）
    const capRect = { x: stageRect.x + 12, y: stageRect.y + stageRect.h - captionH - 8, w: stageRect.w - 24, h: captionH };
    const isDone = this.demoShowcase.phase === 'DONE';
    drawCard(ctx, capRect.x, capRect.y, capRect.w, capRect.h, {
      radius: 13,
      fill: isDone ? '#FFF5D6' : '#FFF7EC',
      border: isDone ? COLORS.starGold : '#F2DFC6',
      borderWidth: 1.5,
      shadow: null
    });

    ctx.save();
    ctx.font = `${isDone ? '800' : '700'} 12px -apple-system, "PingFang SC", sans-serif`;
    ctx.fillStyle = isDone ? '#8C4E00' : COLORS.textMain;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.demoShowcase.caption, W / 2, capRect.y + capRect.h / 2 + 0.5, capRect.w - 18);
    ctx.restore();

    // ==================== 下半区：分类芯片 + 一屏直选玩法卡片 ====================
    const pickerTop = stageRect.y + stageRect.h + 10;
    const catH = 30;
    const catGap = 10;
    const catW = (W - 32 - catGap) / 2;

    DEMO_CATEGORIES.forEach((cat, idx) => {
      const cx = 16 + idx * (catW + catGap);
      const selected = this.demoShowcase.category === cat.id;
      const rect = { x: cx, y: pickerTop, w: catW, h: catH };
      drawCard(ctx, rect.x, rect.y, rect.w, rect.h, {
        radius: 15,
        fill: selected ? COLORS.textMain : '#FFFFFF',
        border: selected ? COLORS.textMain : '#EAD7C0',
        borderWidth: 1.5,
        shadow: null
      });
      ctx.save();
      ctx.font = '800 12.5px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = selected ? '#FFE066' : COLORS.textSub;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cat.label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
      ctx.restore();

      this.ui.register(`demo_cat_${cat.id}`, rect, () => {
        if (this.demoShowcase.category === cat.id) return;
        this.demoShowcase.setCategory(cat.id, this._demoStageCenter.x, this._demoStageCenter.y);
      });
    });

    // 玩法卡片网格（趣味怪招 2×4 / 翻倍与 Buff 2×2，一屏完整展示无需滚动）
    const items = this.demoShowcase.getItemsForCategory();
    const gridTop = pickerTop + catH + 8;
    const gridAvailH = Math.max(120, bottom - 10 - gridTop);
    const cols = 2;
    const rows = Math.ceil(items.length / cols);
    const colGap = 10;
    const rowGap = rows > 2 ? 7 : 10;
    const cardW = (W - 32 - colGap) / cols;
    const cardH = Math.max(30, Math.min(rows > 2 ? 44 : 74, Math.floor((gridAvailH - rowGap * (rows - 1)) / rows)));

    items.forEach((it, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const bx = 16 + col * (cardW + colGap);
      const by = gridTop + row * (cardH + rowGap);
      const isSelected = it.id === item.id;
      const btnId = `demo_item_${it.id}`;
      const pressed = this.ui.isPressed(btnId);
      const dy = pressed ? 1.5 : 0;

      ctx.save();
      // 立体轻底影
      if (!pressed) {
        roundRect(ctx, bx, by + 2.5, cardW, cardH, 14);
        ctx.fillStyle = isSelected ? it.solidDark : 'rgba(130, 88, 52, 0.1)';
        ctx.fill();
      }
      roundRect(ctx, bx, by + dy, cardW, cardH, 14);
      ctx.fillStyle = isSelected ? it.solidBg : '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = isSelected ? 2 : 1.3;
      ctx.strokeStyle = isSelected ? it.solidDark : '#EEDCC7';
      ctx.stroke();

      // 左侧矢量图标圆徽章
      const iconR = rows > 2 ? 13 : 16;
      const iconCx = bx + 10 + iconR;
      const iconCy = by + dy + cardH / 2;
      ctx.beginPath();
      ctx.arc(iconCx, iconCy, iconR, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? '#FFFFFF' : '#FFF4E6';
      ctx.fill();
      drawGimmickIcon(ctx, it.iconType, iconCx, iconCy, rows > 2 ? 9.5 : 11.5);

      // 右侧名称（及双行卡片简述）
      const textX = iconCx + iconR + 8;
      const textMaxW = bx + cardW - textX - 8;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      if (rows > 2) {
        ctx.font = '800 13.5px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = isSelected ? '#FFFFFF' : COLORS.textMain;
        ctx.fillText(it.name, textX, iconCy + 0.5, textMaxW);
      } else {
        ctx.font = '900 14.5px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = isSelected ? '#FFFFFF' : COLORS.textMain;
        ctx.fillText(it.name, textX, iconCy - 9, textMaxW);
        ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
        ctx.fillStyle = isSelected ? 'rgba(255, 255, 255, 0.92)' : COLORS.textSub;
        ctx.fillText(it.shortDesc, textX, iconCy + 11, textMaxW);
      }
      ctx.restore();

      this.ui.register(btnId, { x: bx, y: by, w: cardW, h: cardH }, () => {
        this.demoShowcase.selectDemo(it.id, this._demoStageCenter.x, this._demoStageCenter.y);
      });
    });
  }

  _renderGuideRulesTab(ctx, W, H, contentTop, bottom) {
    const adReady = this.ads.isRealRewardedEnabled();
    const rules = [
      '1. 无总关卡上限！看准目标时刻点「开始计时」再点「停！」，每轮不可重玩。',
      '2. 拉开分差计分：0.00秒 = +100分，≤ 0.10秒 = +50分，≤ 0.50秒 = +10分；连续 ≤ 0.10秒 额外叠加连击暴击加分（+20 ~ +50分）！',
      adReady
        ? '3. 停表瞬间超差即淘汰结算总分（每局有 1 次看视频复活机会，保留总分继续冲）。'
        : '3. 停表瞬间超差即淘汰结算总分（每局赠送 1 次免费复活机会，保留总分继续冲）。',
      adReady
        ? '4. 每局开局重置初始道具，容错内可用 ±0.10 / ±0.01 微调凑满分（每局额外有 1 次看视频补道具机会）。'
        : '4. 每局开局重置初始道具，容错内可用 ±0.10 / ±0.01 微调凑满分（每局额外有 1 次免费补道具机会）。',
      '5. 数字全程零遮挡！每 3 轮触发「🌟 黄金翻倍轮」得分 ×2 并抽惊喜 Buff（护盾 ±0.70秒 / 磁力自动吸进 0.00 / 闹钟送道具），更有临门突袭、倒立、360° 慢旋、戏精假动作等趣味怪招！'
    ];

    const btnH = 50;
    const cardH = Math.max(320, bottom - btnH - 26 - contentTop);
    const cardRect = { x: 18, y: contentTop, w: W - 36, h: cardH };
    drawCard(ctx, cardRect.x, cardRect.y, cardRect.w, cardRect.h, {
      radius: 22,
      fill: '#FFFDF8',
      border: '#F2D8B6',
      borderWidth: 2
    });

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 18px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.coralDark;
    ctx.fillText('《停准这一秒》无尽积分规则', W / 2, cardRect.y + 30);

    ctx.textAlign = 'left';
    ctx.font = '600 13.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textMain;
    let y = cardRect.y + 64;
    rules.forEach((line) => {
      y = drawWrappedText(ctx, line, cardRect.x + 20, y, cardRect.w - 40, 20) + 26;
    });
    ctx.restore();

    const btnY = cardRect.y + cardRect.h + 14;
    const gap = 12;
    const halfW = (W - 36 - gap) / 2;

    const toDemoRect = { x: 18, y: btnY, w: halfW, h: btnH };
    drawCandyButton(ctx, toDemoRect, {
      label: '🎬 看动画演示',
      bg: COLORS.sun,
      shadow: COLORS.sunDark,
      textColor: '#4A2B00',
      radius: 16,
      fontSize: 15.5,
      pressed: this.ui.isPressed('rules_to_demo')
    });
    this.ui.register('rules_to_demo', toDemoRect, () => {
      this.guideTab = 'DEMO';
      this.demoShowcase.replay(this._demoStageCenter.x, this._demoStageCenter.y);
    });

    const playRect = { x: 18 + halfW + gap, y: btnY, w: halfW, h: btnH };
    drawCandyButton(ctx, playRect, {
      label: '开始挑战',
      bg: COLORS.coral,
      shadow: COLORS.coralDark,
      radius: 16,
      fontSize: 16,
      pressed: this.ui.isPressed('rules_start')
    });
    this.ui.register('rules_start', playRect, () => {
      this.audio.playClick();
      this.startNewRun(1);
    });
  }

  // ==================== 无尽游玩界面渲染 ====================

  _renderPlay(ctx, W, H) {
    const top = this.platform.safeTop;
    const bottom = H - this.platform.safeBottom;
    const tier = this.roundCfg.tier;

    // 1. 顶部 HUD：主页按钮 + 当前轮次 + 实时总分大胶囊
    // 注意：top (safeTop) 已经位于微信右上角胶囊按钮下方，因此右侧积分直接贴近右边缘，不再额外避让 capsuleRight
    const homeRect = { x: 14, y: top, w: 60, h: 34 };
    drawCandyButton(ctx, homeRect, {
      label: '主页',
      bg: '#FFFFFF',
      shadow: '#E5D3BE',
      textColor: COLORS.textMain,
      radius: 12,
      fontSize: 13,
      pressed: this.ui.isPressed('play_home')
    });
    this.ui.register('play_home', homeRect, () => this.goHome());

    // 右侧总分胶囊（根据分数位数动态撑宽，对齐右边缘）
    ctx.save();
    ctx.font = '900 15px "DIN Alternate", "Avenir Next", sans-serif';
    const scoreText = `${this.totalScore} 分`;
    const scoreW = Math.max(88, Math.ceil(ctx.measureText(scoreText).width + 42));
    const scoreX = W - 14 - scoreW;
    drawCard(ctx, scoreX, top, scoreW, 34, {
      radius: 17,
      fill: '#FFF6D8',
      border: COLORS.starGold,
      borderWidth: 2,
      shadow: null
    });
    drawStar(ctx, scoreX + 16, top + 17, 8, true);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#B87200';
    ctx.fillText(scoreText, scoreX + 30, top + 18);
    ctx.restore();

    // 中央轮数与阶段名（动态计算可用中间区域，保证无论分数多长都不与左右胶囊重叠）
    const centerLeft = homeRect.x + homeRect.w + 8;
    const centerRight = scoreX - 8;
    const centerAvailW = Math.max(80, centerRight - centerLeft);
    const centerX = Math.min(Math.max(W / 2, centerLeft + centerAvailW / 2), centerRight - centerAvailW / 2);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 18px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textMain;
    ctx.fillText(`第 ${this.roundNum} 轮`, centerX, top + 11, centerAvailW);

    ctx.font = '700 11px -apple-system, "PingFang SC", sans-serif';
    if (this.comboStreak >= 2) {
      ctx.fillStyle = '#D95300';
      ctx.fillText(`🔥 ${this.comboStreak}连击暴击中 · ${tier.name}`, centerX, top + 29, centerAvailW);
    } else {
      ctx.fillStyle = tier.shellDark;
      ctx.fillText(`${tier.name} · 最高 ${this.storage.data.bestScore} 分`, centerX, top + 29, centerAvailW);
    }
    ctx.restore();

    // 2. 方案 A · 高对比度实心撞色「目标时刻」大看板
    const targetCardY = top + 44;
    const targetCardH = 74;
    const targetCard = { x: 16, y: targetCardY, w: W - 32, h: targetCardH };
    this._renderSolidTargetCard(ctx, targetCard, tier);

    // 3. 方案 A · 明黄斜纹高警示「本轮怪招」横幅（带专属图标与实心大徽章）
    const gimmickBoxY = targetCardY + targetCardH + 10;
    const gimmicks = this.roundCfg.gimmicks;
    const gimmickBoxH = gimmicks.length === 0 ? 36 : (gimmicks.length === 1 ? 62 : 80);
    this._renderGimmickBanner(ctx, W, gimmickBoxY, gimmickBoxH, gimmicks);

    // 4. 中央卡通大闹钟（全程零遮挡，支持倒计时、变速与蹦迪摇摆）
    const controlsH = this.playPhase === 'TWEAK' ? 196 : 146;
    const isFirstRunGuide = this.storage.data.totalRuns === 0 && this.roundNum === 1 && (this.playPhase === 'READY' || this.playPhase === 'TWEAK');
    const guideReserve = isFirstRunGuide ? 32 : 0;
    const controlsTop = bottom - controlsH;
    const clockTop = gimmickBoxY + gimmickBoxH + 8;
    const clockAvailH = Math.max(150, controlsTop - guideReserve - clockTop);
    const clockR = Math.min(W * 0.28, clockAvailH * 0.36, 108);
    const clockCy = clockTop + clockAvailH * 0.54;

    let wobbleX = 0;
    let wobbleY = 0;
    let wobbleAngle = 0;

    if (this.playPhase === 'RUNNING' && this.roundCfg.wobbleAmpX > 0) {
      const t = this.elapsedRealSec * this.roundCfg.wobbleFreq;
      wobbleX = Math.sin(t) * this.roundCfg.wobbleAmpX;
      wobbleY = Math.abs(Math.cos(t * 1.5)) * -7;
      wobbleAngle = Math.sin(t * 0.9) * this.roundCfg.wobbleAngle;
    }

    let mood = 'idle';
    if (this.playPhase === 'RUNNING') {
      if (this.slowActive || this.currentSpeedRate < 0.92) mood = 'slow';
      else if (this.currentSpeedRate > 1.08) mood = 'fast';
      else if (this.roundCfg.wobbleAmpX > 0) mood = 'wobble';
      else mood = 'running';
    } else if (this.playPhase === 'TWEAK' || this.playPhase === 'TRANSITION') {
      const ev = this._evaluateCurrentTweak();
      if (ev.stars === 3) mood = 'perfect';
      else mood = 'happy';
    } else if (this.playPhase === 'ELIMINATED') {
      mood = 'dizzy';
    }

    const displayCs = this.playPhase === 'RUNNING' ? Math.round(this.clockCsFloat) : this.stoppedCs;
    const baseRotation = (this.playPhase === 'READY' || this.playPhase === 'RUNNING')
      ? (this.roundCfg.isUpsideDown ? Math.PI : (this.playPhase === 'RUNNING' ? this.spinAngle : 0))
      : 0;
    const ambushActive = this._isAmbushTriggered();
    const fakeoutStyle = this._getFakeoutStyle();

    drawCartoonAlarmClock(ctx, {
      cx: W / 2,
      cy: clockCy,
      radius: clockR,
      displayCs,
      targetCs: this.roundCfg.targetCs,
      shellColor: tier.shellColor,
      shellDark: tier.shellDark,
      bellColor: tier.bellColor,
      mood,
      ringIntensity: this.ringIntensity,
      isReverse: this.roundCfg.isReverse,
      wobbleX,
      wobbleY,
      wobbleAngle,
      baseRotation,
      speedRate: this.playPhase === 'RUNNING' ? this.currentSpeedRate : 1.0,
      slowActive: this.slowActive,
      isGolden: Boolean(this.roundCfg.isGolden),
      shieldActive: this.activeBuff === 'shield',
      magnetActive: this.activeBuff === 'magnet',
      fakeoutStyle,
      ambushActive,
      isUpsideDown: Boolean(this.roundCfg.isUpsideDown && (this.playPhase === 'READY' || this.playPhase === 'RUNNING')),
      isSpinning: Boolean(this.roundCfg.spinSpeed && this.playPhase === 'RUNNING'),
      comboStreak: this.comboStreak,
      animTime: this.animTime
    });

    // 首次第 1 轮轻指引气泡（老玩家自动不显示）
    if (isFirstRunGuide) {
      this._renderFirstRunBubble(ctx, W, controlsTop - 32);
    }

    // 5. 底部操作区
    if (this.playPhase === 'READY') {
      this._renderReadyControls(ctx, W, controlsTop);
    } else if (this.playPhase === 'RUNNING') {
      this._renderRunningControls(ctx, W, controlsTop);
    } else if (this.playPhase === 'TWEAK') {
      this._renderTweakControls(ctx, W, controlsTop);
    } else if (this.playPhase === 'TRANSITION') {
      this._renderTransitionBanner(ctx, W, controlsTop);
    }
  }

  _renderSolidTargetCard(ctx, rect, tier) {
    const { x, y, w, h } = rect;
    ctx.save();

    // 立体深色底边
    roundRect(ctx, x, y + 4, w, h, 20);
    ctx.fillStyle = tier.shellDark;
    ctx.fill();

    // 高饱和渐变实心卡面
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, tier.shellDark);
    grad.addColorStop(1, tier.shellColor);
    roundRect(ctx, x, y, w, h, 20);
    ctx.fillStyle = grad;
    ctx.fill();

    // 顶部柔和光泽
    roundRect(ctx, x + 8, y + 4, w - 16, 18, 10);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fill();

    // 先测右侧超大目标数字宽度，确保左侧标签与三档胶囊在任何窄屏下都不会与大数字重叠
    const targetText = formatCs(this.roundCfg.targetCs);
    ctx.font = '900 42px "DIN Alternate", "Avenir Next", monospace';
    const targetNumW = ctx.measureText(targetText).width;
    const leftAvailW = Math.max(150, w - 14 - targetNumW - 10 - 14);

    // 左上角半透明胶囊标签
    let tagText = '本轮目标时刻';
    if (this.roundCfg.isGolden && this.roundCfg.isReverse) {
      tagText = `🌟 翻倍轮 · 从 ${formatCs(this.roundCfg.startCs)} 倒数`;
    } else if (this.roundCfg.isGolden) {
      tagText = '🌟 黄金翻倍轮 · 得分 ×2';
    } else if (this.roundCfg.isReverse) {
      tagText = `目标时刻 · 从 ${formatCs(this.roundCfg.startCs)} 倒数`;
    }
    ctx.font = '800 12px -apple-system, "PingFang SC", sans-serif';
    const tagW = Math.min(leftAvailW, ctx.measureText(tagText).width + 18);
    roundRect(ctx, x + 14, y + 11, tagW, 22, 11);
    ctx.fillStyle = this.roundCfg.isGolden ? 'rgba(255, 250, 220, 0.32)' : 'rgba(255, 255, 255, 0.22)';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, x + 23, y + 22.5, Math.max(40, tagW - 16));

    // 左下角三档高亮得分小胶囊（黄金翻倍轮自动展示 ×2 分值，护盾激活时展示 ±0.70；窄屏自动缩放防碰边）
    const mult = this.roundCfg.scoreMultiplier || 1;
    const limitLabel = this.activeBuff === 'shield' ? '0.70' : '0.50';
    const pills = [
      { text: `0.00=+${100 * mult}`, bg: '#FFD54F', fg: '#4A2B00' },
      { text: `≤0.10=+${50 * mult}`, bg: 'rgba(255,255,255,0.24)', fg: '#FFFFFF' },
      { text: `≤${limitLabel}=+${10 * mult}`, bg: this.activeBuff === 'shield' ? 'rgba(60, 198, 178, 0.85)' : 'rgba(255,255,255,0.16)', fg: '#FFFDF8' }
    ];
    let pillFont = 10.5;
    let pillPad = 11;
    let pillGap = 5;
    ctx.font = `800 ${pillFont}px -apple-system, "PingFang SC", sans-serif`;
    let widths = pills.map((p) => ctx.measureText(p.text).width + pillPad);
    let totalPillsW = widths.reduce((a, b) => a + b, 0) + pillGap * (pills.length - 1);
    if (totalPillsW > leftAvailW) {
      pillFont = 9.5;
      pillPad = 7;
      pillGap = 4;
      ctx.font = `800 ${pillFont}px -apple-system, "PingFang SC", sans-serif`;
      widths = pills.map((p) => ctx.measureText(p.text).width + pillPad);
      totalPillsW = widths.reduce((a, b) => a + b, 0) + pillGap * (pills.length - 1);
    }
    const scaleRatio = totalPillsW > leftAvailW ? (leftAvailW / totalPillsW) : 1;

    let px = x + 14;
    const py = y + 43;
    pills.forEach((p, idx) => {
      const pw = Math.floor(widths[idx] * scaleRatio);
      roundRect(ctx, px, py, pw, 20, 7);
      ctx.fillStyle = p.bg;
      ctx.fill();
      ctx.fillStyle = p.fg;
      ctx.textAlign = 'center';
      ctx.fillText(p.text, px + pw / 2, py + 10.5, Math.max(20, pw - 4));
      px += pw + pillGap;
    });

    // 右侧 42px 超大白色高亮目标数字
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = '900 42px "DIN Alternate", "Avenir Next", monospace';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fillText(targetText, x + w - 14, y + h / 2 + 4);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(targetText, x + w - 14, y + h / 2 + 1);

    ctx.restore();
  }

  _renderGimmickBanner(ctx, W, y, h, gimmicks) {
    const x = 16;
    const w = W - 32;

    // 热身轮（无怪招）：简洁暖色引导条
    if (!gimmicks || gimmicks.length === 0) {
      drawCard(ctx, x, y, w, h, {
        radius: 14,
        fill: '#FFF4DE',
        border: '#F2C98A',
        borderWidth: 2,
        shadow: null
      });
      ctx.save();
      ctx.font = '800 13px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#8F5710';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.roundCfg.tip, W / 2, y + h / 2 + 0.5);
      ctx.restore();
      return;
    }

    // 方案 A：明黄斜纹警示底板 + 实心高对比怪招图标大徽章
    const pulse = this.playPhase === 'READY' ? 1 + Math.sin(this.animTime * 4.5) * 0.012 : 1;
    ctx.save();
    ctx.translate(W / 2, y + h / 2);
    ctx.scale(pulse, pulse);
    ctx.translate(-W / 2, -(y + h / 2));

    // 明黄斜纹底板裁剪绘制
    ctx.save();
    roundRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = '#FFC83D';
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#FFB319';
    for (let sx = x - h; sx < x + w + h; sx += 22) {
      ctx.beginPath();
      ctx.moveTo(sx, y + h);
      ctx.lineTo(sx + 10, y + h);
      ctx.lineTo(sx + 10 + h * 0.85, y);
      ctx.lineTo(sx + h * 0.85, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 警示区粗深橙外框
    roundRect(ctx, x, y, w, h, 16);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#D98200';
    ctx.stroke();

    if (gimmicks.length === 1) {
      const g = gimmicks[0];
      // 左侧实心高饱和大徽章 + 右侧醒目操作提示
      const badgeW = 148;
      const badgeH = 44;
      const bx = x + 9;
      const by = y + (h - badgeH) / 2;

      roundRect(ctx, bx, by + 3, badgeW, badgeH, 13);
      ctx.fillStyle = g.solidDark;
      ctx.fill();
      roundRect(ctx, bx, by, badgeW, badgeH, 13);
      ctx.fillStyle = g.solidBg;
      ctx.fill();

      const iconCx = bx + 23;
      const iconCy = by + badgeH / 2;
      ctx.beginPath();
      ctx.arc(iconCx, iconCy, 15, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      drawGimmickIcon(ctx, g.type, iconCx, iconCy, 11.5);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '900 16px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(g.label, bx + 44, iconCy + 0.5, badgeW - 50);

      // 右侧深棕粗体醒目提示
      ctx.font = '800 12px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#4A2500';
      drawWrappedText(ctx, this.roundCfg.tip, bx + badgeW + 10, y + 22, w - badgeW - 26, 17);
    } else {
      // 多重怪招叠加：醒目深棕警示标题 + 2~3 个高对比实心图标徽章
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 13px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#4A2500';
      ctx.fillText(`⚡ 怪招警示 · 本轮 ${gimmicks.length} 项叠加！（数字全程可见）`, W / 2, y + 15);

      const innerPad = 10;
      const gap = 8;
      const itemW = (w - innerPad * 2 - gap * (gimmicks.length - 1)) / gimmicks.length;
      const itemY = y + 27;
      const itemH = 42;
      const isThree = gimmicks.length >= 3;

      gimmicks.forEach((g, idx) => {
        const ix = x + innerPad + idx * (itemW + gap);

        roundRect(ctx, ix, itemY + 3, itemW, itemH, 12);
        ctx.fillStyle = g.solidDark;
        ctx.fill();
        roundRect(ctx, ix, itemY, itemW, itemH, 12);
        ctx.fillStyle = g.solidBg;
        ctx.fill();

        const iconR = isThree ? 12.5 : 14.5;
        const iconCx = ix + iconR + 7;
        const iconCy = itemY + itemH / 2;
        ctx.beginPath();
        ctx.arc(iconCx, iconCy, iconR, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        drawGimmickIcon(ctx, g.type, iconCx, iconCy, isThree ? 9.5 : 11);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `900 ${isThree ? 13 : 15}px -apple-system, "PingFang SC", sans-serif`;
        ctx.fillStyle = '#FFFFFF';
        const text = isThree ? (g.shortLabel || g.label) : g.label;
        const textStartX = iconCx + iconR + 6;
        ctx.fillText(text, textStartX, iconCy + 0.5, Math.max(30, ix + itemW - textStartX - 6));
      });
    }

    ctx.restore();
  }

  _renderFirstRunBubble(ctx, W, y) {
    const text = this.playPhase === 'READY'
      ? '👇 新手指引：看好上方目标数字，点「开始计时」再点「停！」'
      : '✨ 新手指引：可用 ±0.10 / ±0.01 调到 0.00 拿 +100 分！';
    ctx.save();
    ctx.font = '800 12px -apple-system, "PingFang SC", sans-serif';
    const tw = ctx.measureText(text).width;
    const pw = Math.min(W - 28, tw + 24);
    const px = (W - pw) / 2;
    roundRect(ctx, px, y, pw, 26, 13);
    ctx.fillStyle = '#4A3425';
    ctx.fill();
    ctx.fillStyle = '#FFE066';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, W / 2, y + 13.5);
    ctx.restore();
  }

  _renderReadyControls(ctx, W, yTop) {
    const pad = 22;
    const btnW = W - pad * 2;

    const slowCount = this.getRunPropCount('slow');
    const canRefill = this.canRefillPropsInRun();
    const adReady = this.ads.isRealRewardedEnabled();
    const slowEmptyAndExhausted = !this.slowActive && slowCount <= 0 && !canRefill;
    const slowW = Math.min(this.slowActive ? 216 : 196, btnW - 44);
    const slowH = 36;
    const slowRect = { x: (W - slowW) / 2, y: yTop + 14, w: slowW, h: slowH };
    drawCandyButton(ctx, slowRect, {
      label: this.slowActive ? '蜗牛慢放已开启 · 0.5x' : '蜗牛慢放 0.5x',
      bg: this.slowActive ? COLORS.sky : (slowEmptyAndExhausted ? '#EFE7DE' : '#FFFFFF'),
      shadow: this.slowActive ? COLORS.skyDark : '#DFCBB4',
      textColor: this.slowActive ? '#FFFFFF' : (slowEmptyAndExhausted ? '#9E8E80' : COLORS.skyDark),
      radius: 18,
      fontSize: 13.5,
      depth: 3,
      pressed: this.ui.isPressed('prop_slow'),
      badge: this.slowActive
        ? '生效中'
        : (slowCount > 0 ? `×${slowCount}` : (canRefill ? (adReady ? '视频' : '补给') : '已用完')),
      badgeBg: this.slowActive
        ? COLORS.mintDark
        : (slowCount > 0 ? COLORS.skyDark : (canRefill ? COLORS.peach : '#9E8E80'))
    });
    this.ui.register('prop_slow', slowRect, () => this.onToggleSlowProp());

    const startRect = { x: pad, y: yTop + 68, w: btnW, h: 66 };
    const startSubLabel = this.activeBuff === 'shield'
      ? '🛡️ 护盾生效中！本轮容错放宽到 ±0.70 秒！'
      : this.activeBuff === 'magnet'
        ? '🧲 磁力吸盘生效中！停进 ±0.05 秒自动吸满！'
        : (this.roundCfg.isGolden ? '🌟 黄金翻倍轮！本轮得分 ×2 + 通关抽惊喜 Buff！' : '每轮仅 1 次机会 · 超过 0.50 秒即淘汰！');
    drawCandyButton(ctx, startRect, {
      label: '开始计时',
      subLabel: startSubLabel,
      bg: COLORS.mint,
      shadow: COLORS.mintDark,
      radius: 22,
      fontSize: 22,
      pressed: this.ui.isPressed('btn_start')
    });
    this.ui.register('btn_start', startRect, () => this.onPressStartTimer());
  }

  _renderRunningControls(ctx, W, yTop) {
    const pad = 22;
    const btnW = W - pad * 2;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = this.activeBuff === 'shield' ? COLORS.mintDark : this.roundCfg.tier.shellDark;
    const runHint = this.activeBuff === 'shield'
      ? `🛡️ 护盾护体中 · 盯紧目标 ${formatCs(this.roundCfg.targetCs)}！`
      : this.activeBuff === 'magnet'
        ? `🧲 磁力吸盘就绪 · 停进 ±0.05 秒直接吸进 0.00！`
        : `盯紧目标 ${formatCs(this.roundCfg.targetCs)}，按下瞬间锁定时间！`;
    ctx.fillText(runHint, W / 2, yTop + 26);
    ctx.restore();

    const stopRect = { x: pad, y: yTop + 50, w: btnW, h: 82 };
    drawCandyButton(ctx, stopRect, {
      label: '停 ！',
      subLabel: this.activeBuff === 'shield' ? '护盾加持：控制在 ±0.70 秒以内即可得分晋级' : '控制在 ±0.50 秒以内即可得分晋级',
      bg: COLORS.coral,
      shadow: COLORS.coralDark,
      radius: 24,
      fontSize: 28,
      pressed: this.ui.isPressed('btn_stop')
    });
    this.ui.register('btn_stop', stopRect, () => this.onPressStopTimer(), { triggerOnDown: true });
  }

  _renderTweakControls(ctx, W, yTop) {
    const pad = 16;
    const innerW = W - pad * 2;
    const ev = this._evaluateCurrentTweak();
    const maxPts = 100 * ev.multiplier;

    // 1. 当前误差与预计得分条
    const infoRect = { x: pad, y: yTop, w: innerW, h: 46 };
    drawCard(ctx, infoRect.x, infoRect.y, infoRect.w, infoRect.h, {
      radius: 14,
      fill: ev.stars === 3 ? '#FFF8DB' : '#FFFFFF',
      border: ev.stars === 3 ? COLORS.starGold : '#EFE0CE'
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '800 13.5px -apple-system, "PingFang SC", sans-serif';
    const infoMaxW = Math.max(120, infoRect.w - 88);
    if (ev.stars === 3) {
      ctx.fillStyle = COLORS.sunDark;
      ctx.fillText(`🎯 完美 0.00秒 · 拿满 +${ev.points} 分！`, infoRect.x + 12, infoRect.y + 23, infoMaxW);
    } else {
      ctx.fillStyle = ev.stars === 2 ? COLORS.mintDark : COLORS.coralDark;
      ctx.fillText(`误差 ${formatDiffCs(ev.diff)} · +${ev.points} 分（可调至${maxPts}分）`, infoRect.x + 12, infoRect.y + 23, infoMaxW);
    }
    drawStarsRow(ctx, infoRect.x + infoRect.w - 42, infoRect.y + 23, ev.stars, 8.5, 19);

    // 2. 四个微调道具按钮：-0.10, -0.01, +0.01, +0.10
    const gap = 8;
    const btnW = (innerW - gap * 3) / 4;
    const tweakY = yTop + 58;
    const c10 = this.getRunPropCount('adjust10');
    const c1 = this.getRunPropCount('adjust1');
    const canRefill = this.canRefillPropsInRun();

    const tweaks = [
      { id: 'tw_m10', label: '-0.10', key: 'adjust10', delta: -10, count: c10, bg: COLORS.sky, sh: COLORS.skyDark },
      { id: 'tw_m1',  label: '-0.01', key: 'adjust1',  delta: -1,  count: c1,  bg: COLORS.lavender, sh: COLORS.lavenderDark },
      { id: 'tw_p1',  label: '+0.01', key: 'adjust1',  delta: 1,   count: c1,  bg: COLORS.lavender, sh: COLORS.lavenderDark },
      { id: 'tw_p10', label: '+0.10', key: 'adjust10', delta: 10,  count: c10, bg: COLORS.sky, sh: COLORS.skyDark }
    ];

    const adReady = this.ads.isRealRewardedEnabled();
    tweaks.forEach((t, idx) => {
      const rect = { x: pad + idx * (btnW + gap), y: tweakY, w: btnW, h: 52 };
      const needRefill = t.count <= 0;
      const exhausted = needRefill && !canRefill;
      drawCandyButton(ctx, rect, {
        label: t.label,
        subLabel: '秒',
        bg: exhausted ? '#D8CCC0' : t.bg,
        shadow: exhausted ? '#BFB2A5' : t.sh,
        textColor: exhausted ? '#8E8074' : '#FFFFFF',
        radius: 14,
        fontSize: 16,
        pressed: this.ui.isPressed(t.id),
        badge: needRefill ? (canRefill ? (adReady ? '视频' : '补给') : '已用完') : `×${t.count}`,
        badgeBg: needRefill ? (canRefill ? COLORS.peach : '#9E8E80') : '#4A3425'
      });
      this.ui.register(t.id, rect, () => this.onUseTweakProp(t.key, t.delta));
    });

    // 3. 确认得分进入下一轮（无重玩按钮！黄金轮通关后自动进入抽惊喜 Buff 环节）
    const submitRect = { x: pad, y: yTop + 126, w: innerW, h: 58 };
    const isPerfect = ev.stars === 3;
    const submitLabel = this.roundCfg.isGolden
      ? (isPerfect ? `🌟 拿下 +${ev.points} 分 · 抽黄金惊喜 Buff！` : `🌟 确认 +${ev.points} 分 · 抽黄金惊喜 Buff！`)
      : (isPerfect ? `拿下 +${ev.points} 分 · 进入第 ${this.roundNum + 1} 轮！` : `确认 +${ev.points} 分 · 进入第 ${this.roundNum + 1} 轮`);
    drawCandyButton(ctx, submitRect, {
      label: submitLabel,
      bg: (isPerfect || this.roundCfg.isGolden) ? COLORS.sun : COLORS.mint,
      shadow: (isPerfect || this.roundCfg.isGolden) ? COLORS.sunDark : COLORS.mintDark,
      textColor: (isPerfect || this.roundCfg.isGolden) ? COLORS.textMain : '#FFFFFF',
      radius: 18,
      fontSize: 17.5,
      pressed: this.ui.isPressed('btn_confirm')
    });
    this.ui.register('btn_confirm', submitRect, () => this.onConfirmScore());
  }

  _renderTransitionBanner(ctx, W, yTop) {
    const pad = 28;
    const rect = { x: pad, y: yTop + 44, w: W - pad * 2, h: 64 };
    drawCard(ctx, rect.x, rect.y, rect.w, rect.h, {
      radius: 20,
      fill: '#FFF7DB',
      border: COLORS.starGold,
      borderWidth: 2.5
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 20px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.sunDark;
    ctx.fillText(`得分 +${this.lastRoundGain}！正在进入第 ${this.roundNum + 1} 轮…`, W / 2, rect.y + 32);
  }

  // ==================== 弹窗渲染 ====================

  _renderHelpModal(ctx, W, H) {
    this._drawModalBackdrop(ctx, W, H);
    const cw = Math.min(340, W - 36);
    const ch = 448;
    const cx = (W - cw) / 2;
    const cy = (H - ch) / 2;

    drawCard(ctx, cx, cy, cw, ch, { radius: 24, fill: '#FFFDF8', border: COLORS.sun, borderWidth: 3 });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 22px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.coral;
    ctx.fillText('《停准这一秒》无尽规则', W / 2, cy + 36);

    const adReady = this.ads.isRealRewardedEnabled();
    const rules = [
      '1. 无总关卡上限！看准目标时刻点「开始」再点「停！」，每轮不可重玩。',
      '2. 拉开分差计分：0.00秒 = +100分，≤ 0.10秒 = +50分，≤ 0.50秒 = +10分；连续 ≤ 0.10秒 额外叠加连击暴击加分！',
      adReady
        ? '3. 停表瞬间超差即淘汰结算总分（每局有 1 次看视频复活机会）。'
        : '3. 停表瞬间超差即淘汰结算总分（每局赠送 1 次免费复活机会）。',
      adReady
        ? '4. 每局重置初始道具，容错内可用微调道具凑满分（每局额外有 1 次看视频补道具机会）。'
        : '4. 每局重置初始道具，容错内可用微调道具凑满分（每局额外有 1 次免费补道具机会）。',
      '5. 数字全程零遮挡！每 3 轮触发「🌟 黄金翻倍轮」得分 ×2 并抽惊喜 Buff（护盾/磁力/送道具），更有临门突袭、倒立、360° 慢旋、戏精假动作等趣味怪招！'
    ];

    ctx.textAlign = 'left';
    ctx.font = '600 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textMain;
    let y = cy + 74;
    rules.forEach((line) => {
      y = drawWrappedText(ctx, line, cx + 22, y, cw - 44, 19) + 25;
    });

    const okRect = { x: cx + 36, y: cy + ch - 66, w: cw - 72, h: 48 };
    drawCandyButton(ctx, okRect, {
      label: '明白啦，冲高分！',
      bg: COLORS.mint,
      shadow: COLORS.mintDark,
      radius: 16,
      fontSize: 17,
      pressed: this.ui.isPressed('help_ok')
    });
    this.ui.register('help_ok', okRect, () => {
      this.audio.playClick();
      this.modal = null;
    });
  }

  /**
   * 绘制中国音像与数字出版协会（CADPA）官方标准 8+ 适龄提示图标（严格保持 144:183 官方矢量路径与 #67C13D 标准色）
   */
  _ensureCadpaAsset() {
    if (!this._cadpaImgInit) {
      this._cadpaImgInit = true;
      try {
        const img = (typeof wx !== 'undefined' && typeof wx.createImage === 'function')
          ? wx.createImage()
          : (typeof Image !== 'undefined' ? new Image() : null);
        if (img) {
          img.onload = () => {
            this._cadpaImgReady = true;
          };
          img.src = 'src/cadpa8.png';
          this._cadpaImg = img;
        }
      } catch (e) {
        // ignore and fall back to official Path2D vector
      }
    }
    if (!this._cadpaVectors && typeof Path2D !== 'undefined') {
      this._cadpaVectors = {
        frame: new Path2D('M12,1h120c5.5,0,10,4.5,10,10v160c0,5.5-4.5,10-10,10H12c-5.5,0-10-4.5-10-10V11C2,5.5,6.5,1,12,1z'),
        green: new Path2D('M135,140H10c0,0,0.5-1.2,0-1s0-119,0-119c0-5.5,4.5-10,10-10h105c5.5,0,10,4.5,10,10'),
        white: [
          new Path2D('M97.9,86.4V73H84.4v-9.2h13.5V50.4h9v13.4h13.5V73h-13.5v13.4H97.9z'),
          new Path2D('M45.1,113.4l0.4,5.6h-0.4c-0.5-1.7-1.2-2.9-2.2-3.6c-0.9-0.7-2.1-1.1-3.4-1.1c-1.1,0-2.1,0.3-3,0.8c-0.9,0.6-1.6,1.4-2.1,2.7c-0.5,1.2-0.8,2.7-0.8,4.6c0,1.5,0.2,2.8,0.7,3.9c0.5,1.1,1.2,1.9,2.2,2.5c1,0.6,2.1,0.9,3.3,0.9c1.1,0,2-0.2,2.8-0.7c0.8-0.5,1.7-1.4,2.7-2.7l0.4,0.2c-0.8,1.5-1.8,2.6-2.9,3.2c-1.1,0.7-2.4,1-3.9,1c-2.7,0-4.9-1-6.4-3.1c-1.1-1.5-1.7-3.3-1.7-5.3c0-1.7,0.4-3.2,1.1-4.6c0.7-1.4,1.8-2.5,3.1-3.2c1.3-0.8,2.7-1.1,4.3-1.1c1.2,0,2.4,0.3,3.5,0.9c0.3,0.2,0.6,0.3,0.7,0.3c0.2,0,0.4-0.1,0.6-0.2c0.2-0.2,0.4-0.5,0.5-0.9H45.1z'),
          new Path2D('M58.1,124.8h-6.4l-1.1,2.6c-0.3,0.6-0.4,1.1-0.4,1.4c0,0.3,0.1,0.5,0.4,0.7c0.2,0.2,0.8,0.3,1.6,0.4v0.5h-5.2v-0.5c0.7-0.1,1.1-0.3,1.3-0.5c0.4-0.4,0.9-1.2,1.4-2.4l5.8-13.6h0.4l5.8,13.8c0.5,1.1,0.9,1.8,1.3,2.2c0.4,0.3,0.9,0.5,1.6,0.6v0.5h-6.5v-0.5c0.7,0,1.1-0.1,1.3-0.3c0.2-0.2,0.3-0.4,0.3-0.7c0-0.4-0.2-0.9-0.5-1.7L58.1,124.8z M57.8,123.9l-2.8-6.7l-2.9,6.7H57.8z'),
          new Path2D('M65.2,130.4v-0.5h0.6c0.7,0,1.2-0.2,1.5-0.7c0.2-0.3,0.3-0.9,0.3-1.8v-10.7c0-1-0.1-1.7-0.3-1.9c-0.3-0.4-0.8-0.5-1.4-0.5h-0.6v-0.5h6.7c2.5,0,4.4,0.3,5.6,0.8c1.3,0.6,2.3,1.5,3.1,2.8c0.8,1.3,1.2,2.8,1.2,4.5c0,2.3-0.7,4.2-2.1,5.8c-1.6,1.7-4,2.6-7.2,2.6H65.2z M69.9,129.2c1,0.2,1.9,0.3,2.6,0.3c1.9,0,3.5-0.7,4.7-2c1.2-1.3,1.9-3.1,1.9-5.4c0-2.3-0.6-4.1-1.9-5.4s-2.8-2-4.8-2c-0.7,0-1.6,0.1-2.5,0.4V129.2z'),
          new Path2D('M87.9,122.6v4.8c0,1,0.1,1.7,0.3,1.9c0.3,0.4,0.8,0.5,1.4,0.5h0.6v0.5h-7.1v-0.5h0.6c0.7,0,1.2-0.2,1.5-0.7c0.2-0.3,0.2-0.9,0.2-1.8v-10.7c0-1-0.1-1.7-0.3-1.9c-0.3-0.4-0.8-0.5-1.4-0.5h-0.6v-0.5h6.1c1.5,0,2.6,0.2,3.5,0.5c0.9,0.3,1.6,0.8,2.2,1.5s0.9,1.6,0.9,2.6c0,1.4-0.4,2.4-1.3,3.3c-0.9,0.8-2.2,1.3-3.8,1.3c-0.4,0-0.8,0-1.3-0.1S88.5,122.7,87.9,122.6z M87.9,121.9c0.4,0.1,0.8,0.1,1.1,0.2c0.3,0,0.6,0.1,0.9,0.1c0.8,0,1.6-0.3,2.2-1c0.6-0.7,0.9-1.5,0.9-2.5c0-0.7-0.1-1.4-0.4-2s-0.7-1.1-1.2-1.4c-0.5-0.3-1.1-0.5-1.8-0.5c-0.4,0-0.9,0.1-1.6,0.2V121.9z'),
          new Path2D('M105.8,124.8h-6.4l-1.1,2.6c-0.3,0.6-0.4,1.1-0.4,1.4c0,0.3,0.1,0.5,0.4,0.7c0.2,0.2,0.8,0.3,1.6,0.4v0.5h-5.2v-0.5c0.7-0.1,1.1-0.3,1.3-0.5c0.4-0.4,0.9-1.2,1.4-2.4l5.8-13.6h0.4l5.8,13.8c0.5,1.1,0.9,1.8,1.3,2.2c0.4,0.3,0.9,0.5,1.6,0.6v0.5h-6.5v-0.5c0.7,0,1.1-0.1,1.3-0.3c0.2-0.2,0.3-0.4,0.3-0.7c0-0.4-0.2-0.9-0.5-1.7L105.8,124.8z M105.5,123.9l-2.8-6.7l-2.9,6.7H105.5z'),
          new Path2D('M41.9,66.7c-3.4-1.4-5.9-3.4-7.4-5.9s-2.3-5.3-2.3-8.3c0-5.1,1.8-9.4,5.4-12.7c3.6-3.3,8.7-5,15.3-5c6.5,0,11.6,1.7,15.2,5s5.4,7.6,5.4,12.7c0,3.2-0.8,6-2.5,8.5c-1.7,2.5-4,4.4-7,5.7c3.8,1.5,6.7,3.8,8.7,6.7c2,2.9,3,6.3,3,10.2c0,6.3-2,11.5-6.1,15.5c-4,4-9.4,6-16.1,6c-6.3,0-11.5-1.6-15.6-4.9c-4.9-3.9-7.4-9.2-7.4-15.9c0-3.7,0.9-7.1,2.8-10.2C35,70.8,37.9,68.4,41.9,66.7z M43.4,82.9c0,3.6,0.9,6.5,2.8,8.5c1.9,2,4.2,3,7,3c2.7,0,5-1,6.8-2.9s2.7-4.8,2.7-8.5c0-3.2-0.9-5.8-2.7-7.8c-1.8-2-4.1-2.9-6.9-2.9c-3.2,0-5.6,1.1-7.2,3.3C44.2,77.9,43.4,80.3,43.4,82.9z M44.6,53.4c0,2.6,0.7,4.7,2.2,6.1c1.5,1.5,3.5,2.2,5.9,2.2c2.5,0,4.5-0.7,6-2.2S61,56,61,53.4c0-2.5-0.7-4.4-2.2-5.9c-1.5-1.5-3.4-2.2-5.9-2.2c-2.5,0-4.5,0.8-6,2.2S44.6,50.9,44.6,53.4z')
        ],
        black: [
          new Path2D('M23.4,164.9c0.6,0.3,1.3,0.8,2.4,1.3c1.9,1,4.5,1.1,7.5,1.1c2.8,0,7.1-0.3,9.8-0.6c-0.4,0.9-0.8,2.4-0.9,3.2c-1.9,0.1-6.4,0.3-9.1,0.3c-3.4,0-5.8-0.3-7.9-1.4c-1.3-0.6-2.2-1.4-2.9-1.4c-1,0-2.4,1.6-3.6,3.2l-2.1-2.9c1.2-1.1,2.4-2,3.6-2.6v-7.5h-3.4v-3.1h6.6V164.9z M21.4,152c-0.8-1.3-2.6-3.2-4.1-4.6l2.4-1.9c1.5,1.3,3.4,3.1,4.3,4.4L21.4,152z M32.2,154h-7.4v-2.9h7.4v-2.4c-1.8,0.2-3.7,0.3-5.4,0.3c-0.1-0.8-0.5-1.9-0.8-2.6c4.7-0.3,10.2-0.9,13.6-1.8l1.6,2.7c-1.7,0.4-3.6,0.7-5.6,1v2.7h7.2v2.9h-7.2v2.6h5.5v8.7H26.9v-8.7h5.4V154z M37.8,159.3H30v3.4h7.8V159.3z'),
          new Path2D('M65.9,145.4c-0.1,0.3-0.2,0.5-0.3,0.8c1.4,2.7,3.8,5.6,6,7.3c-0.8,0.6-1.9,1.8-2.4,2.6c-1.8-1.6-3.6-4.2-5.1-6.8c-1.4,2.6-3.2,4.9-5.4,6.7c-0.2-0.3-0.6-0.8-1.1-1.3v0.7H45v-2.5h1.4v-6.5h2.7v6.5h1.5v-8h2.9v3h3.9v2.6h-3.9v2.4h3.8c2.4-2.2,4.5-5.4,5.6-8.4L65.9,145.4z M54.6,156.3h2.6v14.3h-2.6v-1.4l-9,0.6v-13.4h2.6v8.3c1.6-2.1,2-5.3,2.3-8.9L53,156c-0.1,1.8-0.3,3.4-0.7,4.9c0.9,1.1,1.7,2.4,2.2,3.4V156.3z M54.6,166.8v-2l-1.7,1.5c-0.3-0.7-0.8-1.6-1.4-2.5c-0.4,1.1-1,2.1-1.7,3c-0.3-0.4-1-1.1-1.6-1.6v1.8L54.6,166.8z M70.6,159c-1.2,2.5-3.2,5.4-4.9,7.6c0.9,0.7,1.7,1.4,2.2,1.9l-1.9,2.6c-1.7-1.7-5.2-4.5-7.7-6.5l1.7-2.2c0.9,0.7,2,1.5,3.1,2.4c1-1.2,2-2.7,2.9-4.1h-7.6v-2.9h9.4l0.5-0.2L70.6,159z M63.9,152.8c0.9,1,1.9,2.4,2.4,3.3l-2.6,1.4c-0.4-0.9-1.5-2.4-2.3-3.5L63.9,152.8z'),
          new Path2D('M79.1,160.4v6.5c0,1.5-0.3,2.4-1.1,2.9c-0.8,0.6-2.1,0.7-3.9,0.6c-0.1-0.8-0.4-2.2-0.9-3.1c1,0,2,0,2.3,0c0.3,0,0.5-0.1,0.5-0.5v-5.6c-0.9,0.3-1.8,0.5-2.6,0.7l-0.8-3.2c1-0.2,2.1-0.5,3.3-0.8v-5h-3V150h3v-5.3h3v5.3h2.8v3.1h-2.8v4.1l2.5-0.7l0.4,3L79.1,160.4z M91.8,167.5c0.6,0.1,1.3,0.1,2,0.1c1,0,4.4,0,5.6,0c-0.4,0.7-0.8,2.1-0.9,2.9h-4.9c-3.7,0-6.5-0.7-8.4-4.1c-0.7,1.8-1.7,3.2-2.9,4.4c-0.5-0.5-1.8-1.6-2.4-2c2.3-1.8,3.5-5,3.9-8.8l3,0.4c-0.1,1-0.3,2-0.5,2.8c0.6,1.6,1.4,2.6,2.4,3.3v-7.3h-6.6v-2.7h16.5v2.7h-6.8v2.5h5.3v2.6h-5.3V167.5z M97.2,155.2H83.5v-9.7h13.8V155.2z M94,147.9h-7.5v1.4H94V147.9z M94,151.4h-7.5v1.4H94V151.4z'),
          new Path2D('M109.1,159.5c-1.2,3.3-3.3,6.7-5.3,8.8c-0.7-0.6-2.2-1.6-3.1-2c2-1.8,3.9-4.8,4.9-7.7L109.1,159.5z M115.9,156.5v10.4c0,1.9-0.4,2.8-1.7,3.3c-1.3,0.5-3.1,0.6-5.6,0.6c-0.2-1-0.7-2.5-1.2-3.6c1.6,0.1,3.6,0.1,4.1,0.1c0.5,0,0.7-0.1,0.7-0.5v-10.3h-10.7v-3.3h24.9v3.3H115.9z M123.9,149.8h-19.7v-3.3h19.7V149.8z M121.9,158.4c1.8,2.6,3.9,6,4.6,8.3l-3.5,1.5c-0.6-2.3-2.5-5.9-4.3-8.6L121.9,158.4z')
        ]
      };
    }
  }

  _drawCadpa8Badge(ctx, rect, pressed = false) {
    const { x, y, w, h } = rect;
    const dy = pressed ? 1.5 : 0;
    this._ensureCadpaAsset();

    ctx.save();
    if (this._cadpaVectors) {
      ctx.translate(x, y + dy);
      ctx.scale(w / 144, h / 183);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill(this._cadpaVectors.frame);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#000000';
      ctx.stroke(this._cadpaVectors.frame);

      ctx.fillStyle = '#67C13D';
      ctx.fill(this._cadpaVectors.green);

      ctx.fillStyle = '#FFFFFF';
      this._cadpaVectors.white.forEach((p) => ctx.fill(p));

      ctx.fillStyle = '#000000';
      this._cadpaVectors.black.forEach((p) => ctx.fill(p));
    } else if (this._cadpaImg && this._cadpaImgReady) {
      ctx.drawImage(this._cadpaImg, x, y + dy, w, h);
    }
    ctx.restore();
  }

  _renderAgeRatingModal(ctx, W, H) {
    this._drawModalBackdrop(ctx, W, H);
    const cw = Math.min(342, W - 36);
    const ch = Math.min(448, H - 56);
    const cx = (W - cw) / 2;
    const cy = (H - ch) / 2;

    drawCard(ctx, cx, cy, cw, ch, {
      radius: 24,
      fill: '#FFFFFF',
      border: '#FFFFFF',
      borderWidth: 0,
      shadow: 'rgba(54, 38, 26, 0.22)'
    });

    // 顶部官方标准 CADPA 8+ 徽章（144:183 标准比例）+ 标题
    const miniW = 42;
    const miniH = 53;
    this._drawCadpa8Badge(ctx, { x: cx + 22, y: cy + 22, w: miniW, h: miniH }, false);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '900 20px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#2C2119';
    ctx.fillText('适龄提示', cx + 76, cy + 37);
    ctx.font = '600 12.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#8C7868';
    ctx.fillText('停准这一秒 · CADPA 8+', cx + 76, cy + 59);

    // 与微信公众平台后台 8+ 适龄提示生成正文逐字保持一致
    const items = [
      '（1）本游戏是一款休闲类游戏，适用于年满8周岁及以上的用户，建议未成年人在家长监护下使用游戏产品。',
      '（2）本游戏基于轻松可爱的卡通闹钟的背景，画面风格非写实，没有基于历史和真实事件改编的内容，主要玩法为单人模式，没有基于语音和文字的陌生人社交系统。',
      '（3）本游戏中有用户实名认证系统，认证为未成年人的用户将接受以下管理：游戏中无付费内容；未成年人用户仅可在周五、周六、周日和法定节假日每日20时至21时使用。',
      '（4）本游戏以趣味精准计时挑战为主题，游戏有助于用户锻炼反应速度、手眼协调能力与时间节奏感，提升专注力并调动积极情绪，缓解日常压力。'
    ];

    ctx.textAlign = 'left';
    ctx.font = '500 12px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#4A3A2E';
    let y = cy + 94;
    items.forEach((line) => {
      y = drawWrappedText(ctx, line, cx + 22, y, cw - 44, 18) + 24;
    });

    const btnW = Math.round(cw * 0.56);
    const okRect = { x: cx + (cw - btnW) / 2, y: cy + ch - 64, w: btnW, h: 46 };
    drawCandyButton(ctx, okRect, {
      label: '我知道了',
      bg: COLORS.coral,
      shadow: COLORS.coralDark,
      radius: 23,
      fontSize: 16,
      pressed: this.ui.isPressed('age_ok')
    });
    this.ui.register('age_ok', okRect, () => {
      this.audio.playClick();
      this.modal = null;
    });
  }

  _renderAdPromptModal(ctx, W, H) {
    this._drawModalBackdrop(ctx, W, H);
    const cw = Math.min(330, W - 40);
    const ch = 310;
    const cx = (W - cw) / 2;
    const cy = (H - ch) / 2;

    drawCard(ctx, cx, cy, cw, ch, { radius: 24, fill: '#FFFDF8', border: COLORS.peach, borderWidth: 3 });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 21px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.peachDark;
    ctx.fillText('道具补给站', W / 2, cy + 36);

    const adReady = this.ads.isRealRewardedEnabled();
    ctx.font = '600 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textSub;
    ctx.fillText(adReady ? '当前道具用完啦！本局限 1 次看小视频' : '当前道具用完啦！本局限领 1 次', W / 2, cy + 72);
    ctx.fillText('即可一次性领取本局道具大礼包：', W / 2, cy + 94);

    const pack = AD_CONFIG.rewardPack;
    const boxRect = { x: cx + 22, y: cy + 116, w: cw - 44, h: 66 };
    drawCard(ctx, boxRect.x, boxRect.y, boxRect.w, boxRect.h, {
      radius: 14,
      fill: '#FFF4E6',
      border: '#F5D6B3',
      shadow: null
    });
    ctx.font = '800 15px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textMain;
    ctx.fillText(`±0.10秒 ×${pack.adjust10}   ±0.01秒 ×${pack.adjust1}   蜗牛 ×${pack.slow}`, W / 2, boxRect.y + 33);

    const watchRect = { x: cx + 24, y: cy + 198, w: cw - 48, h: 48 };
    drawCandyButton(ctx, watchRect, {
      label: adReady ? '看视频免费领取' : '免费领取道具补给包',
      bg: COLORS.coral,
      shadow: COLORS.coralDark,
      radius: 16,
      fontSize: 16,
      pressed: this.ui.isPressed('ad_watch')
    });
    this.ui.register('ad_watch', watchRect, () => this.onConfirmWatchPropAd());

    const cancelRect = { x: cx + 64, y: cy + 258, w: cw - 128, h: 36 };
    drawCandyButton(ctx, cancelRect, {
      label: '暂不需要',
      bg: '#F3EAE0',
      shadow: '#DFD2C3',
      textColor: COLORS.textSub,
      radius: 12,
      fontSize: 13,
      pressed: this.ui.isPressed('ad_cancel')
    });
    this.ui.register('ad_cancel', cancelRect, () => {
      this.audio.playClick();
      this.modal = null;
    });
  }

  _renderReviveModal(ctx, W, H) {
    this._drawModalBackdrop(ctx, W, H);
    const cw = Math.min(336, W - 36);
    const ch = 330;
    const cx = (W - cw) / 2;
    const cy = (H - ch) / 2;

    drawCard(ctx, cx, cy, cw, ch, { radius: 26, fill: '#FFFDF8', border: COLORS.coral, borderWidth: 3 });

    const f = this.failInfo;
    const limitStr = f && f.failOverCs === JUDGE_CONFIG.shieldFailOverCs ? '0.70' : '0.50';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 23px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.coralDark;
    ctx.fillText(`哎呀！超过 ${limitStr} 秒啦`, W / 2, cy + 40);

    const statRect = { x: cx + 22, y: cy + 68, w: cw - 44, h: 84 };
    drawCard(ctx, statRect.x, statRect.y, statRect.w, statRect.h, {
      radius: 16,
      fill: '#FFF3F1',
      border: '#F7CFC9',
      shadow: null
    });

    ctx.font = '700 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textMain;
    ctx.fillText(`目标 ${formatCs(f.targetCs)}   你的停表 ${formatCs(f.stoppedCs)}`, W / 2, statRect.y + 27);
    ctx.font = '800 16px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.danger;
    ctx.fillText(`本轮误差 ${formatDiffCs(f.diffCs)}（当前已攒 ${this.totalScore} 分）`, W / 2, statRect.y + 57);

    ctx.font = '600 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textSub;
    ctx.fillText('每局可复活 1 次，保留当前总分重打本轮！', W / 2, cy + 176);

    const reviveRect = { x: cx + 24, y: cy + 198, w: cw - 48, h: 54 };
    drawCandyButton(ctx, reviveRect, {
      label: this.ads.isRealRewardedEnabled() ? '看视频复活 · 保留总分继续' : '免费复活 · 保留总分继续',
      bg: COLORS.mint,
      shadow: COLORS.mintDark,
      radius: 18,
      fontSize: 16,
      pressed: this.ui.isPressed('revive_watch')
    });
    this.ui.register('revive_watch', reviveRect, () => this.onConfirmWatchReviveAd());

    const endRect = { x: cx + 52, y: cy + 266, w: cw - 104, h: 40 };
    drawCandyButton(ctx, endRect, {
      label: '结束本局 · 查看总分',
      bg: '#F3EAE0',
      shadow: '#DFD2C3',
      textColor: COLORS.textSub,
      radius: 14,
      fontSize: 14,
      pressed: this.ui.isPressed('revive_end')
    });
    this.ui.register('revive_end', endRect, () => this.onDeclineRevive());
  }

  _renderBuffRewardModal(ctx, W, H) {
    const buff = this.pendingBuffReward;
    if (!buff) return;
    this._drawModalBackdrop(ctx, W, H);
    const cw = Math.min(338, W - 36);
    const ch = 336;
    const cx = (W - cw) / 2;
    const cy = (H - ch) / 2;

    drawCard(ctx, cx, cy, cw, ch, {
      radius: 26,
      fill: '#FFFDF5',
      border: COLORS.starGold,
      borderWidth: 3.5,
      shadow: 'rgba(130, 88, 22, 0.28)'
    });

    // 顶部暖金祝贺丝带胶囊
    const ribbonW = 196;
    const ribbonH = 28;
    const rx = W / 2 - ribbonW / 2;
    const ry = cy - 14;
    roundRect(ctx, rx, ry, ribbonW, ribbonH, 14);
    ctx.fillStyle = '#FFB800';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#FFFDF5';
    ctx.stroke();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#523000';
    ctx.fillText('🌟 黄金翻倍轮 · 惊喜 Buff', W / 2, ry + ribbonH / 2 + 0.5);

    // Buff 彩色圆徽章标签
    const tagBg = buff.type === 'shield' ? '#E0F7F4' : (buff.type === 'magnet' ? '#FFF1DC' : '#FFEAF0');
    const tagBorder = buff.type === 'shield' ? COLORS.mint : (buff.type === 'magnet' ? '#FF9E44' : COLORS.coral);
    const tagFg = buff.type === 'shield' ? COLORS.mintDark : (buff.type === 'magnet' ? '#C96A00' : COLORS.coralDark);
    const tagW = 148;
    const tagH = 34;
    drawCard(ctx, W / 2 - tagW / 2, cy + 32, tagW, tagH, {
      radius: 17,
      fill: tagBg,
      border: tagBorder,
      borderWidth: 2,
      shadow: null
    });
    ctx.font = '900 15px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = tagFg;
    ctx.fillText(buff.tag, W / 2, cy + 32 + tagH / 2 + 0.5);

    // 超大俏皮夸夸标题（如「你真棒！护盾送给你！」）
    ctx.font = '900 22px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.coralDark;
    ctx.fillText(buff.title, W / 2, cy + 96, cw - 36);

    // 本轮得分总结小字
    ctx.font = '800 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#B56E00';
    ctx.fillText(`本轮狂揽 +${this.lastRoundGain} 分（当前总分 ${this.totalScore} 分）`, W / 2, cy + 126, cw - 36);

    // 暖色效果说明大卡
    const descBox = { x: cx + 20, y: cy + 148, w: cw - 40, h: 92 };
    drawCard(ctx, descBox.x, descBox.y, descBox.w, descBox.h, {
      radius: 16,
      fill: '#FFF6DF',
      border: '#F5D27E',
      borderWidth: 2,
      shadow: null
    });
    ctx.textAlign = 'left';
    ctx.font = '800 14.5px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textMain;
    drawWrappedText(ctx, buff.desc, descBox.x + 16, descBox.y + 30, descBox.w - 32, 24);
    ctx.restore();

    // 底部确认收下按钮
    const okRect = { x: cx + 22, y: cy + ch - 72, w: cw - 44, h: 52 };
    drawCandyButton(ctx, okRect, {
      label: `收下惊喜 · 冲第 ${this.roundNum + 1} 轮！`,
      bg: COLORS.sun,
      shadow: COLORS.sunDark,
      textColor: '#4A2B00',
      radius: 18,
      fontSize: 17.5,
      pressed: this.ui.isPressed('buff_accept')
    });
    this.ui.register('buff_accept', okRect, () => this.onAcceptBuffReward());
  }

  _renderGameOverModal(ctx, W, H) {
    if (!this.gameOverInfo) return;
    this._drawModalBackdrop(ctx, W, H);
    const info = this.gameOverInfo;
    const cw = Math.min(342, W - 34);
    const ch = 406;
    const cx = (W - cw) / 2;
    const cy = (H - ch) / 2;

    drawCard(ctx, cx, cy, cw, ch, {
      radius: 26,
      fill: '#FFFDF8',
      border: info.isNewBest && info.totalScore > 0 ? COLORS.starGold : COLORS.coral,
      borderWidth: 3
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 16px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textSub;
    ctx.fillText('本局无尽挑战结束', W / 2, cy + 34);

    // 超大总分展示（分别用对应字号测宽后整体居中，杜绝数字与「分」重叠）
    ctx.save();
    const scoreStr = `${info.totalScore}`;
    const numFont = '900 54px "DIN Alternate", "Avenir Next", sans-serif';
    const unitFont = '800 20px -apple-system, "PingFang SC", sans-serif';
    ctx.font = numFont;
    const numW = ctx.measureText(scoreStr).width;
    ctx.font = unitFont;
    const unitW = ctx.measureText('分').width;
    const unitGap = 8;
    const groupW = numW + unitGap + unitW;
    const groupStartX = W / 2 - groupW / 2;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = numFont;
    ctx.fillStyle = COLORS.coral;
    ctx.fillText(scoreStr, groupStartX, cy + 88);

    ctx.font = unitFont;
    ctx.fillStyle = COLORS.textMain;
    ctx.fillText('分', groupStartX + numW + unitGap, cy + 97);
    ctx.restore();

    if (info.isNewBest && info.totalScore > 0) {
      const tagW = 148;
      roundRect(ctx, W / 2 - tagW / 2, cy + 124, tagW, 24, 12);
      ctx.fillStyle = '#FFF0B8';
      ctx.fill();
      ctx.font = '800 12px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#B87200';
      ctx.fillText('🎉 突破个人历史新纪录！', W / 2, cy + 136);
    }

    // 战绩摘要卡片
    const statRect = { x: cx + 22, y: cy + 158, w: cw - 44, h: 92 };
    drawCard(ctx, statRect.x, statRect.y, statRect.w, statRect.h, {
      radius: 16,
      fill: '#FFF6EB',
      border: '#F2DEC6',
      shadow: null
    });

    ctx.font = '700 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textMain;
    ctx.fillText(`成功闯过 ${info.roundsCleared} 轮 · 完美 0.00 共 ${info.perfectsInRun} 次`, W / 2, statRect.y + 26);

    ctx.font = '600 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textSub;
    ctx.fillText(`历史最高分：${info.bestScore} 分（最高 ${info.bestRound} 轮）`, W / 2, statRect.y + 52);

    if (info.failInfo) {
      ctx.font = '600 12px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = COLORS.danger;
      ctx.fillText(`止步第 ${info.failedRound} 轮（目标 ${formatCs(info.failInfo.targetCs)}，停在 ${formatCs(info.failInfo.stoppedCs)}）`, W / 2, statRect.y + 76);
    }

    // 再来一局
    const replayRect = { x: cx + 24, y: cy + 268, w: cw - 48, h: 54 };
    drawCandyButton(ctx, replayRect, {
      label: '再来一局 · 刷新纪录',
      bg: COLORS.coral,
      shadow: COLORS.coralDark,
      radius: 18,
      fontSize: 18,
      pressed: this.ui.isPressed('go_replay')
    });
    this.ui.register('go_replay', replayRect, () => {
      this.audio.playClick();
      this.startNewRun(1);
    });

    // 历史记录 + 炫耀给好友
    const subY = cy + 336;
    const subW = (cw - 48 - 12) / 2;

    const rankRect = { x: cx + 24, y: subY, w: subW, h: 46 };
    drawCandyButton(ctx, rankRect, {
      label: '历史记录',
      bg: COLORS.mint,
      shadow: COLORS.mintDark,
      radius: 14,
      fontSize: 15,
      pressed: this.ui.isPressed('go_rank')
    });
    this.ui.register('go_rank', rankRect, () => this.goRank());

    const shareRect = { x: cx + 24 + subW + 12, y: subY, w: subW, h: 46 };
    drawCandyButton(ctx, shareRect, {
      label: '炫耀给好友',
      bg: COLORS.sun,
      shadow: COLORS.sunDark,
      textColor: COLORS.textMain,
      radius: 14,
      fontSize: 15,
      pressed: this.ui.isPressed('go_share')
    });
    this.ui.register('go_share', shareRect, () => {
      this.audio.playClick();
      const shareText = `我在《停准这一秒》坚持了 ${info.roundsCleared} 轮，狂砍 ${info.totalScore} 分！越往后闹钟越怪，敢来比比谁分高吗？`;
      this._triggerShare(shareText, {
        score: info.totalScore > 0 ? info.totalScore : (this.storage.data.bestScore || 0),
        isRunBoast: info.totalScore > 0
      });
    });
  }

  _renderUpdateModal(ctx, W, H) {
    this._drawModalBackdrop(ctx, W, H);
    const cw = Math.min(326, W - 40);
    const ch = 296;
    const cx = (W - cw) / 2;
    const cy = (H - ch) / 2;

    drawCard(ctx, cx, cy, cw, ch, {
      radius: 26,
      fill: '#FFFDF8',
      border: COLORS.coral,
      borderWidth: 3,
      shadow: 'rgba(54, 38, 26, 0.24)'
    });

    // 顶部暖金色星章
    const badgeCx = W / 2;
    const badgeCy = cy + 44;
    ctx.save();
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF3CC';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = COLORS.starGold;
    ctx.stroke();
    ctx.restore();
    drawStar(ctx, badgeCx, badgeCy, 13, true);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 21px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.coralDark;
    ctx.fillText('发现新版本', W / 2, cy + 90);

    ctx.font = '600 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textMain;
    ctx.fillText('新版本已经准备就绪，立即重启体验！', W / 2, cy + 120);

    // 存档保留安心提示条
    const tipRect = { x: cx + 22, y: cy + 140, w: cw - 44, h: 34 };
    drawCard(ctx, tipRect.x, tipRect.y, tipRect.w, tipRect.h, {
      radius: 12,
      fill: '#FFF6EB',
      border: '#F2DEC6',
      borderWidth: 1.5,
      shadow: null
    });
    ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textSub;
    ctx.fillText('本地最高分与历史记录会自动保留', W / 2, tipRect.y + 17.5);
    ctx.restore();

    // 珊瑚红主按钮：立即更新
    const confirmRect = { x: cx + 24, y: cy + 190, w: cw - 48, h: 48 };
    drawCandyButton(ctx, confirmRect, {
      label: '立即更新',
      bg: COLORS.coral,
      shadow: COLORS.coralDark,
      radius: 18,
      fontSize: 17,
      pressed: this.ui.isPressed('update_now')
    });
    this.ui.register('update_now', confirmRect, () => {
      this.audio.playClick();
      this.modal = null;
      this.platform.applyUpdate();
    });

    // 柔和次按钮：稍后再说
    const laterRect = { x: cx + 64, y: cy + 250, w: cw - 128, h: 34 };
    drawCandyButton(ctx, laterRect, {
      label: '稍后再说',
      bg: '#F3EAE0',
      shadow: '#DFD2C3',
      textColor: COLORS.textSub,
      radius: 12,
      fontSize: 13,
      pressed: this.ui.isPressed('update_later')
    });
    this.ui.register('update_later', laterRect, () => {
      this.audio.playClick();
      this.modal = null;
    });
  }

  _renderSimAdOverlay(ctx, W, H) {
    this.ui.clear();
    ctx.save();
    ctx.fillStyle = 'rgba(20, 18, 28, 0.92)';
    ctx.fillRect(0, 0, W, H);

    const remain = Math.max(0, Math.ceil(this.ads.simState.duration - this.ads.simState.elapsed));
    const progress = Math.min(1, this.ads.simState.elapsed / this.ads.simState.duration);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 22px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('激励视频播放中（本地模拟）', W / 2, H * 0.42);

    ctx.font = '600 14px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#CFC9DD';
    ctx.fillText(`还有 ${remain} 秒即可「${this.ads.simState.reason}」`, W / 2, H * 0.48);

    const barW = Math.min(260, W - 80);
    const barX = (W - barW) / 2;
    const barY = H * 0.54;
    roundRect(ctx, barX, barY, barW, 12, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fill();

    roundRect(ctx, barX, barY, Math.max(12, barW * progress), 12, 6);
    ctx.fillStyle = COLORS.sun;
    ctx.fill();

    ctx.font = '500 12px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#9992AB';
    ctx.fillText('开通微信流量主后，在 src/config.js 填入 adUnitId 即切换真实广告', W / 2, H * 0.62);

    const closeRect = { x: W - 92, y: this.platform.safeTop, w: 74, h: 32 };
    drawCandyButton(ctx, closeRect, {
      label: '取消',
      bg: '#4D465E',
      shadow: '#322D40',
      radius: 12,
      fontSize: 13
    });
    this.ui.register('sim_ad_cancel', closeRect, () => this.ads.cancelSimulated());
    ctx.restore();
  }

  _drawModalBackdrop(ctx, W, H) {
    this.ui.clear();
    ctx.save();
    ctx.fillStyle = 'rgba(54, 38, 26, 0.52)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  _drawIconToggle(ctx, rect, id, text, active, onClick) {
    drawCandyButton(ctx, rect, {
      label: text,
      bg: active ? '#FFFFFF' : '#EFE5D9',
      shadow: active ? '#E5D3BE' : '#D5C7B8',
      textColor: active ? COLORS.coral : COLORS.textLight,
      radius: 12,
      fontSize: 14,
      pressed: this.ui.isPressed(id)
    });
    this.ui.register(id, rect, onClick);
  }

  _renderBannerPlaceholder(ctx, W, y) {
    // V1.0 过审干净模式：未开通真实 Banner 广告时不绘制任何“广告预留位”占位文字，保持画面清爽合规
    if (!this.ads.isRealBannerEnabled() && !AD_CONFIG.enableSimAdInPreview) return;
    if (this.ads.isRealBannerEnabled()) return;
    const bw = Math.min(320, W - 36);
    const bx = (W - bw) / 2;
    drawCard(ctx, bx, y, bw, 44, {
      radius: 12,
      fill: 'rgba(255, 255, 255, 0.72)',
      border: '#ECDCC8',
      borderWidth: 1.5,
      shadow: null
    });
    ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = COLORS.textLight;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Banner 广告位', W / 2, y + 22);
  }

  _renderMilestoneBanner(ctx, W) {
    const { text, life, maxLife } = this.milestoneBanner;
    const fadeIn = Math.min(1, (maxLife - life) / 0.25);
    const fadeOut = life < 0.4 ? life / 0.4 : 1;
    const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
    const slideOffset = (1 - fadeIn) * -14;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '900 13px -apple-system, "PingFang SC", sans-serif';
    const tw = ctx.measureText(text).width;
    const pw = Math.min(W - 28, tw + 34);
    const ph = 36;
    const px = (W - pw) / 2;
    const py = this.platform.safeTop + (this.toast.life > 0 ? 46 : 6) + slideOffset;

    roundRect(ctx, px, py + 3, pw, ph, 18);
    ctx.fillStyle = 'rgba(181, 110, 0, 0.26)';
    ctx.fill();

    const grad = ctx.createLinearGradient(px, py, px + pw, py);
    grad.addColorStop(0, '#FFE066');
    grad.addColorStop(1, '#FFB800');
    roundRect(ctx, px, py, pw, ph, 18);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FFFDF5';
    ctx.stroke();

    ctx.fillStyle = '#4A2600';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, W / 2, py + ph / 2 + 0.5, pw - 20);
    ctx.restore();
  }

  _renderToast(ctx, W) {
    const alpha = this.toast.life < 0.35 ? this.toast.life / 0.35 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 13px -apple-system, "PingFang SC", sans-serif';
    const tw = ctx.measureText(this.toast.text).width;
    const pw = Math.min(W - 36, tw + 34);
    const ph = 34;
    const px = (W - pw) / 2;
    const py = this.platform.safeTop + 4;

    roundRect(ctx, px, py, pw, ph, 17);
    ctx.fillStyle = 'rgba(74, 52, 37, 0.9)';
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.toast.text, W / 2, py + ph / 2 + 0.5);
    ctx.restore();
  }
}
