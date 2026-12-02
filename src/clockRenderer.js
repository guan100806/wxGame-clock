/**
 * 萌趣卡通双铃大闹钟矢量渲染器（无尽整蛊版）
 * 支持：双铃铛震动摇摆、指针扫描、萌趣情绪表情（常规/加速/减速/蹦迪/胜利/晕头）、
 * 云雾全遮盲按、创可贴只遮小数位（05.??）、数字闪烁、蹦迪摇摆位移与蜗牛慢放光环。
 */

import { COLORS } from './config.js';
import { formatCs } from './rounds.js';

export function drawCartoonAlarmClock(ctx, opts) {
  const {
    cx,
    cy,
    radius,
    displayCs = 0,
    targetCs = null,
    shellColor = COLORS.coral,
    shellDark = COLORS.coralDark,
    bellColor = COLORS.sun,
    mood = 'idle',          // 'idle' | 'running' | 'fast' | 'slow' | 'wobble' | 'happy' | 'perfect' | 'dizzy'
    ringIntensity = 0,      // 0..1 铃铛叮当摇晃强度
    isReverse = false,      // 是否为倒计时反走模式
    wobbleX = 0,            // 蹦迪摇摆横向偏移
    wobbleY = 0,            // 蹦迪摇摆纵向微跳
    wobbleAngle = 0,        // 蹦迪摇摆旋转弧度
    speedRate = 1.0,        // 当前实际速率（用于角标提示）
    slowActive = false,     // 是否开启了蜗牛慢放
    animTime = 0            // 持续动画时间（秒）
  } = opts;

  ctx.save();
  ctx.translate(cx + wobbleX, cy + wobbleY);

  // 整体响铃抖动 + 蹦迪摇摆旋转 + 待机呼吸缩放
  const shakeAngle = ringIntensity > 0 ? Math.sin(animTime * 48) * 0.08 * ringIntensity : 0;
  const breath = mood === 'idle' ? 1 + Math.sin(animTime * 2.6) * 0.014 : 1;
  ctx.rotate(shakeAngle + wobbleAngle);
  ctx.scale(breath, breath);

  // 1. 底部投影
  ctx.save();
  ctx.fillStyle = 'rgba(130, 88, 52, 0.14)';
  ctx.beginPath();
  ctx.ellipse(0, radius * 1.12, radius * 0.85, radius * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. 闹钟小脚丫
  _drawLeg(ctx, -radius * 0.56, radius * 0.82, -0.45, radius * 0.16, bellColor);
  _drawLeg(ctx, radius * 0.56, radius * 0.82, 0.45, radius * 0.16, bellColor);

  // 3. 顶部双铃铛 + 顶部按钮
  const bellWobble = ringIntensity > 0 ? Math.sin(animTime * 60) * 0.16 * ringIntensity : 0;
  _drawBell(ctx, -radius * 0.68, -radius * 0.78, -0.62 + bellWobble, radius * 0.34, bellColor);
  _drawBell(ctx, radius * 0.68, -radius * 0.78, 0.62 - bellWobble, radius * 0.34, bellColor);

  ctx.save();
  ctx.fillStyle = '#E09F1F';
  ctx.fillRect(-radius * 0.055, -radius * 1.24, radius * 0.11, radius * 0.28);
  ctx.fillStyle = bellColor;
  ctx.strokeStyle = '#7A4E1D';
  ctx.lineWidth = 3;
  _roundRectPath(ctx, -radius * 0.22, -radius * 1.32, radius * 0.44, radius * 0.15, 8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 响铃音波弧线
  if (ringIntensity > 0.05) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 168, 38, ${Math.min(0.9, ringIntensity)})`;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    [-1, 1].forEach((dir) => {
      for (let k = 0; k < 2; k++) {
        const rWave = radius * (1.2 + k * 0.14);
        const start = dir < 0 ? Math.PI * 1.1 : -Math.PI * 0.35;
        const end = dir < 0 ? Math.PI * 1.35 : -Math.PI * 0.1;
        ctx.beginPath();
        ctx.arc(0, -radius * 0.1, rWave, start, end);
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  // 4. 蜗牛慢放蓝色光环
  if (slowActive) {
    ctx.save();
    const pulse = 1 + Math.sin(animTime * 4) * 0.035;
    ctx.strokeStyle = 'rgba(90, 169, 255, 0.55)';
    ctx.lineWidth = 7;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.07 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 5. 闹钟外壳（按变速情绪动态变色提示）
  let bodyFill = shellColor;
  let bodyShadow = shellDark;
  if (mood === 'fast') {
    bodyFill = '#FF5252';
    bodyShadow = '#C93030';
  } else if (mood === 'slow') {
    bodyFill = '#5AA9FF';
    bodyShadow = '#347FD4';
  }

  ctx.beginPath();
  ctx.arc(0, 6, radius, 0, Math.PI * 2);
  ctx.fillStyle = bodyShadow;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = bodyFill;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#6B4226';
  ctx.stroke();

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.91, -Math.PI * 0.78, -Math.PI * 0.35);
  ctx.stroke();
  ctx.restore();

  // 6. 暖奶油表盘内圈
  const faceR = radius * 0.83;
  ctx.beginPath();
  ctx.arc(0, 0, faceR, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF7';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#EAD8C3';
  ctx.stroke();

  // 7. 表盘刻度
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 5 === 0;
    const rOut = faceR * 0.91;
    const rIn = faceR * (isMajor ? 0.8 : 0.86);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
    ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
    ctx.strokeStyle = isMajor ? '#D6B99B' : '#EFE2D4';
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // 8. 目标小圆点标记 & 扫描进度弧（遮挡模式下淡出进度弧避免泄密）
  const secVal = displayCs / 100;
  const handAngle = ((secVal % 10) / 10) * Math.PI * 2 - Math.PI / 2;

  if (targetCs !== null) {
    const targetAngle = (((targetCs / 100) % 10) / 10) * Math.PI * 2 - Math.PI / 2;
    const mx = Math.cos(targetAngle) * (faceR * 0.92);
    const my = Math.sin(targetAngle) * (faceR * 0.92);
    ctx.save();
    ctx.fillStyle = COLORS.coral;
    ctx.beginPath();
    ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.restore();
  }

  if (displayCs > 0) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = isReverse ? '#6B4EFF' : bodyFill;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, faceR * 0.85, -Math.PI / 2, handAngle, false);
    ctx.stroke();
    ctx.restore();
  }

  // 9. 萌趣卡通表情
  _drawKawaiiFace(ctx, 0, -faceR * 0.42, faceR * 0.25, mood, animTime);

  // 10. 中央圆角数字显示屏（00.00，零遮挡全程清晰！）
  const screenW = faceR * 1.38;
  const screenH = faceR * 0.56;
  const screenX = -screenW / 2;
  const screenY = -screenH * 0.16;

  ctx.save();
  _roundRectPath(ctx, screenX, screenY, screenW, screenH, 16);
  ctx.fillStyle = '#3B2D25';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = isReverse ? '#B5A2FF' : '#EBD7C3';
  ctx.stroke();

  ctx.save();
  _roundRectPath(ctx, screenX + 4, screenY + 3, screenW - 8, screenH * 0.36, 10);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.fill();
  ctx.restore();

  // 数字 00.00
  const timeText = formatCs(displayCs);
  const digitSize = Math.round(faceR * 0.41);
  ctx.font = `800 ${digitSize}px "DIN Alternate", "Avenir Next", "Courier New", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = mood === 'perfect' ? '#FFE066' : mood === 'fast' ? '#FF9A9A' : (isReverse ? '#D8CCFF' : '#FFF7E8');
  ctx.fillText(timeText, 0, screenY + screenH * 0.54);
  ctx.restore();

  // 11. 底部速率 / 倒计时状态小胶囊
  const pillY = faceR * 0.64;
  if (slowActive) {
    _drawMiniPill(ctx, 0, pillY, isReverse ? '蜗牛倒数 0.5x' : '蜗牛慢放 0.5x', '#E6F3FF', '#2C7BE5');
  } else if (speedRate > 1.08) {
    _drawMiniPill(ctx, 0, pillY, `加速冲刺 ${speedRate.toFixed(1)}x`, '#FFE9E9', '#E04343');
  } else if (speedRate < 0.92) {
    _drawMiniPill(ctx, 0, pillY, `慢吞吞 ${speedRate.toFixed(1)}x`, '#E8F4FF', '#2D7DD2');
  } else if (isReverse) {
    _drawMiniPill(ctx, 0, pillY, '⏪ 倒计时反走中', '#EFEAFF', '#5A3CE8');
  } else if (Math.abs(wobbleAngle) > 0.01) {
    _drawMiniPill(ctx, 0, pillY, '蹦迪摇摆中!', '#FFEAF2', '#C93872');
  } else {
    ctx.font = `600 ${Math.round(faceR * 0.12)}px -apple-system, "PingFang SC", sans-serif`;
    ctx.fillStyle = '#C4A88D';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('秒 · 百分秒', 0, pillY);
  }

  ctx.restore();
}

function _drawBell(ctx, x, y, rot, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);

  ctx.fillStyle = '#9C6B3B';
  ctx.fillRect(-5, 0, 10, r * 0.85);

  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, 0, false);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#6B4226';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, Math.PI * 1.15, Math.PI * 1.48, false);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

function _drawLeg(ctx, x, y, rot, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#6B4226';
  ctx.lineWidth = 3.5;
  _roundRectPath(ctx, -r * 0.7, -r * 0.4, r * 1.4, r * 1.85, r * 0.7);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function _drawKawaiiFace(ctx, x, y, size, mood, t) {
  ctx.save();
  ctx.translate(x, y);
  const eyeOffset = size * 0.95;

  ctx.fillStyle = mood === 'fast' ? 'rgba(255, 82, 82, 0.45)' : 'rgba(255, 140, 148, 0.4)';
  ctx.beginPath();
  ctx.ellipse(-eyeOffset * 1.38, size * 0.34, size * 0.34, size * 0.2, 0, 0, Math.PI * 2);
  ctx.ellipse(eyeOffset * 1.38, size * 0.34, size * 0.34, size * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#4A3425';
  ctx.fillStyle = '#4A3425';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';

  if (mood === 'perfect' || mood === 'happy') {
    [-1, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.arc(dir * eyeOffset, size * 0.1, size * 0.28, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(0, size * 0.22, size * 0.34, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.fillStyle = '#FF6B6B';
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'dizzy') {
    [-1, 1].forEach((dir) => {
      const ex = dir * eyeOffset;
      const r = size * 0.22;
      ctx.beginPath();
      ctx.moveTo(ex - r, -r);
      ctx.lineTo(ex + r, r);
      ctx.moveTo(ex + r, -r);
      ctx.lineTo(ex - r, r);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(0, size * 0.56, size * 0.26, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (mood === 'wobble') {
    // 调皮眨眼吐舌头表情
    ctx.beginPath();
    ctx.arc(-eyeOffset, 0, size * 0.21, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(eyeOffset - size * 0.24, -size * 0.1);
    ctx.lineTo(eyeOffset + size * 0.16, 0);
    ctx.lineTo(eyeOffset - size * 0.24, size * 0.12);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, size * 0.26, size * 0.26, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  } else if (mood === 'fast') {
    [-1, 1].forEach((dir) => {
      const ex = dir * eyeOffset;
      ctx.beginPath();
      ctx.arc(ex, 0, size * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ex - dir * size * 0.28, -size * 0.38);
      ctx.lineTo(ex + dir * size * 0.22, -size * 0.18);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(0, size * 0.35, size * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#FF6B6B';
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'slow') {
    [-1, 1].forEach((dir) => {
      const ex = dir * eyeOffset;
      ctx.beginPath();
      ctx.moveTo(ex - size * 0.24, 0);
      ctx.lineTo(ex + size * 0.24, 0);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(0, size * 0.26, size * 0.2, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else {
    const blinkCycle = t % 4.2;
    const isBlink = blinkCycle > 4.02;
    [-1, 1].forEach((dir) => {
      const ex = dir * eyeOffset;
      if (isBlink) {
        ctx.beginPath();
        ctx.moveTo(ex - size * 0.22, 0);
        ctx.lineTo(ex + size * 0.22, 0);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(ex, 0, size * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - size * 0.07, -size * 0.07, size * 0.07, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4A3425';
      }
    });
    ctx.beginPath();
    ctx.arc(0, size * 0.22, size * 0.24, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

function _drawMiniPill(ctx, cx, cy, text, bg, fg) {
  ctx.save();
  ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
  const tw = ctx.measureText(text).width;
  const pw = tw + 20;
  const ph = 24;
  _roundRectPath(ctx, cx - pw / 2, cy - ph / 2, pw, ph, 12);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

function _roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
