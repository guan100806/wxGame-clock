/**
 * 《停准这一秒》无尽积分版全局配置与常量定义
 * 所有时间判定均以“百分秒（cs，1 cs = 0.01 秒 = 10 毫秒）”为整数单位，避免浮点误差。
 */

export const GAME_INFO = {
  name: '停准这一秒',
  subtitle: '手速与节奏大挑战 · 停准拿 100 分！',
  version: '1.0.2',
  appId: 'wxd81d21a36ed0b6d0'
};

export const CLOUD_SCORE_KEY = 'diandian_best_score';

/**
 * 微信流量主广告配置
 * 开通流量主后：
 * 1. 将 rewardedVideoAdUnitId / bannerAdUnitId 替换为微信后台申请的真实广告位 ID
 * 2. 将 enableRealAds 改为 true
 */
export const AD_CONFIG = {
  enableRealAds: false,
  enableSimAdInPreview: false, // V1.0 过审干净模式：默认关闭模拟广告，走免费补给/免费复活；填写真实 adUnitId 并将 enableRealAds 设为 true 即切换微信流量主广告
  rewardedVideoAdUnitId: '',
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
 * 新手初始赠送道具（跨局持久保留）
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
  maxRevivesPerRun: 1,           // 每局限 1 次复活继续冲分
  slowFactor: 0.5                // 蜗牛慢放倍率
};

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
