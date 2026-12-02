/**
 * 无尽阶梯训练轮次生成器（100% 零遮挡公平训练）
 * 随着轮数增加逐步叠加：倒计时反走、突然加速/减速、忽快忽慢节奏、动态摇摆抗干扰。
 */

const { TIERS } = require('./config.js');

function randInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function pickOne(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getTierForRound(roundNum) {
  let active = TIERS[0];
  for (let i = 0; i < TIERS.length; i++) {
    if (roundNum >= TIERS[i].minRound) {
      active = TIERS[i];
    }
  }
  return active;
}

function formatCs(cs) {
  const safe = Math.max(0, Math.round(cs));
  const sec = Math.floor(safe / 100);
  const frac = safe % 100;
  const secStr = sec < 10 ? `0${sec}` : `${sec}`;
  const fracStr = frac < 10 ? `0${frac}` : `${frac}`;
  return `${secStr}.${fracStr}`;
}

function formatDiffCs(diffCs) {
  const rounded = Math.round(diffCs);
  if (rounded === 0) return '0.00秒';
  const sign = rounded > 0 ? '+' : '-';
  const abs = Math.abs(rounded);
  const sec = Math.floor(abs / 100);
  const frac = abs % 100;
  const fracStr = frac < 10 ? `0${frac}` : `${frac}`;
  return `${sign}${sec}.${fracStr}秒`;
}

function generateRound(roundNum) {
  const tier = getTierForRound(roundNum);
  const difficulty = Math.min(1, Math.max(0, (roundNum - 1) / 24));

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

  let isReverse = false;
  let speedType = 'none';
  let wobble = false;

  if (roundNum <= 2) {
    // 热身轮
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
    const combo = pickOne(['reverse+coaster', 'reverse+wobble', 'coaster+wobble', 'all3']);
    if (combo === 'reverse+coaster') { isReverse = true; speedType = 'coaster'; }
    else if (combo === 'reverse+wobble') { isReverse = true; wobble = true; }
    else if (combo === 'coaster+wobble') { speedType = 'coaster'; wobble = true; }
    else { isReverse = true; speedType = 'coaster'; wobble = true; }
  } else {
    isReverse = true;
    speedType = 'coaster';
    wobble = true;
  }

  let startCs = 0;
  if (isReverse) {
    const extraHalfSecs = randInt(6, 10);
    startCs = Math.ceil((targetCs + extraHalfSecs * 50) / 50) * 50;
  }

  const gimmicks = [];
  const cfg = {
    roundNum,
    tier,
    startCs,
    startText: formatCs(startCs),
    targetCs,
    targetText: formatCs(targetCs),
    isReverse,
    gimmicks,
    tip: '瞄准目标时刻，0.00 秒直接得 +100 分！',
    speedProfile: null,
    wobbleAmpX: 0,
    wobbleAngle: 0,
    wobbleFreq: 0
  };

  if (isReverse) {
    gimmicks.push({
      type: 'reverse',
      icon: '⏪',
      label: '倒计时反走',
      shortLabel: '倒计时',
      solidBg: '#6B4EFF',
      solidDark: '#4D32D4'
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
        ? { type: 'fast', icon: '⚡', label: '突然加速', shortLabel: '突然加速', solidBg: '#E53935', solidDark: '#B71C1C' }
        : { type: 'slow', icon: '🌙', label: '突然减速', shortLabel: '突然减速', solidBg: '#1E88E5', solidDark: '#1565C0' }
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
      icon: '📈',
      label: '忽快忽慢',
      shortLabel: '忽快忽慢',
      solidBg: '#E53935',
      solidDark: '#B71C1C'
    });
  }

  if (wobble) {
    cfg.wobbleAmpX = Math.round(14 + difficulty * 18);
    cfg.wobbleAngle = Number((0.12 + difficulty * 0.16).toFixed(2));
    cfg.wobbleFreq = Number((3.5 + difficulty * 2.2).toFixed(2));
    gimmicks.push({
      type: 'wobble',
      icon: '🎵',
      label: '动态摇摆',
      shortLabel: '动态摇摆',
      solidBg: '#D81B60',
      solidDark: '#AD1457'
    });
  }

  if (gimmicks.length === 0) {
    cfg.tip = roundNum === 1 ? '热身第 1 轮：停在 ±0.50 秒内即可得分晋级！' : '稳住节奏，0.00 完美直接得 +100 分！';
  } else if (isReverse && gimmicks.length === 1) {
    cfg.tip = `从 ${cfg.startText} 倒数回 ${cfg.targetText}，反着看数字！`;
  } else if (gimmicks.length === 1) {
    cfg.tip = gimmicks[0].type === 'wobble'
      ? '表盘开始动态摇摆干扰，盯紧清晰数字！'
      : '注意表盘变色提示！变红加速、变蓝减速！';
  } else {
    cfg.tip = '多项干扰训练叠加，数字全程清晰可见！';
  }

  return cfg;
}

function getRoundSpeedRate(roundCfg, elapsedSec) {
  if (!roundCfg || !roundCfg.speedProfile || roundCfg.speedProfile.length === 0) {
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

module.exports = {
  generateRound,
  getRoundSpeedRate,
  formatCs,
  formatDiffCs
};
