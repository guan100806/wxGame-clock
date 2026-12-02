/**
 * 萌趣卡通双铃大闹钟 Canvas 2D 绘制器（微信小程序 <canvas type="2d"> 专用）
 */

const { formatCs } = require('./rounds.js');

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBell(ctx, x, y, rot, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#9C6B3B';
  ctx.fillRect(-4, 0, 8, r * 0.85);
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, 0, false);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#6B4226';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, Math.PI * 1.15, Math.PI * 1.48, false);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawLeg(ctx, x, y, rot, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#6B4226';
  ctx.lineWidth = 3;
  roundRectPath(ctx, -r * 0.7, -r * 0.4, r * 1.4, r * 1.85, r * 0.7);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawKawaiiFace(ctx, x, y, size, mood, t) {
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
  ctx.lineWidth = 2.6;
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
    const isBlink = (t % 4.2) > 4.02;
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

function drawMiniPill(ctx, cx, cy, text, bg, fg) {
  ctx.save();
  ctx.font = 'bold 11px sans-serif';
  const tw = ctx.measureText(text).width;
  const pw = tw + 18;
  const ph = 22;
  roundRectPath(ctx, cx - pw / 2, cy - ph / 2, pw, ph, 11);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

function drawAlarmClock(ctx, width, height, opts) {
  ctx.clearRect(0, 0, width, height);

  const radius = opts.radius || Math.min(width, height) * 0.34;
  const cx = width / 2 + (opts.wobbleX || 0);
  const cy = height * 0.54 + (opts.wobbleY || 0);
  const animTime = opts.animTime || 0;
  const ringIntensity = opts.ringIntensity || 0;
  const mood = opts.mood || 'idle';
  const shellColor = opts.shellColor || '#FF6B6B';
  const shellDark = opts.shellDark || '#D94C4C';
  const bellColor = opts.bellColor || '#FFD166';
  const displayCs = opts.displayCs || 0;
  const targetCs = opts.targetCs !== undefined ? opts.targetCs : null;
  const isReverse = Boolean(opts.isReverse);
  const slowActive = Boolean(opts.slowActive);
  const speedRate = opts.speedRate || 1.0;

  ctx.save();
  ctx.translate(cx, cy);
  const shakeAngle = ringIntensity > 0 ? Math.sin(animTime * 48) * 0.08 * ringIntensity : 0;
  const breath = mood === 'idle' ? 1 + Math.sin(animTime * 2.6) * 0.015 : 1;
  ctx.rotate(shakeAngle + (opts.wobbleAngle || 0));
  ctx.scale(breath, breath);

  // 底部阴影
  ctx.fillStyle = 'rgba(130, 88, 52, 0.14)';
  ctx.beginPath();
  ctx.ellipse(0, radius * 1.1, radius * 0.84, radius * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();

  drawLeg(ctx, -radius * 0.56, radius * 0.8, -0.45, radius * 0.16, bellColor);
  drawLeg(ctx, radius * 0.56, radius * 0.8, 0.45, radius * 0.16, bellColor);

  const bellWobble = ringIntensity > 0 ? Math.sin(animTime * 60) * 0.16 * ringIntensity : 0;
  drawBell(ctx, -radius * 0.68, -radius * 0.78, -0.62 + bellWobble, radius * 0.34, bellColor);
  drawBell(ctx, radius * 0.68, -radius * 0.78, 0.62 - bellWobble, radius * 0.34, bellColor);

  // 顶部按钮
  ctx.fillStyle = '#E09F1F';
  ctx.fillRect(-radius * 0.055, -radius * 1.22, radius * 0.11, radius * 0.26);
  ctx.fillStyle = bellColor;
  ctx.strokeStyle = '#7A4E1D';
  ctx.lineWidth = 2.8;
  roundRectPath(ctx, -radius * 0.22, -radius * 1.3, radius * 0.44, radius * 0.15, 7);
  ctx.fill();
  ctx.stroke();

  if (slowActive) {
    ctx.save();
    ctx.strokeStyle = 'rgba(90, 169, 255, 0.6)';
    ctx.lineWidth = 6;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.07, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  let bodyFill = shellColor;
  let bodyShadow = shellDark;
  if (mood === 'fast') { bodyFill = '#FF5252'; bodyShadow = '#C93030'; }
  else if (mood === 'slow') { bodyFill = '#5AA9FF'; bodyShadow = '#347FD4'; }

  ctx.beginPath();
  ctx.arc(0, 5, radius, 0, Math.PI * 2);
  ctx.fillStyle = bodyShadow;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = bodyFill;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#6B4226';
  ctx.stroke();

  const faceR = radius * 0.83;
  ctx.beginPath();
  ctx.arc(0, 0, faceR, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF7';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#EAD8C3';
  ctx.stroke();

  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 5 === 0;
    const rOut = faceR * 0.91;
    const rIn = faceR * (isMajor ? 0.8 : 0.86);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
    ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
    ctx.strokeStyle = isMajor ? '#D6B99B' : '#EFE2D4';
    ctx.lineWidth = isMajor ? 2.5 : 1.3;
    ctx.stroke();
  }

  const handAngle = (((displayCs / 100) % 10) / 10) * Math.PI * 2 - Math.PI / 2;
  if (targetCs !== null) {
    const tAngle = (((targetCs / 100) % 10) / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = '#FF6B6B';
    ctx.beginPath();
    ctx.arc(Math.cos(tAngle) * faceR * 0.92, Math.sin(tAngle) * faceR * 0.92, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (displayCs > 0) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = isReverse ? '#6B4EFF' : bodyFill;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, faceR * 0.85, -Math.PI / 2, handAngle, false);
    ctx.stroke();
    ctx.restore();
  }

  drawKawaiiFace(ctx, 0, -faceR * 0.42, faceR * 0.24, mood, animTime);

  const screenW = faceR * 1.38;
  const screenH = faceR * 0.56;
  const screenX = -screenW / 2;
  const screenY = -screenH * 0.16;

  roundRectPath(ctx, screenX, screenY, screenW, screenH, 14);
  ctx.fillStyle = '#3B2D25';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = isReverse ? '#B5A2FF' : '#EBD7C3';
  ctx.stroke();

  const textStr = opts.customText || formatCs(displayCs);
  const digitSize = Math.round(faceR * (opts.customText ? 0.32 : 0.4));
  ctx.font = `bold ${digitSize}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = mood === 'perfect' ? '#FFE066' : (mood === 'fast' ? '#FF9A9A' : (isReverse ? '#D8CCFF' : '#FFF7E8'));
  ctx.fillText(textStr, 0, screenY + screenH * 0.53);

  const pillY = faceR * 0.64;
  if (slowActive) {
    drawMiniPill(ctx, 0, pillY, isReverse ? '慢速倒数 0.5x' : '慢速练习 0.5x', '#E6F3FF', '#2C7BE5');
  } else if (speedRate > 1.08) {
    drawMiniPill(ctx, 0, pillY, `加速冲刺 ${speedRate.toFixed(1)}x`, '#FFE9E9', '#E04343');
  } else if (speedRate < 0.92) {
    drawMiniPill(ctx, 0, pillY, `慢速节奏 ${speedRate.toFixed(1)}x`, '#E8F4FF', '#2D7DD2');
  } else if (isReverse) {
    drawMiniPill(ctx, 0, pillY, '⏪ 倒计时反走', '#EFEAFF', '#5A3CE8');
  } else if (Math.abs(opts.wobbleAngle || 0) > 0.01) {
    drawMiniPill(ctx, 0, pillY, '动态摇摆中', '#FFEAF2', '#C93872');
  } else {
    ctx.font = '600 10px sans-serif';
    ctx.fillStyle = '#C4A88D';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.subCaption || '秒 · 百分秒', 0, pillY);
  }

  ctx.restore();
}

module.exports = {
  drawAlarmClock
};
