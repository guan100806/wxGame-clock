/**
 * 《停准这一秒》无尽模式动态怪招生成器（v1.0.5 创意怪招 + 黄金翻倍快节奏版）
 * 核心原则：数字全程清晰可见，绝不遮挡；所有乐趣来自节奏反转、视觉巧思与爽感正反馈！
 * - 第 1 轮：经典热身，轻松建立卡点信心
 * - 第 2 轮：立刻亮相单怪招（临门突袭 / 戏精假动作 / 倒计时 / 突然变速 / 蹦迪摇摆）
 * - 第 3、6、9、12… 轮：🌟 黄金翻倍轮（土豪金闹钟，本轮得分 ×2，过关必抽俏皮惊喜 Buff！）
 * - 第 4 轮起：解锁 🤸 闹钟倒立、🌀 慢旋摩天轮、忽快忽慢及趣味双/三怪招组合（空间类彼此互斥，防转晕）
 */

import { GOLDEN_TIER, JUDGE_CONFIG, TIERS } from './config.js';

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function pickOne(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getTierForRound(roundNum) {
  let active = TIERS[0];
  for (let i = 0; i < TIERS.length; i++) {
    if (roundNum >= TIERS[i].minRound) {
      active = TIERS[i];
    }
  }
  return active;
}

/**
 * 为第 roundNum 轮动态生成目标时刻、黄金翻倍属性与零遮挡创意怪招组合
 */
export function generateRound(roundNum) {
  const interval = JUDGE_CONFIG.goldenRoundInterval || 3;
  const isGolden = roundNum >= interval && roundNum % interval === 0;
  const baseTier = getTierForRound(roundNum);
  const tier = isGolden ? GOLDEN_TIER : baseTier;
  const difficulty = Math.min(1, Math.max(0, (roundNum - 1) / 20));

  // 1. 生成目标时间（百分秒 cs）
  let minCs = 220;
  let maxCs = 420;
  let step = 25;

  if (roundNum === 1) {
    minCs = 200; maxCs = 350; step = 50;
  } else if (roundNum === 2) {
    minCs = 260; maxCs = 440; step = 10;
  } else if (roundNum <= 5) {
    minCs = 280; maxCs = 520; step = 5;
  } else if (roundNum <= 10) {
    minCs = 300; maxCs = 620; step = 1;
  } else {
    minCs = 300; maxCs = 720; step = 1;
  }

  const stepsCount = Math.max(1, Math.floor((maxCs - minCs) / step));
  const targetCs = minCs + randInt(0, stepsCount) * step;

  // 2. 选择三大正交维度的创意怪招（同维度互斥，避免视觉过载或自相矛盾）
  //    方向：normal | reverse
  //    速度/演技：none | simple | ambush | fakeout | coaster
  //    空间姿态：none | wobble | upside_down | spin
  let isReverse = false;
  let speedType = 'none';
  let motionType = 'none';

  if (roundNum === 1) {
    // 第 1 轮经典热身
  } else if (roundNum === 2) {
    // 第 2 轮即刻惊喜：单怪招热身，高概率展示新创意（临门突袭 / 戏精假动作）
    const roll = pickOne(['ambush', 'fakeout', 'reverse', 'simple', 'wobble']);
    if (roll === 'reverse') isReverse = true;
    else if (roll === 'wobble') motionType = 'wobble';
    else speedType = roll;
  } else if (roundNum === 3) {
    // 第 3 轮首次黄金翻倍轮：配 1 个直观好玩的怪招，保证爽感与过关体验
    const roll = pickOne(['ambush', 'fakeout', 'wobble', 'simple']);
    if (roll === 'wobble') motionType = 'wobble';
    else speedType = roll;
  } else if (roundNum <= 5) {
    // 第 4~5 轮：解锁「闹钟倒立」与「慢旋摩天轮」！
    const roll = pickOne(['upside_down', 'spin', 'ambush', 'fakeout', 'reverse+wobble', 'reverse+ambush']);
    if (roll === 'upside_down' || roll === 'spin') {
      motionType = roll;
    } else if (roll === 'ambush' || roll === 'fakeout') {
      speedType = roll;
    } else if (roll === 'reverse+wobble') {
      isReverse = true;
      motionType = 'wobble';
    } else {
      isReverse = true;
      speedType = 'ambush';
    }
  } else if (roundNum <= 10) {
    // 第 6~10 轮：解锁忽快忽慢，开启趣味双组合（黄金轮 6、9 也带双倍乐趣）
    const roll = pickOne([
      'coaster',
      'upside_down+simple',
      'spin+fakeout',
      'reverse+upside_down',
      'reverse+spin',
      'ambush+wobble',
      'coaster+wobble',
      'reverse+coaster'
    ]);
    if (roll === 'coaster') {
      speedType = 'coaster';
    } else if (roll === 'upside_down+simple') {
      motionType = 'upside_down';
      speedType = 'simple';
    } else if (roll === 'spin+fakeout') {
      motionType = 'spin';
      speedType = 'fakeout';
    } else if (roll === 'reverse+upside_down') {
      isReverse = true;
      motionType = 'upside_down';
    } else if (roll === 'reverse+spin') {
      isReverse = true;
      motionType = 'spin';
    } else if (roll === 'ambush+wobble') {
      speedType = 'ambush';
      motionType = 'wobble';
    } else if (roll === 'coaster+wobble') {
      speedType = 'coaster';
      motionType = 'wobble';
    } else {
      isReverse = true;
      speedType = 'coaster';
    }
  } else if (roundNum <= 15) {
    // 第 11~15 轮：高能双/三怪招混搭
    isReverse = Math.random() < 0.65;
    speedType = pickOne(['ambush', 'coaster', 'fakeout', 'simple']);
    motionType = pickOne(['upside_down', 'spin', 'wobble']);
  } else {
    // 第 16 轮起：全明星三机关大乱斗！
    isReverse = true;
    speedType = pickOne(['coaster', 'ambush', 'fakeout']);
    motionType = pickOne(['spin', 'upside_down', 'wobble']);
  }

  // 倒计时起点（比目标多出 3.00 ~ 5.00 秒，取整半秒便于心算）
  let startCs = 0;
  if (isReverse) {
    const extraHalfSecs = randInt(6, 10);
    startCs = Math.ceil((targetCs + extraHalfSecs * 50) / 50) * 50;
  }

  // 3. 组装怪招详情与物理参数
  const gimmicks = [];
  const cfg = {
    roundNum,
    tier,
    baseTier,
    isGolden,
    scoreMultiplier: isGolden ? 2 : 1,
    startCs,
    targetCs,
    isReverse,
    gimmicks,
    tip: '瞄准目标时刻，0.00 秒直接拿 +100 分！',
    speedProfile: null,
    ambush: null,          // { triggerRemainCs, dir: 'fast'|'slow', rate }
    fakeout: null,         // { afterSec, style: 'fast'|'slow' }
    isUpsideDown: false,
    spinSpeed: 0,          // rad/s（顺时针或逆时针 360° 慢旋）
    wobbleAmpX: 0,
    wobbleAngle: 0,
    wobbleFreq: 0
  };

  if (isReverse) {
    gimmicks.push({
      type: 'reverse',
      label: '倒计时反走',
      shortLabel: '倒计时',
      solidBg: '#6B4EFF',
      solidDark: '#4D32D4',
      color: '#FFFFFF'
    });
  }

  if (speedType === 'simple') {
    const goFast = Math.random() < 0.55;
    const rate = goFast
      ? Number((1.35 + difficulty * 0.35).toFixed(2))
      : Number((0.66 - difficulty * 0.14).toFixed(2));
    cfg.speedProfile = [
      { after: 0, rate: 1.0 },
      { after: 1.0 + Math.random() * 0.5, rate }
    ];
    gimmicks.push(
      goFast
        ? { type: 'fast', label: '突然加速', shortLabel: '突然加速', solidBg: '#E53935', solidDark: '#B71C1C', color: '#FFFFFF' }
        : { type: 'slow', label: '突然减速', shortLabel: '突然减速', solidBg: '#1E88E5', solidDark: '#1565C0', color: '#FFFFFF' }
    );
  } else if (speedType === 'ambush') {
    const dir = Math.random() < 0.55 ? 'fast' : 'slow';
    const rate = dir === 'fast'
      ? Number((1.52 + difficulty * 0.32).toFixed(2))
      : Number((0.55 - difficulty * 0.08).toFixed(2));
    cfg.ambush = {
      triggerRemainCs: randInt(105, 135), // 离目标还剩 ~1.2 秒时临门突袭！
      dir,
      rate
    };
    gimmicks.push({
      type: 'ambush',
      label: '临门突袭',
      shortLabel: '临门突袭',
      solidBg: '#FF5722',
      solidDark: '#C41C00',
      color: '#FFFFFF'
    });
  } else if (speedType === 'fakeout') {
    cfg.fakeout = {
      afterSec: Number((0.85 + Math.random() * 0.45).toFixed(2)),
      style: Math.random() < 0.55 ? 'fast' : 'slow'
    };
    gimmicks.push({
      type: 'fakeout',
      label: '戏精假动作',
      shortLabel: '戏精演戏',
      solidBg: '#F57C00',
      solidDark: '#BB4D00',
      color: '#FFFFFF'
    });
  } else if (speedType === 'coaster') {
    const fastHigh = Number((1.45 + difficulty * 0.42).toFixed(2));
    const slowLow = Number((0.62 - difficulty * 0.14).toFixed(2));
    const flip = Math.random() < 0.5;
    cfg.speedProfile = flip
      ? [
          { after: 0, rate: 1.0 },
          { after: 0.9, rate: fastHigh },
          { after: 2.0, rate: slowLow },
          { after: 3.1, rate: Number((fastHigh * 0.96).toFixed(2)) }
        ]
      : [
          { after: 0, rate: 0.9 },
          { after: 1.0, rate: slowLow },
          { after: 2.1, rate: fastHigh },
          { after: 3.2, rate: 0.8 }
        ];
    gimmicks.push({
      type: 'coaster',
      label: '忽快忽慢',
      shortLabel: '忽快忽慢',
      solidBg: '#E53935',
      solidDark: '#B71C1C',
      color: '#FFFFFF'
    });
  }

  if (motionType === 'wobble') {
    cfg.wobbleAmpX = Math.round(14 + difficulty * 18);
    cfg.wobbleAngle = Number((0.12 + difficulty * 0.16).toFixed(2));
    cfg.wobbleFreq = Number((3.5 + difficulty * 2.2).toFixed(2));
    gimmicks.push({
      type: 'wobble',
      label: '蹦迪摇摆',
      shortLabel: '蹦迪摇摆',
      solidBg: '#D81B60',
      solidDark: '#AD1457',
      color: '#FFFFFF'
    });
  } else if (motionType === 'upside_down') {
    cfg.isUpsideDown = true;
    gimmicks.push({
      type: 'upside_down',
      label: '闹钟倒立',
      shortLabel: '倒立走表',
      solidBg: '#00897B',
      solidDark: '#005B4F',
      color: '#FFFFFF'
    });
  } else if (motionType === 'spin') {
    const dir = Math.random() < 0.5 ? 1 : -1;
    cfg.spinSpeed = Number((dir * (0.58 + difficulty * 0.38)).toFixed(2));
    gimmicks.push({
      type: 'spin',
      label: '慢旋摩天轮',
      shortLabel: '360°慢旋',
      solidBg: '#7E57C2',
      solidDark: '#4D2C91',
      color: '#FFFFFF'
    });
  }

  // 4. 俏皮清晰的双行内短提示（黄金翻倍已由顶部目标卡与开始按钮高亮展示，此处避免超行溢出）
  if (gimmicks.length === 0) {
    cfg.tip = '热身第 1 轮：停在 ±0.50 秒内即可得分晋级！';
  } else if (gimmicks.length === 1) {
    const g = gimmicks[0].type;
    if (g === 'reverse') cfg.tip = `从 ${formatCs(startCs)} 倒数回 ${formatCs(targetCs)}，反着盯！`;
    else if (g === 'ambush') cfg.tip = '前期稳 1.0x，最后 1 秒突然变速突袭！';
    else if (g === 'fakeout') cfg.tip = '故意变色演戏，其实一直匀速 1.0x！';
    else if (g === 'upside_down') cfg.tip = '180° 倒立走表！歪头还是心算随你挑！';
    else if (g === 'spin') cfg.tip = '360° 慢旋摩天轮，盯紧数字别转晕哦！';
    else if (g === 'wobble') cfg.tip = '闹钟蹦迪摇摆中，盯紧数字别晃花眼！';
    else cfg.tip = '注意变色！脸红冲刺、变蓝减速！';
  } else {
    cfg.tip = isReverse
      ? `从 ${formatCs(startCs)} 倒数 + ${gimmicks.filter((x) => x.type !== 'reverse').map((x) => x.label).join(' + ')}！`
      : '多重创意怪招叠加，稳住心态冲高分！';
  }

  return cfg;
}

/**
 * 获取当前计时进度下的实时倍速（不含蜗牛慢放道具）
 * @param {object} roundCfg
 * @param {number} elapsedSec
 * @param {number} currentCs 当前表盘百分秒（用于临门突袭距离判定）
 */
export function getRoundSpeedRate(roundCfg, elapsedSec, currentCs = 0) {
  // 临门突袭：前期严格 1.0x，接近目标（或越过目标后）立即爆发突袭倍速！
  if (roundCfg.ambush) {
    const passedOrNear = roundCfg.isReverse
      ? currentCs <= roundCfg.targetCs + roundCfg.ambush.triggerRemainCs
      : currentCs >= roundCfg.targetCs - roundCfg.ambush.triggerRemainCs;
    if (passedOrNear) {
      return roundCfg.ambush.rate;
    }
    return 1.0;
  }

  // 戏精假动作：全程真实 1.0x 匀速，只演表情和颜色！
  if (roundCfg.fakeout) {
    return 1.0;
  }

  if (!roundCfg.speedProfile || roundCfg.speedProfile.length === 0) {
    return 1.0;
  }
  let rate = 1.0;
  for (let i = 0; i < roundCfg.speedProfile.length; i++) {
    if (elapsedSec >= roundCfg.speedProfile[i].after) {
      rate = roundCfg.speedProfile[i].rate;
    }
  }
  return rate;
}

/**
 * 格式化百分秒为两位小数字符串，例如 508 -> "05.08"
 */
export function formatCs(cs) {
  const safe = Math.max(0, Math.round(cs));
  const sec = Math.floor(safe / 100);
  const frac = safe % 100;
  const secStr = sec < 10 ? `0${sec}` : `${sec}`;
  const fracStr = frac < 10 ? `0${frac}` : `${frac}`;
  return `${secStr}.${fracStr}`;
}

/**
 * 格式化误差文本，例如 -3 -> "-0.03秒", +12 -> "+0.12秒", 0 -> "0.00秒"
 */
export function formatDiffCs(diffCs) {
  const rounded = Math.round(diffCs);
  if (rounded === 0) return '0.00秒';
  const sign = rounded > 0 ? '+' : '-';
  const abs = Math.abs(rounded);
  const sec = Math.floor(abs / 100);
  const frac = abs % 100;
  const fracStr = frac < 10 ? `0${frac}` : `${frac}`;
  return `${sign}${sec}.${fracStr}秒`;
}
