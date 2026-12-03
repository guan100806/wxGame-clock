/**
 * 《停准这一秒》无尽积分版全局配置与常量定义
 * 所有时间判定均以“百分秒（cs，1 cs = 0.01 秒 = 10 毫秒）”为整数单位，避免浮点误差。
 */

export const GAME_INFO = {
  name: '停准这一秒',
  subtitle: '手速与节奏大挑战 · 停准拿 100 分！',
  version: '1.0.5',
  appId: 'wxd81d21a36ed0b6d0'
};

export const CLOUD_SCORE_KEY = 'diandian_best_score';

/**
 * 微信流量主广告配置
 * 仅开启激励视频广告（看视频复活 + 看视频领道具大礼包），首页与历史记录底部保持清爽不放横幅。
 */
export const AD_CONFIG = {
  enableRealAds: true,
  enableSimAdInPreview: false,
  rewardedVideoAdUnitId: 'adunit-f83526fdd3dbb994',
  bannerAdUnitId: '',
  simDurationSec: 2.5,
  // 每次补给获得的道具大礼包
  rewardPack: {
    adjust10: 3, // ±0.10秒 道具
    adjust1: 5,  // ±0.01秒 道具
    slow: 2      // 蜗牛慢放(0.5x) 道具
  }
};

/**
 * 每局开局重置的初始道具数量（退出重进或新开一局均恢复此初始状态）
 */
export const INITIAL_PROPS = {
  adjust10: 3,
  adjust1: 5,
  slow: 3
};

/**
 * 无尽积分版核心判定配置（单位：百分秒 cs，1 cs = 0.01s）
 */
export const JUDGE_CONFIG = {
  perfectCs: 0,                  // 0.00 秒完全一致 -> 3星（+100分）
  star2Cs: 10,                   // 误差 <= 0.10 秒 -> 2星（+50分）
  star1Cs: 50,                   // 误差 <= 0.50 秒 -> 1星（+10分）
  pointsByStars: [0, 10, 50, 100],
  failOverCs: 50,                // 停表瞬间误差 > 0.50 秒 -> 直接失败淘汰（不可用微调道具救）
  shieldFailOverCs: 70,          // 护盾 Buff 生效时，容错放宽到 ±0.70 秒
  magnetSnapCs: 5,               // 磁力吸盘 Buff 生效时，误差 <= 0.05 秒自动吸进 0.00
  goldenRoundInterval: 3,        // 第 3、6、9、12… 轮固定为黄金翻倍轮（得分 ×2）
  maxRevivesPerRun: 1,           // 每局限 1 次看视频复活继续冲分
  maxPropRefillsPerRun: 1,       // 每局限 1 次看视频领取道具大礼包
  slowFactor: 0.5                // 蜗牛慢放倍率
};

/**
 * 完美连击暴击加分（连续打进 <= 0.10 秒即可续上连击）
 */
export const COMBO_CONFIG = {
  maxDiffCs: 10,
  bonusByStreak: {
    2: 20,
    3: 30,
    4: 40,
    5: 50
  },
  maxBonus: 50
};

/**
 * 黄金翻倍轮专属视觉主题
 */
export const GOLDEN_TIER = {
  minRound: 3,
  name: '黄金翻倍轮',
  shellColor: '#F6B91A',
  shellDark: '#C98300',
  bellColor: '#FFF08A',
  bgTint: '#FFF6D6'
};

/**
 * 黄金翻倍轮通关惊喜 Buff 池（随机抽取 + 醒目俏皮夸夸文案）
 */
export const GOLDEN_BUFFS = [
  {
    type: 'shield',
    tag: '🛡️ 护盾加持',
    title: '你真棒！护盾送给你！',
    desc: '下轮容错放宽到 ±0.70 秒护盾，手抖一下也稳稳接住！'
  },
  {
    type: 'magnet',
    tag: '🧲 磁力吸盘',
    title: '吸溜！磁力护体生效！',
    desc: '下轮停在目标 ±0.05 秒内直接自动吸进 0.00，白捡满分！'
  },
  {
    type: 'gift_props',
    tag: '🎁 闹钟投喂',
    title: '手速太秀！闹钟送大礼！',
    desc: '闹钟甘拜下风，本局免费送你：蜗牛×1、±0.10×1、±0.01×1！'
  }
];

/**
 * 单局实时俏皮段位捷报（跨过总分门槛时顶部滑出祝贺横幅）
 */
export const MILESTONE_TITLES = [
  { score: 300, text: '🔥 300分达成！闹钟已经开始偷偷冒汗了！' },
  { score: 600, text: '⚡ 600分突破！人类手速精华就是你！' },
  { score: 1000, text: '👑 1000分封神！闹钟：求你慢点停吧！' },
  { score: 1500, text: '🚀 1500分超神！0.00 时空掌控者降临！' },
  { score: 2200, text: '💎 2200分传说！已超越地球人反应极限！' }
];

/**
 * 视觉调色板（亲子合家欢暖色马卡龙主题）
 */
export const COLORS = {
  bgTop: '#FFF9EF',
  bgBottom: '#FFEAD2',
  cardBg: '#FFFFFF',
  cardBorder: '#F3DFC8',
  textMain: '#4A3425',
  textSub: '#8C6E58',
  textLight: '#B79C88',

  coral: '#FF6B6B',
  coralDark: '#DF4B4B',
  mint: '#3CC6B2',
  mintDark: '#239E8C',
  sun: '#FFC845',
  sunDark: '#DE9F18',
  sky: '#5AA9FF',
  skyDark: '#347FD4',
  lavender: '#9B82FF',
  lavenderDark: '#7459E0',
  peach: '#FF9E64',
  peachDark: '#D9773D',

  starGold: '#FFB800',
  starEmpty: '#E7D8C9',
  danger: '#FF5252',
  success: '#2ECC71'
};

/**
 * 随轮数递进的阶段主题视觉配色（越往后画风越炫、机关越怪！）
 */
export const TIERS = [
  {
    minRound: 1,
    name: '晨光热身',
    shellColor: '#FF6B6B',
    shellDark: '#D94C4C',
    bellColor: '#FFD166',
    bgTint: '#FFF4E6'
  },
  {
    minRound: 3,
    name: '调皮初现',
    shellColor: '#5AA9FF',
    shellDark: '#367FD1',
    bellColor: '#FFE066',
    bgTint: '#EEF6FF'
  },
  {
    minRound: 6,
    name: '怪招来袭',
    shellColor: '#FF9E44',
    shellDark: '#D9761F',
    bellColor: '#4ECDC4',
    bgTint: '#FFF2E5'
  },
  {
    minRound: 11,
    name: '混乱派对',
    shellColor: '#9B82FF',
    shellDark: '#7256DE',
    bellColor: '#FFD166',
    bgTint: '#F4F0FF'
  },
  {
    minRound: 18,
    name: '时空裂缝',
    shellColor: '#FF5D8F',
    shellDark: '#D43769',
    bellColor: '#FFD166',
    bgTint: '#FFF0F5'
  }
];
