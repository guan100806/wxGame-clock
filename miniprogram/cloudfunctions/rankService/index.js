/**
 * 云函数 rankService：统一处理《停准这一秒》在线排行榜与好友 PK 绑定
 * 自动建表（players / friend_links），内置微信官方 msgSecCheck 文本内容安全校验。
 */

const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const _ = db.command;

const PLAYERS = 'players';
const FRIENDS = 'friend_links';

const CUTE_PREFIX = ['闪电闹钟', '卡点天才', '精准秒表', '节奏达人', '时空小星', '滴答高手', '稳手萌钟'];

function makeDefaultNickname(openid) {
  const hash = String(openid || '0000')
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const name = CUTE_PREFIX[hash % CUTE_PREFIX.length];
  const suffix = String((hash * 37) % 900 + 100);
  return `${name}#${suffix}`;
}

async function ensureCollections() {
  for (const name of [PLAYERS, FRIENDS]) {
    try {
      await db.createCollection(name);
    } catch (e) {
      // 集合已存在时忽略
    }
  }
}

async function getOrCreatePlayer(openid) {
  const res = await db.collection(PLAYERS).where({ _id: openid }).get();
  if (res.data && res.data.length > 0) {
    return res.data[0];
  }
  const now = Date.now();
  const doc = {
    _id: openid,
    openid,
    nickname: makeDefaultNickname(openid),
    avatarUrl: '',
    isCustomProfile: false,
    bestScore: 0,
    bestRound: 0,
    totalPerfects: 0,
    totalRuns: 0,
    createdAt: now,
    updatedAt: now
  };
  try {
    await db.collection(PLAYERS).add({ data: doc });
  } catch (e) {
    // 并发首次写入兜底
    const again = await db.collection(PLAYERS).where({ _id: openid }).get();
    if (again.data && again.data.length > 0) return again.data[0];
  }
  return doc;
}

async function bindFriendsBidirectional(openidA, openidB) {
  if (!openidA || !openidB || openidA === openidB) return false;
  const pairs = [
    { owner: openidA, friend: openidB },
    { owner: openidB, friend: openidA }
  ];
  const now = Date.now();
  for (const p of pairs) {
    const id = `${p.owner}__${p.friend}`;
    try {
      await db.collection(FRIENDS).add({
        data: {
          _id: id,
          owner: p.owner,
          friend: p.friend,
          createdAt: now
        }
      });
    } catch (e) {
      // 已绑定过，幂等忽略
    }
  }
  return true;
}

async function handleSyncUser(openid, event) {
  const me = await getOrCreatePlayer(openid);

  // 若本地已有更高历史分，启动时顺手同步上云
  const localBest = Math.max(0, Math.round(Number(event.localBestScore) || 0));
  const localRound = Math.max(0, Math.round(Number(event.localBestRound) || 0));
  if (localBest > me.bestScore || localRound > me.bestRound) {
    me.bestScore = Math.max(me.bestScore, localBest);
    me.bestRound = Math.max(me.bestRound, localRound);
    await db.collection(PLAYERS).doc(openid).update({
      data: {
        bestScore: me.bestScore,
        bestRound: me.bestRound,
        updatedAt: Date.now()
      }
    });
  }

  // 如果是通过好友分享卡片进入，双向绑定为 PK 好友
  let boundFriend = null;
  const inviter = typeof event.inviterOpenId === 'string' ? event.inviterOpenId.trim() : '';
  if (inviter && inviter !== openid) {
    await bindFriendsBidirectional(openid, inviter);
    const invRes = await db.collection(PLAYERS).where({ _id: inviter }).get();
    if (invRes.data && invRes.data.length > 0) {
      const f = invRes.data[0];
      boundFriend = {
        openid: f.openid,
        nickname: f.nickname,
        bestScore: f.bestScore,
        bestRound: f.bestRound
      };
    }
  }

  return { ok: true, profile: me, boundFriend };
}

async function handleSubmitScore(openid, event) {
  const me = await getOrCreatePlayer(openid);
  const score = Math.max(0, Math.min(999999, Math.round(Number(event.score) || 0)));
  const rounds = Math.max(0, Math.min(9999, Math.round(Number(event.rounds) || 0)));
  const perfects = Math.max(0, Math.min(9999, Math.round(Number(event.perfects) || 0)));

  const nextBestScore = Math.max(me.bestScore || 0, score);
  const nextBestRound = Math.max(me.bestRound || 0, rounds);
  const nextPerfects = (me.totalPerfects || 0) + perfects;
  const nextRuns = (me.totalRuns || 0) + 1;

  await db.collection(PLAYERS).doc(openid).update({
    data: {
      bestScore: nextBestScore,
      bestRound: nextBestRound,
      totalPerfects: nextPerfects,
      totalRuns: nextRuns,
      updatedAt: Date.now()
    }
  });

  return {
    ok: true,
    bestScore: nextBestScore,
    bestRound: nextBestRound
  };
}

async function handleUpdateProfile(openid, event) {
  await getOrCreatePlayer(openid);
  const nickname = String(event.nickname || '').trim().slice(0, 14);
  const avatarUrl = typeof event.avatarUrl === 'string' ? event.avatarUrl.trim() : '';

  if (!nickname) {
    return { ok: false, message: '请先输入昵称哦' };
  }

  // 微信官方内容安全接口检测昵称，防止涉黄/涉政/违规词导致审核驳回
  try {
    const checkRes = await cloud.openapi.security.msgSecCheck({
      openid,
      scene: 1,
      version: 2,
      content: nickname
    });
    const suggest = checkRes && checkRes.result && checkRes.result.suggest;
    if (suggest && suggest !== 'pass') {
      return { ok: false, message: '昵称未通过安全检测，请换一个昵称' };
    }
  } catch (e) {
    // 若本地调试环境暂未开通 openapi 权限，记录日志不阻断本地调试
    console.warn('[rankService] msgSecCheck warning:', e);
  }

  const updateData = {
    nickname,
    isCustomProfile: true,
    updatedAt: Date.now()
  };
  if (avatarUrl) {
    updateData.avatarUrl = avatarUrl;
  }

  await db.collection(PLAYERS).doc(openid).update({ data: updateData });
  const updated = await db.collection(PLAYERS).doc(openid).get();
  return { ok: true, profile: updated.data };
}

function mapRankRow(doc, index, myOpenId) {
  return {
    rank: index + 1,
    openid: doc.openid || doc._id,
    nickname: doc.nickname || '神秘玩家',
    avatarUrl: doc.avatarUrl || '',
    bestScore: doc.bestScore || 0,
    bestRound: doc.bestRound || 0,
    isSelf: (doc.openid || doc._id) === myOpenId
  };
}

async function handleGetRanks(openid, event) {
  const me = await getOrCreatePlayer(openid);
  const tab = event.tab === 'global' ? 'global' : 'friends';

  if (tab === 'global') {
    const topRes = await db
      .collection(PLAYERS)
      .orderBy('bestScore', 'desc')
      .orderBy('bestRound', 'desc')
      .orderBy('updatedAt', 'asc')
      .limit(50)
      .get();

    const list = (topRes.data || []).map((doc, idx) => mapRankRow(doc, idx, openid));

    // 计算当前用户的精确全服排名
    let myRank = list.findIndex((item) => item.isSelf) + 1;
    if (myRank === 0) {
      const higherRes = await db
        .collection(PLAYERS)
        .where({ bestScore: _.gt(me.bestScore || 0) })
        .count();
      myRank = (higherRes.total || 0) + 1;
    }

    return {
      ok: true,
      tab: 'global',
      list,
      myRank,
      profile: me
    };
  }

  // 好友 PK 榜：拉取与自己双向绑定的所有好友 + 自己
  const linkRes = await db.collection(FRIENDS).where({ owner: openid }).limit(100).get();
  const friendIds = (linkRes.data || []).map((x) => x.friend);
  const uniqueIds = Array.from(new Set([openid, ...friendIds]));

  const friendDocs = [];
  // 分批查询，兼容超过 20 个好友的场景
  for (let i = 0; i < uniqueIds.length; i += 20) {
    const chunk = uniqueIds.slice(i, i + 20);
    const res = await db.collection(PLAYERS).where({ _id: _.in(chunk) }).get();
    if (res.data) friendDocs.push(...res.data);
  }

  friendDocs.sort((a, b) => {
    if ((b.bestScore || 0) !== (a.bestScore || 0)) return (b.bestScore || 0) - (a.bestScore || 0);
    if ((b.bestRound || 0) !== (a.bestRound || 0)) return (b.bestRound || 0) - (a.bestRound || 0);
    return (a.updatedAt || 0) - (b.updatedAt || 0);
  });

  const list = friendDocs.map((doc, idx) => mapRankRow(doc, idx, openid));
  const myRank = list.findIndex((item) => item.isSelf) + 1;

  return {
    ok: true,
    tab: 'friends',
    list,
    friendCount: Math.max(0, friendDocs.length - 1),
    myRank,
    profile: me
  };
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) {
    return { ok: false, message: '无法获取用户身份' };
  }

  try {
    await ensureCollections();
    const action = event && event.action;

    if (action === 'syncUser') {
      return await handleSyncUser(OPENID, event);
    }
    if (action === 'submitScore') {
      return await handleSubmitScore(OPENID, event);
    }
    if (action === 'updateProfile') {
      return await handleUpdateProfile(OPENID, event);
    }
    if (action === 'getRanks') {
      return await handleGetRanks(OPENID, event);
    }
    return { ok: false, message: `未知操作: ${action}` };
  } catch (err) {
    console.error('[rankService] error:', err);
    return { ok: false, message: err.message || '云服务暂时繁忙，请稍后再试' };
  }
};
