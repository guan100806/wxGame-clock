/**
 * 微信分享卡片 5:4 高清封面图离屏绘制器
 * 严格遵循微信转发卡片 5:4 黄金比例（绘制画布 1000×800，导出 500×400 JPG），
 * 还原首页暖奶白波点与萌趣卡通大闹钟视觉，并在有分数时动态叠印挑战徽章。
 */

import { COLORS, GAME_INFO } from './config.js';
import { drawCartoonAlarmClock } from './clockRenderer.js';
import { drawStar, roundRect } from './ui.js';

let offscreenCanvas = null;
let offscreenCtx = null;
let lastCacheKey = '';
let lastTempPath = '';

function ensureOffscreenCanvas() {
  if (offscreenCanvas && offscreenCtx) {
    return { canvas: offscreenCanvas, ctx: offscreenCtx };
  }
  if (typeof wx !== 'undefined' && typeof wx.createCanvas === 'function') {
    offscreenCanvas = wx.createCanvas();
  } else if (typeof document !== 'undefined') {
    offscreenCanvas = document.createElement('canvas');
  } else {
    return null;
  }
  offscreenCanvas.width = 1000;
  offscreenCanvas.height = 800;
  offscreenCtx = offscreenCanvas.getContext('2d');
  return { canvas: offscreenCanvas, ctx: offscreenCtx };
}

function drawSparkle(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.22, -r * 0.22, r, 0);
  ctx.quadraticCurveTo(r * 0.22, r * 0.22, 0, r);
  ctx.quadraticCurveTo(-r * 0.22, r * 0.22, -r, 0);
  ctx.quadraticCurveTo(-r * 0.22, -r * 0.22, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 离屏绘制 5:4 首页风分享封面图并返回微信临时文件路径（或浏览器 DataURL）
 * @param {object} opts
 * @param {number} opts.score 要展示的分数（0 表示不显示分数徽章，展示通用玩法邀请标语）
 * @param {boolean} opts.isRunBoast 是否为结算页单局炫耀模式
 * @returns {string}
 */
export function generateShareCardImage(opts = {}) {
  const score = Math.max(0, Math.round(Number(opts.score) || 0));
  const isRunBoast = Boolean(opts.isRunBoast);
  const cacheKey = `${score}_${isRunBoast ? 1 : 0}`;
  if (cacheKey === lastCacheKey && lastTempPath) {
    return lastTempPath;
  }

  const target = ensureOffscreenCanvas();
  if (!target) return '';

  const { canvas, ctx } = target;
  const W = 1000;
  const H = 800;

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // 1. 首页同款暖奶白渐变 + 治愈系波点肌理
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#FFFBF4');
  bgGrad.addColorStop(1, '#F8E7D2');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(196, 155, 114, 0.16)';
  const step = 34;
  for (let y = 18; y < H; y += step) {
    for (let x = 18; x < W; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 柔和装饰气泡
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  [
    { x: 115, y: 150, r: 74 },
    { x: 890, y: 185, r: 84 },
    { x: 140, y: 635, r: 64 },
    { x: 865, y: 615, r: 58 }
  ].forEach((b) => {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  });

  // 装饰星芒
  drawSparkle(ctx, 215, 315, 22, '#FFB800');
  drawSparkle(ctx, 790, 300, 26, '#FF6B6B');
  drawSparkle(ctx, 250, 560, 16, '#3CC6B2');
  drawSparkle(ctx, 765, 540, 18, '#FFB800');

  // 2. 顶部醒目标题与副标（安全留白内，避免边缘裁切）
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 76px -apple-system, "PingFang SC", "Helvetica Neue", sans-serif';
  ctx.lineWidth = 14;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#FFFFFF';
  ctx.strokeText(GAME_INFO.name, W / 2, 102);
  ctx.fillStyle = '#F06256';
  ctx.fillText(GAME_INFO.name, W / 2, 102);

  ctx.font = '700 28px -apple-system, "PingFang SC", sans-serif';
  ctx.fillStyle = '#8A6F5A';
  ctx.fillText('精准停在 0.00 秒拿 100 分 · 越往后闹钟越怪！', W / 2, 168);

  // 3. 中央核心主角：首页同款萌趣珊瑚红双铃大闹钟
  drawCartoonAlarmClock(ctx, {
    cx: W / 2,
    cy: 446,
    radius: 174,
    displayCs: 500,
    targetCs: 500,
    shellColor: COLORS.coral,
    shellDark: COLORS.coralDark,
    bellColor: COLORS.sun,
    mood: score > 0 ? 'perfect' : 'idle',
    ringIntensity: 0.6,
    animTime: 0.2
  });

  // 4. 底部高对比号召 / 最高分挑战胶囊
  const pillH = 74;
  const pillY = 684;
  if (score > 0) {
    const label = isRunBoast
      ? `本局狂砍 ${score} 分 · 敢来破纪录吗？`
      : `最高纪录 ${score} 分 · 敢来挑战吗？`;
    ctx.font = '900 32px -apple-system, "PingFang SC", sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = Math.min(860, Math.max(540, textW + 108));
    const pillX = (W - pillW) / 2;

    // 立体底影
    roundRect(ctx, pillX, pillY + 6, pillW, pillH, pillH / 2);
    ctx.fillStyle = '#D99300';
    ctx.fill();

    // 金色醒目胶囊
    roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = '#FFF2BE';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#FFB800';
    ctx.stroke();

    const contentW = 38 + textW;
    const startX = W / 2 - contentW / 2;
    drawStar(ctx, startX + 14, pillY + pillH / 2, 17, true);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#8F4D00';
    ctx.fillText(label, startX + 42, pillY + pillH / 2 + 1);
  } else {
    const label = '误差 ±0.50 秒内过关 · 测测你的手速！';
    ctx.font = '900 31px -apple-system, "PingFang SC", sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = Math.min(860, Math.max(540, textW + 84));
    const pillX = (W - pillW) / 2;

    roundRect(ctx, pillX, pillY + 6, pillW, pillH, pillH / 2);
    ctx.fillStyle = '#CE453A';
    ctx.fill();

    roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = '#F06256';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, W / 2, pillY + pillH / 2 + 1);
  }

  ctx.restore();

  try {
    if (typeof canvas.toTempFilePathSync === 'function') {
      const tempPath = canvas.toTempFilePathSync({
        x: 0,
        y: 0,
        width: W,
        height: H,
        destWidth: 500,
        destHeight: 400,
        fileType: 'jpg',
        quality: 0.92
      });
      if (tempPath) {
        lastCacheKey = cacheKey;
        lastTempPath = tempPath;
        return tempPath;
      }
    } else if (typeof canvas.toDataURL === 'function') {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      lastCacheKey = cacheKey;
      lastTempPath = dataUrl;
      return dataUrl;
    }
  } catch (e) {
    console.warn('[shareCard] export failed:', e);
  }
  return '';
}
