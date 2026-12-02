/**
 * 《停准这一秒》标准微信小程序全局配置
 * 所有时间判定统一以百分秒（cs，1 cs = 0.01 秒）计算，避免浮点误差。
 */

/**
 * 微信云开发配置（用于实时好友榜 + 全服高手榜）
 * 在微信开发者工具顶部点「云开发」开通环境后：
 * - 如果只有一个云环境，envId 留空即可自动使用默认环境；
 * - 若有多个环境，把环境 ID（如 cloud1-xxxx）填进 envId 即可。
 */
const CLOUD_CONFIG = {
  enabled: true,
  envId: 'cloud1-d8gpphjak67402c2b'
};

const APP_INFO = {
  name: '停准这一秒',
  subtitle: '手速与节奏大挑战 · 停准拿 100 分！',
  version: '1.0.1'
};

/**
 * 微信流量主广告配置
 * 累计 UV 满 1000 开通流量主后：
 * 1. 填入真实的 rewardedVideoAdUnitId 和 bannerAdUnitId
 * 2. 将 enableRealAds 改为 true，即可自动切换真实广告变现
 */
const AD_CONFIG = {
  enableRealAds: false,
  rewardedVideoAdUnitId: '',
  bannerAdUnitId: '',
  rewardPack: {
    adjust10: 3, // ±0.10秒 校准道具
    adjust1: 5,  // ±0.01秒 精细校准道具
    slow: 2      // 0.5x 慢速练习道具
  }
};

const INITIAL_PROPS = {
  adjust10: 3,
  adjust1: 5,
  slow: 3
};

const JUDGE_CONFIG = {
  perfectCs: 0,                  // 0.00秒 -> 3星 (+100分)
  star2Cs: 10,                   // <=0.10秒 -> 2星 (+50分)
  star1Cs: 50,                   // <=0.50秒 -> 1星 (+10分)
  pointsByStars: [0, 10, 50, 100],
  failOverCs: 50,                // >0.50秒直接结束本次连续测评
  maxRevivesPerRun: 1,           // 每局最多 1 次继续/复活机会
  maxRefillsPerRun: 1,           // 每局最多 1 次领取补给大礼包机会
  slowFactor: 0.5
};

const TIERS = [
  {
    minRound: 1,
    name: '基础热身',
    shellColor: '#FF6B6B',
    shellDark: '#D94C4C',
    bellColor: '#FFD166',
    bgTint: '#FFF4E6'
  },
  {
    minRound: 3,
    name: '节奏进阶',
    shellColor: '#5AA9FF',
    shellDark: '#367FD1',
    bellColor: '#FFE066',
    bgTint: '#EEF6FF'
  },
  {
    minRound: 6,
    name: '干扰训练',
    shellColor: '#FF9E44',
    shellDark: '#D9761F',
    bellColor: '#4ECDC4',
    bgTint: '#FFF2E5'
  },
  {
    minRound: 11,
    name: '综合强化',
    shellColor: '#9B82FF',
    shellDark: '#7256DE',
    bellColor: '#FFD166',
    bgTint: '#F4F0FF'
  },
  {
    minRound: 17,
    name: '大师冲刺',
    shellColor: '#FF5D8F',
    shellDark: '#D43769',
    bellColor: '#FFD166',
    bgTint: '#FFF0F5'
  }
];

module.exports = {
  CLOUD_CONFIG,
  APP_INFO,
  AD_CONFIG,
  INITIAL_PROPS,
  JUDGE_CONFIG,
  TIERS
};
