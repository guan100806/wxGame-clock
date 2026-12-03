/**
 * 《停准这一秒》玩法图鉴 · 实时实机动画演示引擎
 * 共收录 12 项完整玩法（8 项趣味怪招 + 4 项翻倍与 Buff），
 * 每项均驱动真实卡通大闹钟走表、触发机关并完美高光定格，支持随时点击「再看一遍」。
 */

import { COLORS, GOLDEN_TIER } from './config.js';
import { formatCs } from './rounds.js';

export const DEMO_CATEGORIES = [
  { id: 'gimmicks', label: '趣味怪招 (8)' },
  { id: 'buffs', label: '翻倍与 Buff (4)' }
];

export const DEMO_ITEMS = [
  // ==================== 8 项趣味怪招 ====================
  {
    id: 'ambush',
    category: 'gimmicks',
    iconType: 'ambush',
    name: '临门突袭',
    shortDesc: '最后 1 秒突然加速',
    solidBg: '#FF5722',
    solidDark: '#C41C00',
    shellColor: '#FF7043',
    shellDark: '#D84315',
    bellColor: '#FFD166',
    startCs: 0,
    targetCs: 300,
    stopAtCs: 300,
    isReverse: false,
    ambush: { triggerRemainCs: 120, rate: 1.72 },
    introCaption: '前半段稳如老狗 1.0x，看靠近目标瞬间…',
    triggerCaption: '⚡ 临门突袭！距离目标 1.2 秒突然 1.7x 冲刺！',
    resultCaption: '🎯 突袭也被稳稳拿捏！停在 03.00 拿下 +100 分！',
    resultPopup: '⚡ 稳住突袭！+100分！',
    resultMood: 'perfect'
  },
  {
    id: 'upside_down',
    category: 'gimmicks',
    iconType: 'upside_down',
    name: '闹钟倒立',
    shortDesc: '180° 倒立走表',
    solidBg: '#00897B',
    solidDark: '#005B4F',
    shellColor: '#26A69A',
    shellDark: '#00796B',
    bellColor: '#FFE066',
    startCs: 0,
    targetCs: 260,
    stopAtCs: 260,
    isReverse: false,
    isUpsideDown: true,
    introCaption: '🤸 闹钟 180° 上下倒立走表，数字全程清晰可见！',
    triggerCaption: '🤸 倒着看数字也能精准预判节奏！',
    resultCaption: '🎯 停表瞬间自动回正，02.60 完美 +100 分！',
    resultPopup: '🤸 倒立满分！+100分！',
    resultMood: 'perfect'
  },
  {
    id: 'spin',
    category: 'gimmicks',
    iconType: 'spin',
    name: '慢旋摩天轮',
    shortDesc: '360° 匀速自转',
    solidBg: '#7E57C2',
    solidDark: '#4D2C91',
    shellColor: '#9575CD',
    shellDark: '#5E35B1',
    bellColor: '#FFD166',
    startCs: 0,
    targetCs: 280,
    stopAtCs: 280,
    isReverse: false,
    spinSpeed: 1.05,
    introCaption: '🌀 闹钟变身 360° 摩天轮缓慢旋转，盯紧屏幕！',
    triggerCaption: '🌀 顺着旋转盯住 02.80 准备下手！',
    resultCaption: '🎯 毫不头晕！02.80 完美卡点 +100 分！',
    resultPopup: '🌀 旋转满分！+100分！',
    resultMood: 'perfect'
  },
  {
    id: 'fakeout',
    category: 'gimmicks',
    iconType: 'fakeout',
    name: '戏精假动作',
    shortDesc: '变色演戏实则匀速',
    solidBg: '#F57C00',
    solidDark: '#BB4D00',
    shellColor: '#FFA726',
    shellDark: '#EF6C00',
    bellColor: '#FFE082',
    startCs: 0,
    targetCs: 280,
    stopAtCs: 280,
    isReverse: false,
    fakeout: { afterSec: 0.95, style: 'fast' },
    introCaption: '🎭 看似平静走表，注意看闹钟马上要开始飙戏…',
    triggerCaption: '🎭 脸红装「全速冲刺?!」，其实依然 1.0x 匀速！',
    resultCaption: '😂 没被戏精骗到！稳稳停在 02.80 拿 +100 分！',
    resultPopup: '🎭 哈哈没上当！+100分！',
    resultMood: 'perfect'
  },
  {
    id: 'reverse',
    category: 'gimmicks',
    iconType: 'reverse',
    name: '倒计时反走',
    shortDesc: '从高往低倒数',
    solidBg: '#6B4EFF',
    solidDark: '#4D32D4',
    shellColor: '#7C64FF',
    shellDark: '#5639E6',
    bellColor: '#FFE066',
    startCs: 560,
    targetCs: 300,
    stopAtCs: 300,
    isReverse: true,
    introCaption: '⏪ 从 05.60 倒数回 03.00，反着盯紧跳动数字！',
    triggerCaption: '⏪ 即将倒数到 03.00，做好停表准备！',
    resultCaption: '🎯 倒计时照样手拿把掐，03.00 完美 +100 分！',
    resultPopup: '⏪ 倒数完美！+100分！',
    resultMood: 'perfect'
  },
  {
    id: 'fast',
    category: 'gimmicks',
    iconType: 'fast',
    name: '突然变速',
    shortDesc: '中途脸红冲刺/变蓝慢走',
    solidBg: '#E53935',
    solidDark: '#B71C1C',
    shellColor: '#FF6B6B',
    shellDark: '#D94C4C',
    bellColor: '#FFD166',
    startCs: 0,
    targetCs: 320,
    stopAtCs: 320,
    isReverse: false,
    speedProfile: [
      { after: 0, rate: 1.0 },
      { after: 1.05, rate: 1.65 }
    ],
    introCaption: '起步正常 1.0x，注意闹钟随时变色变速！',
    triggerCaption: '🔥 闹钟脸红开启 1.7x 加速冲刺，提前预判！',
    resultCaption: '🎯 预判成功！03.20 稳稳拿下 +100 分！',
    resultPopup: '⚡ 变速完美！+100分！',
    resultMood: 'perfect'
  },
  {
    id: 'coaster',
    category: 'gimmicks',
    iconType: 'coaster',
    name: '忽快忽慢',
    shortDesc: '加速减速过山车',
    solidBg: '#D84315',
    solidDark: '#9F2600',
    shellColor: '#FF9E44',
    shellDark: '#D9761F',
    bellColor: '#4ECDC4',
    startCs: 0,
    targetCs: 340,
    stopAtCs: 340,
    isReverse: false,
    speedProfile: [
      { after: 0, rate: 1.0 },
      { after: 0.75, rate: 1.65 },
      { after: 1.65, rate: 0.58 },
      { after: 2.45, rate: 1.55 }
    ],
    introCaption: '🎢 闹钟进入过山车模式：先快、再慢、再猛冲！',
    triggerCaption: '🎢 红脸加速 ↔ 蓝脸减速，跟着外壳颜色控节奏！',
    resultCaption: '🎯 过山车节奏轻松拿捏！03.40 拿满 +100 分！',
    resultPopup: '🎢 节奏大师！+100分！',
    resultMood: 'perfect'
  },
  {
    id: 'wobble',
    category: 'gimmicks',
    iconType: 'wobble',
    name: '蹦迪摇摆',
    shortDesc: '左右晃动挑衅表情',
    solidBg: '#D81B60',
    solidDark: '#AD1457',
    shellColor: '#FF5D8F',
    shellDark: '#D43769',
    bellColor: '#FFD166',
    startCs: 0,
    targetCs: 260,
    stopAtCs: 260,
    isReverse: false,
    wobbleAmpX: 20,
    wobbleAngle: 0.18,
    wobbleFreq: 4.5,
    introCaption: '💃 闹钟一边眨眼吐舌一边左右摇摆蹦迪！',
    triggerCaption: '💃 别被摇摆晃花眼，死盯中央数字！',
    resultCaption: '🎯 动感蹦迪也不怕！02.60 精准停表 +100 分！',
    resultPopup: '💃 稳如泰山！+100分！',
    resultMood: 'perfect'
  },

  // ==================== 4 项翻倍与 Buff ====================
  {
    id: 'golden',
    category: 'buffs',
    iconType: 'golden',
    name: '黄金翻倍轮',
    shortDesc: '每 3 轮触发 · 得分 ×2 + 抽 Buff',
    solidBg: '#F6B91A',
    solidDark: '#C98300',
    shellColor: GOLDEN_TIER.shellColor,
    shellDark: GOLDEN_TIER.shellDark,
    bellColor: GOLDEN_TIER.bellColor,
    startCs: 0,
    targetCs: 260,
    stopAtCs: 260,
    isReverse: false,
    isGolden: true,
    introCaption: '🌟 第 3、6、9… 轮变身土豪金闹钟，本轮得分全部 ×2！',
    triggerCaption: '🌟 0.00 直接狂揽 +200 分，过关还能抽惊喜 Buff！',
    resultCaption: '🎉 完美 02.60！狂揽 +200 分并解锁随机夸夸 Buff！',
    resultPopup: '🌟 翻倍完美 +200 分！',
    resultMood: 'perfect'
  },
  {
    id: 'shield',
    category: 'buffs',
    iconType: 'shield',
    name: '护盾加持',
    shortDesc: '容错放宽到 ±0.70 秒',
    solidBg: '#2EB8A4',
    solidDark: '#1C8575',
    shellColor: '#3CC6B2',
    shellDark: '#239E8C',
    bellColor: '#FFE066',
    startCs: 0,
    targetCs: 240,
    stopAtCs: 302, // 故意停在 +0.62 秒，演示常规淘汰但被护盾稳稳接住！
    isReverse: false,
    shieldActive: true,
    introCaption: '🛡️ 护盾生效！青绿保护环把淘汰线从 ±0.50 秒放宽到 ±0.70 秒！',
    triggerCaption: '🛡️ 故意手抖停在 03.02（误差 +0.62 秒）看看效果…',
    resultCaption: '✨ 换平时已淘汰，护盾稳稳接住 +0.62 秒照样过关！',
    resultPopup: '🛡️ 护盾接住 +0.62秒！',
    resultMood: 'happy'
  },
  {
    id: 'magnet',
    category: 'buffs',
    iconType: 'magnet',
    name: '磁力吸盘',
    shortDesc: '±0.05 秒内自动吸进 0.00',
    solidBg: '#FF8F00',
    solidDark: '#C56000',
    shellColor: '#FF9E44',
    shellDark: '#D9761F',
    bellColor: '#FFE066',
    startCs: 0,
    targetCs: 260,
    stopAtCs: 256, // 先停在 02.56（误差 -0.04 秒），短暂停顿后“吸溜”吸进 02.60！
    magnetSnapToCs: 260,
    isReverse: false,
    magnetActive: true,
    introCaption: '🧲 磁力吸盘生效！停在目标 ±0.05 秒内直接自动吸满！',
    triggerCaption: '🧲 看好了：停在 02.56（还差 0.04 秒）的瞬间…',
    snapCaption: '🧲 吸溜！02.56 自动吸进 02.60！白捡满分！',
    resultCaption: '🎯 02.56 → 自动吸进 02.60！轻松白捡 +100 分满分！',
    resultPopup: '🧲 吸溜！自动吸进 0.00！',
    resultMood: 'perfect'
  },
  {
    id: 'combo',
    category: 'buffs',
    iconType: 'combo',
    name: '连击暴击',
    shortDesc: '连续 ≤0.10 秒叠加暴击分',
    solidBg: '#EF6C00',
    solidDark: '#B53D00',
    shellColor: '#FF7043',
    shellDark: '#D84315',
    bellColor: '#FFD166',
    startCs: 0,
    targetCs: 240,
    stopAtCs: 244, // +0.04 秒（<=0.10 秒），展示 3 连击触发 +30 暴击分！
    isReverse: false,
    comboStreak: 3,
    introCaption: '🔥 连续多轮停进 ≤0.10 秒点燃热浪光环，2 连击起送暴击分！',
    triggerCaption: '🔥 当前已连击中，再停进 ≤0.10 秒触发 3 连击暴击！',
    resultCaption: '🔥 误差 +0.04 秒！基础 +50 分 + 3 连击暴击 +30 分 = +80 分！',
    resultPopup: '🔥 3连击 暴击 +30 分！',
    secondaryPopup: '+50 分！',
    resultMood: 'happy'
  }
];

export class DemoShowcaseController {
  constructor(audio, particles) {
    this.audio = audio;
    this.particles = particles;
    this.category = 'gimmicks';
    this.activeItem = DEMO_ITEMS[0];

    // 状态：'RUNNING' | 'MAGNET_SNAP' | 'DONE'
    this.phase = 'RUNNING';
    this.elapsedSec = 0;
    this.clockCsFloat = 0;
    this.currentSpeedRate = 1.0;
    this.spinAngle = 0;
    this.ringIntensity = 0;
    this.lastTickHalfSec = -1;
    this.magnetWaitSec = 0;
    this.triggeredCue = false;
    this.caption = '';
  }

  getItemsForCategory(catId = this.category) {
    return DEMO_ITEMS.filter((it) => it.category === catId);
  }

  setCategory(catId, stageCx, stageCy) {
    if (this.category === catId) return;
    this.category = catId;
    const list = this.getItemsForCategory(catId);
    if (list.length > 0) {
      this.selectDemo(list[0].id, stageCx, stageCy);
    }
  }

  selectDemo(id, stageCx = 195, stageCy = 260) {
    const found = DEMO_ITEMS.find((it) => it.id === id) || DEMO_ITEMS[0];
    this.category = found.category;
    this.activeItem = found;
    this.replay(stageCx, stageCy);
  }

  replay(stageCx = 195, stageCy = 260) {
    const item = this.activeItem;
    this._stageCx = stageCx;
    this._stageCy = stageCy;
    this.phase = 'RUNNING';
    this.elapsedSec = 0;
    this.clockCsFloat = item.startCs || 0;
    this.currentSpeedRate = 1.0;
    this.spinAngle = 0;
    this.ringIntensity = 0;
    this.lastTickHalfSec = 0;
    this.magnetWaitSec = 0;
    this.triggeredCue = false;
    this.caption = item.introCaption;
    this.particles.clear();
    if (this.audio) this.audio.playStart();
  }

  getSpeedRate(item, elapsedSec, currentCs) {
    if (item.ambush) {
      const triggered = item.isReverse
        ? currentCs <= item.targetCs + item.ambush.triggerRemainCs
        : currentCs >= item.targetCs - item.ambush.triggerRemainCs;
      return triggered ? item.ambush.rate : 1.0;
    }
    if (item.fakeout) return 1.0;
    if (item.speedProfile) {
      let rate = 1.0;
      for (let i = 0; i < item.speedProfile.length; i++) {
        if (elapsedSec >= item.speedProfile[i].after) {
          rate = item.speedProfile[i].rate;
        }
      }
      return rate;
    }
    return 1.0;
  }

  isAmbushActive() {
    const item = this.activeItem;
    if (this.phase !== 'RUNNING' || !item.ambush) return false;
    return item.isReverse
      ? this.clockCsFloat <= item.targetCs + item.ambush.triggerRemainCs
      : this.clockCsFloat >= item.targetCs - item.ambush.triggerRemainCs;
  }

  getFakeoutStyle() {
    const item = this.activeItem;
    if (this.phase !== 'RUNNING' || !item.fakeout) return null;
    return this.elapsedSec >= item.fakeout.afterSec ? item.fakeout.style : null;
  }

  update(dt, stageCx = 195, stageCy = 260) {
    this._stageCx = stageCx;
    this._stageCy = stageCy;
    this.particles.update(dt);
    if (this.ringIntensity > 0) {
      this.ringIntensity = Math.max(0, this.ringIntensity - dt * 0.45);
    }

    const item = this.activeItem;

    if (this.phase === 'MAGNET_SNAP') {
      this.magnetWaitSec += dt;
      if (this.magnetWaitSec >= 0.42) {
        this.clockCsFloat = item.magnetSnapToCs;
        this.phase = 'DONE';
        this.ringIntensity = 0.95;
        this.caption = item.resultCaption;
        if (this.audio) this.audio.playWin(3);
        this.particles.burstSparkles(stageCx, stageCy, COLORS.starGold, 28);
        this.particles.burstConfetti(stageCx, stageCy - 18, 42);
        this.particles.addPopup(stageCx, stageCy - 72, item.resultPopup, COLORS.sunDark, 19);
      }
      return;
    }

    if (this.phase !== 'RUNNING') return;

    this.elapsedSec += dt;
    const rate = this.getSpeedRate(item, this.elapsedSec, this.clockCsFloat);
    this.currentSpeedRate = rate;

    if (item.spinSpeed) {
      this.spinAngle += item.spinSpeed * dt;
    }

    // 中途特征触发提示切换
    if (!this.triggeredCue) {
      const shouldCue =
        (item.ambush && this.isAmbushActive()) ||
        (item.fakeout && this.elapsedSec >= item.fakeout.afterSec) ||
        (item.speedProfile && this.elapsedSec >= item.speedProfile[1].after) ||
        (!item.ambush && !item.fakeout && !item.speedProfile && this.elapsedSec >= 1.1);
      if (shouldCue) {
        this.triggeredCue = true;
        this.caption = item.triggerCaption;
      }
    }

    const deltaCs = dt * 100 * rate;
    if (item.isReverse) {
      this.clockCsFloat = Math.max(item.stopAtCs, this.clockCsFloat - deltaCs);
    } else {
      this.clockCsFloat = Math.min(item.stopAtCs, this.clockCsFloat + deltaCs);
    }

    // 轻柔节拍滴答声
    const movedCs = item.isReverse
      ? Math.max(0, item.startCs - this.clockCsFloat)
      : this.clockCsFloat;
    const halfSec = Math.floor(movedCs / 50);
    if (halfSec > this.lastTickHalfSec) {
      this.lastTickHalfSec = halfSec;
      if (this.audio) this.audio.playTick(halfSec % 2 === 0);
    }

    // 到达预设完美/触发停表时刻
    const reached = item.isReverse
      ? this.clockCsFloat <= item.stopAtCs
      : this.clockCsFloat >= item.stopAtCs;

    if (reached) {
      this.clockCsFloat = item.stopAtCs;
      if (this.audio) this.audio.playStop();

      // 磁力吸盘：先定格 0.42 秒展示 02.56，再“吸溜”吸进 02.60！
      if (item.magnetSnapToCs !== undefined) {
        this.phase = 'MAGNET_SNAP';
        this.magnetWaitSec = 0;
        this.caption = item.snapCaption;
        this.particles.addPopup(stageCx, stageCy - 66, `停在 ${formatCs(item.stopAtCs)}…`, '#D96B00', 17);
        return;
      }

      // 完成定格在高光结算画面！
      this.phase = 'DONE';
      this.ringIntensity = item.resultMood === 'perfect' ? 0.9 : 0.55;
      this.caption = item.resultCaption;

      if (this.audio) {
        this.audio.playWin(item.resultMood === 'perfect' ? 3 : 2);
      }

      if (item.shieldActive) {
        this.particles.burstSparkles(stageCx, stageCy, COLORS.mint, 24);
      } else {
        this.particles.burstConfetti(stageCx, stageCy - 18, item.isGolden ? 50 : 34);
      }

      this.particles.addPopup(
        stageCx,
        stageCy - 72,
        item.resultPopup,
        item.shieldActive ? COLORS.mintDark : (item.comboStreak ? '#E65100' : COLORS.sunDark),
        19
      );
      if (item.secondaryPopup) {
        this.particles.addPopup(stageCx, stageCy - 46, item.secondaryPopup, COLORS.mintDark, 16);
      }
    }
  }

  getClockRenderOptions(cx, cy, radius, animTime) {
    const item = this.activeItem;
    let wobbleX = 0;
    let wobbleY = 0;
    let wobbleAngle = 0;
    if (this.phase === 'RUNNING' && item.wobbleAmpX) {
      const t = this.elapsedSec * item.wobbleFreq;
      wobbleX = Math.sin(t) * item.wobbleAmpX;
      wobbleY = Math.abs(Math.cos(t * 1.5)) * -6;
      wobbleAngle = Math.sin(t * 0.9) * item.wobbleAngle;
    }

    let mood = 'idle';
    if (this.phase === 'RUNNING') {
      if (this.currentSpeedRate < 0.92) mood = 'slow';
      else if (this.currentSpeedRate > 1.08) mood = 'fast';
      else if (item.wobbleAmpX) mood = 'wobble';
      else mood = 'running';
    } else if (this.phase === 'MAGNET_SNAP') {
      mood = 'running';
    } else {
      mood = item.resultMood || 'perfect';
    }

    const baseRotation = this.phase === 'RUNNING'
      ? (item.isUpsideDown ? Math.PI : (item.spinSpeed ? this.spinAngle : 0))
      : 0;

    return {
      cx,
      cy,
      radius,
      displayCs: Math.round(this.clockCsFloat),
      targetCs: item.targetCs,
      shellColor: item.shellColor,
      shellDark: item.shellDark,
      bellColor: item.bellColor,
      mood,
      ringIntensity: this.ringIntensity,
      isReverse: Boolean(item.isReverse),
      wobbleX,
      wobbleY,
      wobbleAngle,
      baseRotation,
      speedRate: this.phase === 'RUNNING' ? this.currentSpeedRate : 1.0,
      slowActive: false,
      isGolden: Boolean(item.isGolden),
      shieldActive: Boolean(item.shieldActive),
      magnetActive: Boolean(item.magnetActive),
      fakeoutStyle: this.getFakeoutStyle(),
      ambushActive: this.isAmbushActive(),
      isUpsideDown: Boolean(item.isUpsideDown && this.phase === 'RUNNING'),
      isSpinning: Boolean(item.spinSpeed && this.phase === 'RUNNING'),
      comboStreak: item.comboStreak || 0,
      animTime
    };
  }
}
