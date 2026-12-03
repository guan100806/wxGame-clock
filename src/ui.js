/**
 * 轻量 Canvas UI 绘制工具库（立体糖果按钮、圆角卡片、星级徽章、精准命中检测）
 */

import { COLORS } from './config.js';

export class UIRegistry {
  constructor() {
    this.items = [];
    this.pressedId = null;
  }

  clear() {
    this.items = [];
  }

  register(id, rect, onClick, options = {}) {
    this.items.push({
      id,
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      onClick,
      triggerOnDown: Boolean(options.triggerOnDown),
      disabled: Boolean(options.disabled)
    });
  }

  hitTest(x, y) {
    // 倒序遍历，确保弹窗/上层控件优先响应
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      if (x >= item.x && x <= item.x + item.w && y >= item.y && y <= item.y + item.h) {
        return item;
      }
    }
    return null;
  }

  handleTouchStart(x, y) {
    const hit = this.hitTest(x, y);
    if (!hit) {
      this.pressedId = null;
      return false;
    }
    this.pressedId = hit.id;
    // 计时“停！”等高敏按钮在按下瞬间即触发，保证零延迟手感
    if (hit.triggerOnDown && !hit.disabled && typeof hit.onClick === 'function') {
      hit.onClick();
      return true;
    }
    return true;
  }

  handleTouchEnd(x, y) {
    const prevId = this.pressedId;
    this.pressedId = null;
    if (!prevId) return false;
    const hit = this.hitTest(x, y);
    if (hit && hit.id === prevId && !hit.triggerOnDown && !hit.disabled && typeof hit.onClick === 'function') {
      hit.onClick();
      return true;
    }
    return false;
  }

  isPressed(id) {
    return this.pressedId === id;
  }
}

export function roundRect(ctx, x, y, w, h, r = 14) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawCard(ctx, x, y, w, h, opts = {}) {
  const {
    radius = 18,
    fill = COLORS.cardBg,
    border = COLORS.cardBorder,
    borderWidth = 2,
    shadow = 'rgba(130, 88, 52, 0.08)'
  } = opts;

  ctx.save();
  if (shadow) {
    roundRect(ctx, x, y + 4, w, h, radius);
    ctx.fillStyle = shadow;
    ctx.fill();
  }
  roundRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (borderWidth > 0) {
    ctx.lineWidth = borderWidth;
    ctx.strokeStyle = border;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 绘制带立体按压感的糖果按钮
 */
export function drawCandyButton(ctx, rect, opts = {}) {
  const {
    label = '',
    subLabel = '',
    bg = COLORS.coral,
    shadow = COLORS.coralDark,
    textColor = '#FFFFFF',
    radius = 20,
    fontSize = 18,
    depth: customDepth = 5,
    pressed = false,
    disabled = false,
    badge = null,      // 右上角数量/广告角标文本，例如 "3" 或 "视频"
    badgeBg = '#FF5252'
  } = opts;

  const { x, y, w, h } = rect;
  const depth = pressed ? 1 : customDepth;
  const offsetY = pressed ? Math.max(1, customDepth - 1) : 0;

  ctx.save();
  const fillBg = disabled ? '#D8CCC0' : bg;
  const fillShadow = disabled ? '#BFB2A5' : shadow;
  const fillText = disabled ? '#8E8074' : textColor;

  // 底部立体阴影
  roundRect(ctx, x, y + depth + offsetY, w, h, radius);
  ctx.fillStyle = fillShadow;
  ctx.fill();

  // 按钮主体
  roundRect(ctx, x, y + offsetY, w, h, radius);
  ctx.fillStyle = fillBg;
  ctx.fill();

  // 顶部柔和光泽
  roundRect(ctx, x + 6, y + offsetY + 4, w - 12, Math.max(8, h * 0.28), radius * 0.6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fill();

  // 文字（增加 maxWidth 防窄屏超边，并合理限制副标题字号）
  ctx.fillStyle = fillText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const maxTextW = Math.max(20, w - 18);

  if (subLabel) {
    ctx.font = `800 ${fontSize}px -apple-system, "PingFang SC", sans-serif`;
    ctx.fillText(label, x + w / 2, y + offsetY + h * 0.39, maxTextW);
    const subSize = Math.min(13.5, Math.max(11, fontSize - 6));
    ctx.font = `600 ${subSize}px -apple-system, "PingFang SC", sans-serif`;
    ctx.globalAlpha = 0.92;
    ctx.fillText(subLabel, x + w / 2, y + offsetY + h * 0.72, maxTextW);
  } else {
    ctx.font = `800 ${fontSize}px -apple-system, "PingFang SC", sans-serif`;
    ctx.fillText(label, x + w / 2, y + offsetY + h / 2 + 1, maxTextW);
  }

  // 右上角徽章（库存数或“广告”）
  if (badge !== null && badge !== undefined) {
    ctx.globalAlpha = 1;
    const text = String(badge);
    ctx.font = '700 11px -apple-system, "PingFang SC", sans-serif';
    const bw = Math.max(22, ctx.measureText(text).width + 12);
    const bh = 20;
    const bx = x + w - bw + 4;
    const by = y + offsetY - 7;
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fillStyle = badgeBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(text, bx + bw / 2, by + bh / 2 + 0.5);
  }

  ctx.restore();
}

export function drawStar(ctx, cx, cy, r, filled = true) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const outer = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    const inner = outer + Math.PI / 5;
    const ox = cx + Math.cos(outer) * r;
    const oy = cy + Math.sin(outer) * r;
    const ix = cx + Math.cos(inner) * (r * 0.46);
    const iy = cy + Math.sin(inner) * (r * 0.46);
    if (i === 0) ctx.moveTo(ox, oy);
    else ctx.lineTo(ox, oy);
    ctx.lineTo(ix, iy);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? COLORS.starGold : COLORS.starEmpty;
  ctx.fill();
  if (filled) {
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#D98E00';
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStarsRow(ctx, cx, cy, stars, r = 14, gap = 34) {
  for (let i = 0; i < 3; i++) {
    const sx = cx + (i - 1) * gap;
    drawStar(ctx, sx, cy, r, i < stars);
  }
}

export function drawWrappedText(ctx, text, cx, y, maxWidth, lineHeight) {
  // 将连续的英文/数字/小数点视为一个不可拆分的词块，避免 "0.00" 被折断到两行
  const tokens = text.match(/[0-9A-Za-z.±≤%]+|./g) || [];
  let line = '';
  let currY = y;
  for (let i = 0; i < tokens.length; i++) {
    const test = line + tokens[i];
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      ctx.fillText(line, cx, currY);
      line = tokens[i];
      currY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, cx, currY);
  }
  return currY;
}

/**
 * 绘制怪招专属卡通矢量图标（支持 reverse / fast / slow / coaster / wobble）
 */
export function drawGimmickIcon(ctx, type, cx, cy, r = 13) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (type === 'reverse') {
    // 倒计时反走：逆时针环形箭头 + 紫色双快退感
    ctx.strokeStyle = '#5A3CE8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.66, -Math.PI * 0.72, Math.PI * 0.92, false);
    ctx.stroke();

    // 逆时针箭头尖
    ctx.fillStyle = '#5A3CE8';
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, -r * 0.72);
    ctx.lineTo(-r * 0.84, -r * 0.14);
    ctx.lineTo(-r * 0.24, -r * 0.28);
    ctx.closePath();
    ctx.fill();

    // 中心小指针
    ctx.strokeStyle = '#FF6B6B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r * 0.34);
    ctx.moveTo(0, 0);
    ctx.lineTo(-r * 0.26, r * 0.14);
    ctx.stroke();
  } else if (type === 'fast') {
    // 红色冲刺小闪电
    ctx.fillStyle = '#FF5252';
    ctx.strokeStyle = '#B01E1E';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(r * 0.15, -r * 0.88);
    ctx.lineTo(-r * 0.55, r * 0.08);
    ctx.lineTo(-r * 0.04, r * 0.08);
    ctx.lineTo(-r * 0.2, r * 0.88);
    ctx.lineTo(r * 0.58, -r * 0.12);
    ctx.lineTo(r * 0.06, -r * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (type === 'slow') {
    // 蓝色瞌睡小月亮 + Z
    ctx.fillStyle = '#62B0FF';
    ctx.strokeStyle = '#1E65B8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-r * 0.08, r * 0.05, r * 0.68, 0.35 * Math.PI, 1.85 * Math.PI);
    ctx.arc(r * 0.24, -r * 0.18, r * 0.5, 1.55 * Math.PI, 0.65 * Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = `900 ${Math.round(r * 0.72)}px sans-serif`;
    ctx.fillStyle = '#1E65B8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Z', r * 0.45, -r * 0.35);
  } else if (type === 'coaster') {
    // 忽快忽慢波浪过山车双色仪表曲线
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#FF5252';
    ctx.beginPath();
    ctx.moveTo(-r * 0.78, r * 0.35);
    ctx.quadraticCurveTo(-r * 0.35, -r * 0.75, 0, 0);
    ctx.stroke();

    ctx.strokeStyle = '#3687E8';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(r * 0.35, r * 0.75, r * 0.74, -r * 0.32);
    ctx.stroke();

    // 箭头尖
    ctx.fillStyle = '#FF5252';
    ctx.beginPath();
    ctx.moveTo(r * 0.86, -r * 0.56);
    ctx.lineTo(r * 0.46, -r * 0.38);
    ctx.lineTo(r * 0.78, -r * 0.08);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'wobble') {
    // 蹦迪摇摆双音符 + 动感小弧线
    ctx.strokeStyle = '#C72C69';
    ctx.fillStyle = '#FF5D8F';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.25, r * 0.45);
    ctx.lineTo(-r * 0.25, -r * 0.52);
    ctx.lineTo(r * 0.48, -r * 0.68);
    ctx.lineTo(r * 0.48, r * 0.28);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-r * 0.42, r * 0.48, r * 0.25, r * 0.19, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(r * 0.31, r * 0.32, r * 0.25, r * 0.19, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 左侧摇摆音波
    ctx.strokeStyle = '#FF85A1';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-r * 0.62, -r * 0.12, r * 0.28, Math.PI * 0.72, Math.PI * 1.28);
    ctx.stroke();
  } else if (type === 'ambush') {
    // 临门突袭：炽橙警告三角 + 锐利闪电
    ctx.fillStyle = '#FF7043';
    ctx.strokeStyle = '#BF360C';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.86);
    ctx.lineTo(r * 0.86, r * 0.68);
    ctx.lineTo(-r * 0.86, r * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFF8E1';
    ctx.beginPath();
    ctx.moveTo(r * 0.08, -r * 0.36);
    ctx.lineTo(-r * 0.26, r * 0.12);
    ctx.lineTo(r * 0.02, r * 0.12);
    ctx.lineTo(-r * 0.1, r * 0.52);
    ctx.lineTo(r * 0.28, -r * 0.02);
    ctx.lineTo(0, -r * 0.02);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'upside_down') {
    // 闹钟倒立：青绿上下翻转双箭头
    ctx.strokeStyle = '#00897B';
    ctx.fillStyle = '#00897B';
    ctx.lineWidth = 2.4;

    ctx.beginPath();
    ctx.moveTo(-r * 0.32, r * 0.52);
    ctx.lineTo(-r * 0.32, -r * 0.44);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, -r * 0.76);
    ctx.lineTo(-r * 0.64, -r * 0.28);
    ctx.lineTo(0, -r * 0.28);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(r * 0.32, -r * 0.52);
    ctx.lineTo(r * 0.32, r * 0.44);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.32, r * 0.76);
    ctx.lineTo(r * 0.64, r * 0.28);
    ctx.lineTo(0, r * 0.28);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'spin') {
    // 慢旋摩天轮：紫色 360° 双弧旋转箭头 + 中心圆点
    ctx.strokeStyle = '#6A42C2';
    ctx.fillStyle = '#6A42C2';
    ctx.lineWidth = 2.4;

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.66, -Math.PI * 0.78, Math.PI * 0.12, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.74, r * 0.28);
    ctx.lineTo(r * 0.42, r * 0.04);
    ctx.lineTo(r * 0.82, -r * 0.1);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.66, Math.PI * 0.22, Math.PI * 1.12, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.74, -r * 0.28);
    ctx.lineTo(-r * 0.42, -r * 0.04);
    ctx.lineTo(-r * 0.82, r * 0.1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFB800';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'fakeout') {
    // 戏精假动作：俏皮眨眼吐舌喜剧小脸
    ctx.fillStyle = '#FFB74D';
    ctx.strokeStyle = '#BF5B00';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#4A3425';
    ctx.strokeStyle = '#4A3425';
    ctx.lineWidth = 1.8;
    // 左圆眼
    ctx.beginPath();
    ctx.arc(-r * 0.26, -r * 0.14, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    // 右眨眼 >
    ctx.beginPath();
    ctx.moveTo(r * 0.12, -r * 0.24);
    ctx.lineTo(r * 0.36, -r * 0.12);
    ctx.lineTo(r * 0.12, 0);
    ctx.stroke();
    // 俏皮坏笑嘴
    ctx.beginPath();
    ctx.arc(0, r * 0.12, r * 0.3, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  } else if (type === 'golden') {
    // 黄金翻倍：暖金五角星
    drawStar(ctx, 0, 0, r * 0.86, true);
  } else if (type === 'shield') {
    // 护盾加持：青绿卡通盾牌 + 勾选高光
    ctx.fillStyle = '#3CC6B2';
    ctx.strokeStyle = '#157566';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.82);
    ctx.lineTo(r * 0.68, -r * 0.46);
    ctx.lineTo(r * 0.56, r * 0.24);
    ctx.quadraticCurveTo(r * 0.36, r * 0.68, 0, r * 0.86);
    ctx.quadraticCurveTo(-r * 0.36, r * 0.68, -r * 0.56, r * 0.24);
    ctx.lineTo(-r * 0.68, -r * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.26, r * 0.04);
    ctx.lineTo(-r * 0.04, r * 0.28);
    ctx.lineTo(r * 0.32, -r * 0.18);
    ctx.stroke();
  } else if (type === 'magnet') {
    // 磁力吸盘：经典红银 U 形磁铁
    ctx.strokeStyle = '#E53935';
    ctx.lineWidth = Math.max(3, r * 0.44);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(0, -r * 0.05, r * 0.52, 0, Math.PI, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.52, -r * 0.05);
    ctx.lineTo(-r * 0.52, -r * 0.58);
    ctx.moveTo(r * 0.52, -r * 0.05);
    ctx.lineTo(r * 0.52, -r * 0.58);
    ctx.stroke();

    // 银白磁极端帽
    ctx.fillStyle = '#E6EEF5';
    ctx.strokeStyle = '#6B7A8C';
    ctx.lineWidth = 1.1;
    const capW = Math.max(3.5, r * 0.46);
    const capH = r * 0.28;
    ctx.fillRect(-r * 0.52 - capW / 2, -r * 0.72, capW, capH);
    ctx.strokeRect(-r * 0.52 - capW / 2, -r * 0.72, capW, capH);
    ctx.fillRect(r * 0.52 - capW / 2, -r * 0.72, capW, capH);
    ctx.strokeRect(r * 0.52 - capW / 2, -r * 0.72, capW, capH);
  } else if (type === 'combo') {
    // 连击暴击：炽热小火苗
    ctx.fillStyle = '#FF6D00';
    ctx.strokeStyle = '#BF360C';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.88);
    ctx.quadraticCurveTo(r * 0.78, -r * 0.18, r * 0.56, r * 0.44);
    ctx.quadraticCurveTo(r * 0.36, r * 0.84, 0, r * 0.84);
    ctx.quadraticCurveTo(-r * 0.42, r * 0.84, -r * 0.58, r * 0.42);
    ctx.quadraticCurveTo(-r * 0.76, -r * 0.14, -r * 0.18, -r * 0.36);
    ctx.quadraticCurveTo(-r * 0.14, -r * 0.62, 0, -r * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.18);
    ctx.quadraticCurveTo(r * 0.34, r * 0.16, 0, r * 0.62);
    ctx.quadraticCurveTo(-r * 0.34, r * 0.16, 0, -r * 0.18);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}
