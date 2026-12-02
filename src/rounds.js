/**
 * 《停准这一秒》无尽模式动态怪招生成器（100% 零遮挡公平竞技版）
 * 核心原则：数字全程清晰可见，绝不遮挡；所有挑战来自反向思维、速度变化与动态摇摆！
 * - 第 1~2 轮：经典热身，熟悉 10/50/100 计分与微调手感
 * - 第 3~5 轮：单怪招登场（倒计时反着走 / 突然加速 / 突然减速 / 蹦迪摇摆）
 * - 第 6~10 轮：忽快忽慢过山车解锁，并开始出现双怪招组合
 * - 第 11 轮起：双怪招/三怪招（倒计时 + 忽快忽慢 + 蹦迪摇摆）高能叠加，强度随轮数递增！
 */

import { TIERS } from './config.js';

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
 * 为第 roundNum 轮动态生成目标时刻与零遮挡怪招组合
 */
export function generateRound(roundNum) {
  const tier = getTierForRound(roundNum);
  const difficulty = Math.min(1, Math.max(0, (roundNum - 1) / 24));

  // 1. 生成目标时间（百分秒 cs）
  let minCs = 220;
  let maxCs = 420;
  let step = 25;

  if (roundNum === 1) {
    minCs = 200; maxCs = 350; step = 50;
  } else if (roundNum === 2) {
    minCs = 250; maxCs = 450; step = 10;
  } else if (roundNum <= 5) {
    minCs = 260; maxCs = 520; step = 5;
  } else if (roundNum <= 10) {
    minCs = 280; maxCs = 620; step = 1;
  } else {
    minCs = 280; maxCs = 720; step = 1;
  }

  const stepsCount = Math.max(1, Math.floor((maxCs - minCs) / step));
  const targetCs = minCs + randInt(0, stepsCount) * step;

  // 2. 选择零遮挡怪招组合（三大正交维度：方向 / 速度 / 摇摆）
  let isReverse = false;
  let speedType = 'none'; // 'none' | 'simple' | 'coaster'
  let wobble = false;

  if (roundNum <= 2) {
    // 经典热身
  } else if (roundNum <= 5) {
    const roll = pickOne(['reverse', 'speed_simple', 'wobble']);
    if (roll === 'reverse') isReverse = true;
    else if (roll === 'speed_simple') speedType = 'simple';
    else wobble = true;
  } else if (roundNum <= 10) {
    const roll = pickOne(['coaster', 'reverse', 'reverse+wobble', 'reverse+simple', 'coaster+wobble']);
    if (roll === 'coaster') speedType = 'coaster';
    else if (roll === 'reverse') isReverse = true;
    else if (roll === 'reverse+wobble') { isReverse = true; wobble = true; }
    else if (roll === 'reverse+simple') { isReverse = true; speedType = 'simple'; }
    else { speedType = 'coaster'; wobble = true; }
  } else if (roundNum <= 16) {
    // 第 11~16 轮：稳定双机关或偶发三机关
    const combo = pickOne(['reverse+coaster', 'reverse+wobble', 'coaster+wobble', 'all3']);
    if (combo === 'reverse+coaster') { isReverse = true; speedType = 'coaster'; }
    else if (combo === 'reverse+wobble') { isReverse = true; wobble = true; }
    else if (combo === 'coaster+wobble') { speedType = 'coaster'; wobble = true; }
    else { isReverse = true; speedType = 'coaster'; wobble = true; }
  } else {
    // 第 17 轮起：高能三机关大乱斗！
    isReverse = true;
    speedType = 'coaster';
    wobble = true;
  }

  // 倒计时起点（比目标多出 3.00 ~ 5.00 秒，取整半秒便于玩家心算）
  let startCs = 0;
  if (isReverse) {
    const extraHalfSecs = randInt(6, 10); // 3.0s ~ 5.0s
    startCs = Math.ceil((targetCs + extraHalfSecs * 50) / 50) * 50;
  }

  // 3. 组装怪招详情与高对比实心配色
  const gimmicks = [];
  const cfg = {
    roundNum,
    tier,
    startCs,
    targetCs,
    isReverse,
    gimmicks,
    tip: '瞄准目标时刻，0.00 秒直接拿 +100 分！',
    speedProfile: null,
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

  if (wobble) {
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
  }

  if (gimmicks.length === 0) {
    cfg.tip = roundNum === 1 ? '热身第 1 轮：停在 ±0.50 秒内即可得分晋级！' : '稳住手感，0.00 完美直接斩获 +100 分！';
  } else if (isReverse && gimmicks.length === 1) {
    cfg.tip = `注意！本轮从 ${formatCs(startCs)} 倒数回 ${formatCs(targetCs)}，反着看数字！`;
  } else if (gimmicks.length === 1) {
    const g = gimmicks[0].type;
    if (g === 'wobble') cfg.tip = '闹钟开始蹦迪摇摆啦，盯紧数字别晃花眼！';
    else cfg.tip = '注意闹钟变色！脸红冲刺、变蓝减速！';
  } else {
    cfg.tip = isReverse
      ? `从 ${formatCs(startCs)} 倒数 + ${gimmicks.filter((x) => x.type !== 'reverse').map((x) => x.label).join(' + ')}！`
      : `多重怪招同时触发，眼疾手快冲刺 100 分！`;
  }

  return cfg;
}

/**
 * 获取当前计时进度下的实时倍速（不含蜗牛道具）
 */
export function getRoundSpeedRate(roundCfg, elapsedSec) {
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
