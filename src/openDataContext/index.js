/**
 * 微信小游戏开放数据域（好友排行榜渲染）
 * 零后端服务器即可直接拉取并渲染微信好友的历史最高分排名（含微信头像、昵称、本人高亮与兜底展示）。
 */

const CLOUD_SCORE_KEY = 'diandian_best_score';

let cachedFriends = [];
let lastSelfScore = 0;
let lastFooterHint = '';
let selfProfile = null;
let sharedCanvas = null;
let ctx = null;
const avatarCache = new Map();

function initCanvas() {
  if (typeof wx !== 'undefined' && typeof wx.getSharedCanvas === 'function') {
    sharedCanvas = wx.getSharedCanvas();
    ctx = sharedCanvas ? sharedCanvas.getContext('2d') : null;
  }
}

function roundRect(c, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + radius, y);
  c.arcTo(x + w, y, x + w, y + h, radius);
  c.arcTo(x + w, y + h, x, y + h, radius);
  c.arcTo(x, y + h, x, y, radius);
  c.arcTo(x, y, x + w, y, radius);
  c.closePath();
}

function parseScore(kvList) {
  if (!Array.isArray(kvList)) return 0;
  const item = kvList.find((k) => k.key === CLOUD_SCORE_KEY);
  if (!item || !item.value) return 0;
  try {
    const parsed = JSON.parse(item.value);
    if (parsed && parsed.wxgame && typeof parsed.wxgame.score === 'number') {
      return parsed.wxgame.score;
    }
    const num = Number(item.value);
    return Number.isFinite(num) ? num : 0;
  } catch (e) {
    const num = Number(item.value);
    return Number.isFinite(num) ? num : 0;
  }
}

function getAvatarImage(url) {
  if (!url || typeof wx === 'undefined' || typeof wx.createImage !== 'function') {
    return null;
  }
  const existing = avatarCache.get(url);
  if (existing) {
    return existing.loaded ? existing.img : null;
  }
  const entry = { img: wx.createImage(), loaded: false };
  avatarCache.set(url, entry);
  entry.img.onload = () => {
    entry.loaded = true;
    renderList(cachedFriends, lastFooterHint);
  };
  entry.img.onerror = () => {
    entry.loaded = false;
  };
  entry.img.src = url;
  return null;
}

function drawAvatar(c, cx, cy, r, avatarUrl, nickname, isSelf) {
  const img = getAvatarImage(avatarUrl);
  c.save();
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.closePath();
  if (img) {
    c.clip();
    c.drawImage(img, cx - r, cy - r, r * 2, r * 2);
  } else {
    c.fillStyle = isSelf ? '#FFE4A3' : '#EFE2D3';
    c.fill();
    c.fillStyle = isSelf ? '#9C5C00' : '#7D6350';
    c.font = `800 ${Math.round(r * 0.95)}px sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const initial = (nickname || '友').trim().slice(0, 1) || '友';
    c.fillText(initial, cx, cy + 1);
  }
  c.restore();

  c.save();
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.lineWidth = Math.max(2, r * 0.1);
  c.strokeStyle = isSelf ? '#FFB800' : '#EAD9C6';
  c.stroke();
  c.restore();
}

function truncateText(c, text, maxW) {
  const str = String(text || '微信好友');
  if (c.measureText(str).width <= maxW) return str;
  let cut = str;
  while (cut.length > 1 && c.measureText(`${cut}…`).width > maxW) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

function renderList(list, footerHint = '') {
  initCanvas();
  if (!ctx || !sharedCanvas) return;

  const W = sharedCanvas.width;
  const H = sharedCanvas.height;
  const s = W / 680; // 以 680 逻辑像素宽作为基准做等比缩放
  ctx.clearRect(0, 0, W, H);

  if (!list || list.length === 0) {
    ctx.fillStyle = '#8C6E58';
    ctx.font = `700 ${Math.round(28 * s)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(footerHint || '暂无好友成绩，快去邀请好友比拼吧！', W / 2, H / 2);
    return;
  }

  const pad = Math.round(18 * s);
  const headerH = Math.round(42 * s);
  const footerH = footerHint ? Math.round(48 * s) : Math.round(16 * s);

  // 顶部副标题
  ctx.fillStyle = '#B09681';
  ctx.font = `600 ${Math.round(22 * s)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('微信好友历史最高分排名 · 自动同步个人纪录', W / 2, Math.round(24 * s));

  const maxRows = 7;
  const visible = list.slice(0, maxRows);
  const gap = Math.round(14 * s);
  const availH = Math.max(180 * s, H - headerH - footerH - pad);
  const rowH = Math.min(Math.round(108 * s), Math.floor((availH - gap * (maxRows - 1)) / maxRows));
  const rankColors = ['#FFB800', '#A7B4C2', '#D9895B'];

  visible.forEach((item, idx) => {
    const y = headerH + idx * (rowH + gap);
    const isHighlight = Boolean(item.isSelf);
    const cardFill = isHighlight ? '#FFF6DB' : (idx === 0 ? '#FFFBF0' : '#FFFFFF');
    const cardBorder = isHighlight ? '#FFB800' : (idx === 0 ? '#F6D37A' : '#EFE0CE');

    roundRect(ctx, pad, y, W - pad * 2, rowH, Math.round(24 * s));
    ctx.fillStyle = cardFill;
    ctx.fill();
    ctx.lineWidth = Math.max(2, Math.round((isHighlight ? 4 : 2.5) * s));
    ctx.strokeStyle = cardBorder;
    ctx.stroke();

    // 1. 名次徽章
    const rankR = Math.round(Math.min(24 * s, rowH * 0.28));
    const rankCx = pad + Math.round(42 * s);
    const rowCy = y + rowH / 2;
    ctx.beginPath();
    ctx.arc(rankCx, rowCy, rankR, 0, Math.PI * 2);
    ctx.fillStyle = rankColors[idx] || '#E6D6C5';
    ctx.fill();

    ctx.fillStyle = idx < 3 ? '#FFFFFF' : '#6E5544';
    ctx.font = `800 ${Math.round(24 * s)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(idx + 1), rankCx, rowCy + 1);

    // 2. 微信圆形头像
    const avatarR = Math.round(Math.min(30 * s, rowH * 0.34));
    const avatarCx = rankCx + rankR + Math.round(18 * s) + avatarR;
    drawAvatar(ctx, avatarCx, rowCy, avatarR, item.avatarUrl, item.nickname, isHighlight);

    // 3. 分数（先测量分数宽度，确保昵称不与分数冲突）
    const scoreStr = `${item.score} 分`;
    ctx.font = `900 ${Math.round(32 * s)}px sans-serif`;
    const scoreTextW = ctx.measureText(scoreStr).width;
    const scoreRightX = W - pad - Math.round(24 * s);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isHighlight ? '#DF4B4B' : '#4A3425';
    ctx.fillText(scoreStr, scoreRightX, rowCy + 1);

    // 4. 昵称（本人带“我”字提示）
    const nickX = avatarCx + avatarR + Math.round(18 * s);
    const nickMaxW = Math.max(80 * s, scoreRightX - scoreTextW - nickX - Math.round(18 * s));
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4A3425';
    ctx.font = `${isHighlight ? '800' : '700'} ${Math.round(28 * s)}px sans-serif`;
    const rawNick = item.nickname || (isHighlight ? '我' : '微信好友');
    const displayNick = truncateText(ctx, rawNick, nickMaxW);
    ctx.fillText(displayNick, nickX, rowCy + 1);
  });

  if (footerHint) {
    ctx.fillStyle = '#9A7D66';
    ctx.font = `600 ${Math.round(22 * s)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hintY = Math.min(H - Math.round(24 * s), headerH + visible.length * (rowH + gap) + Math.round(26 * s));
    ctx.fillText(footerHint, W / 2, hintY);
  }
}

function fetchSelfProfile() {
  return new Promise((resolve) => {
    if (selfProfile) {
      resolve(selfProfile);
      return;
    }
    if (typeof wx === 'undefined' || typeof wx.getUserInfo !== 'function') {
      resolve(null);
      return;
    }
    try {
      wx.getUserInfo({
        openIdList: ['selfOpenId'],
        lang: 'zh_CN',
        success: (res) => {
          const u = res && Array.isArray(res.data) ? res.data[0] : null;
          if (u) {
            selfProfile = {
              openId: u.openId || '',
              nickName: u.nickName || '我',
              avatarUrl: u.avatarUrl || ''
            };
          }
          resolve(selfProfile);
        },
        fail: () => resolve(null)
      });
    } catch (e) {
      resolve(null);
    }
  });
}

function buildFallbackSelfEntry() {
  if (lastSelfScore <= 0) return null;
  return {
    openid: (selfProfile && selfProfile.openId) || '__self__',
    nickname: (selfProfile && selfProfile.nickName) ? `${selfProfile.nickName}（我）` : '我（历史最高分）',
    avatarUrl: (selfProfile && selfProfile.avatarUrl) || '',
    score: lastSelfScore,
    isSelf: true
  };
}

function renderLoading() {
  initCanvas();
  if (!ctx || !sharedCanvas) return;
  const W = sharedCanvas.width;
  const H = sharedCanvas.height;
  const s = W / 680;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#8C6E58';
  ctx.font = `700 ${Math.round(28 * s)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('正在同步微信好友成绩…', W / 2, H / 2);
}

function fetchAndRender(selfScore = 0) {
  lastSelfScore = Math.max(0, Math.round(Number(selfScore) || 0));
  renderLoading();

  if (typeof wx === 'undefined' || typeof wx.getFriendCloudStorage !== 'function') {
    const fallback = buildFallbackSelfEntry();
    cachedFriends = fallback ? [fallback] : [];
    lastFooterHint = fallback ? '快去邀请微信好友一起来比拼吧！' : '暂无好友成绩，快去邀请好友比拼吧！';
    renderList(cachedFriends, lastFooterHint);
    return;
  }

  fetchSelfProfile().then((me) => {
    wx.getFriendCloudStorage({
      keyList: [CLOUD_SCORE_KEY],
      success: (res) => {
        const raw = (res && Array.isArray(res.data)) ? res.data : [];
        let matchedSelf = false;

        const list = raw.map((u) => {
          const uid = u.openid || u.openId || '';
          const uname = u.nickname || u.nickName || '';
          const uavatar = u.avatarUrl || '';
          const kvList = u.KVDataList || u.data || [];

          const isSelf = Boolean(
            me && (
              (me.openId && uid && uid === me.openId) ||
              (me.avatarUrl && uavatar && uavatar === me.avatarUrl && uname === me.nickName)
            )
          );
          let score = parseScore(kvList);
          if (isSelf) {
            matchedSelf = true;
            score = Math.max(score, lastSelfScore);
          }
          return {
            openid: uid,
            nickname: isSelf ? `${uname || (me && me.nickName) || '我'}（我）` : (uname || '微信好友'),
            avatarUrl: uavatar || (isSelf && me ? me.avatarUrl : ''),
            score,
            isSelf
          };
        });

        // 如果云端托管数据刚上报尚有短暂同步延迟，兜底补入本人最新最高分
        if (!matchedSelf && lastSelfScore > 0) {
          const fallback = buildFallbackSelfEntry();
          if (fallback) list.push(fallback);
        }

        // 过滤掉 0 分且非本人的空记录
        const cleaned = list.filter((u) => u.score > 0 || u.isSelf);
        cleaned.sort((a, b) => b.score - a.score);

        cachedFriends = cleaned;
        if (cleaned.length <= 1 && lastSelfScore > 0) {
          lastFooterHint = '已有好友玩过？稍等片刻或邀请更多好友来冲榜！';
        } else {
          lastFooterHint = '';
        }
        renderList(cachedFriends, lastFooterHint);
      },
      fail: (err) => {
        console.warn('[openDataContext] getFriendCloudStorage fail:', err);
        const fallback = buildFallbackSelfEntry();
        cachedFriends = fallback ? [fallback] : [];
        const msg = (err && err.errMsg) ? String(err.errMsg).toLowerCase() : '';
        if (msg.includes('privacy')) {
          lastFooterHint = '后台隐私指引未声明「微信朋友信息」，审核生效后即可查看好友榜';
        } else if (msg.includes('auth') || msg.includes('deny')) {
          lastFooterHint = '暂未获得微信好友关系权限，开启后即可查看好友排名';
        } else {
          lastFooterHint = fallback
            ? '好友榜单暂未拉取到数据，快邀请好友一起来玩吧！'
            : '暂未拉取到好友成绩，快去邀请好友比拼吧！';
        }
        renderList(cachedFriends, lastFooterHint);
      }
    });
  });
}

if (typeof wx !== 'undefined' && typeof wx.onMessage === 'function') {
  wx.onMessage((msg) => {
    if (!msg || !msg.type) return;
    if (msg.type === 'SHOW_RANK') {
      fetchAndRender(msg.selfScore);
    }
  });
}
