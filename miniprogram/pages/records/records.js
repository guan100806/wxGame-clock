const { AD_CONFIG } = require('../../utils/config.js');
const storage = require('../../utils/storage.js');
const ads = require('../../utils/ads.js');
const cloud = require('../../utils/cloud.js');

Page({
  data: {
    activeTab: 'friends', // 'friends' | 'global' | 'mine'
    loading: false,
    cloudNotice: '',
    rankList: [],
    friendCount: 0,
    myRank: 0,

    myNickname: '',
    myAvatar: '',
    bestScore: 0,
    bestRound: 0,
    totalPerfects: 0,
    totalRuns: 0,
    history: [],

    showProfileModal: false,
    draftNickname: '',
    draftAvatar: '',
    savingProfile: false,

    showBannerAd: false,
    bannerAdUnitId: AD_CONFIG.bannerAdUnitId
  },

  onShow() {
    this._loadLocal();
    if (this.data.activeTab !== 'mine') {
      this._fetchRanks(this.data.activeTab);
    }
  },

  _loadLocal() {
    const save = storage.loadSave();
    this.setData({
      myNickname: save.nickname || '',
      myAvatar: save.avatarUrl || '',
      bestScore: save.bestScore || 0,
      bestRound: save.bestRound || 0,
      totalPerfects: save.totalPerfects || 0,
      totalRuns: save.totalRuns || 0,
      history: save.history || [],
      showBannerAd: ads.isRealBannerEnabled(),
      bannerAdUnitId: AD_CONFIG.bannerAdUnitId
    });
  },

  async _fetchRanks(tab) {
    this.setData({ loading: true, cloudNotice: '' });
    // 先把本地最高分同步上云，避免首次切榜分数不同步
    await cloud.syncUser();
    const res = await cloud.getRanks(tab);

    if (!res || !res.ok) {
      this.setData({
        loading: false,
        cloudNotice: (res && res.message) || '请先在微信开发者工具开通云开发并部署 rankService 云函数',
        rankList: []
      });
      return;
    }

    const profile = res.profile || {};
    this.setData({
      loading: false,
      cloudNotice: '',
      rankList: res.list || [],
      friendCount: res.friendCount || 0,
      myRank: res.myRank || 0,
      myNickname: profile.nickname || this.data.myNickname,
      myAvatar: profile.avatarUrl || this.data.myAvatar
    });
  },

  onSwitchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (!tab || tab === this.data.activeTab) return;
    this.setData({ activeTab: tab });
    if (tab !== 'mine') {
      this._fetchRanks(tab);
    }
  },

  onRefreshRank() {
    if (this.data.activeTab !== 'mine') {
      this._fetchRanks(this.data.activeTab);
    }
  },

  onOpenProfileModal() {
    this.setData({
      showProfileModal: true,
      draftNickname: this.data.myNickname,
      draftAvatar: this.data.myAvatar
    });
  },

  onCloseProfileModal() {
    this.setData({ showProfileModal: false });
  },

  onChooseAvatar(e) {
    const avatarUrl = e.detail && e.detail.avatarUrl;
    if (avatarUrl) {
      this.setData({ draftAvatar: avatarUrl });
    }
  },

  onNicknameInput(e) {
    this.setData({ draftNickname: e.detail.value });
  },

  onNicknameBlur(e) {
    if (e.detail && typeof e.detail.value === 'string') {
      this.setData({ draftNickname: e.detail.value });
    }
  },

  async onSaveProfile() {
    const nick = String(this.data.draftNickname || '').trim();
    if (!nick) {
      wx.showToast({ title: '请先输入昵称哦', icon: 'none' });
      return;
    }
    this.setData({ savingProfile: true });
    const res = await cloud.uploadAvatarAndSaveProfile(nick, this.data.draftAvatar);
    this.setData({ savingProfile: false });

    if (!res || !res.ok) {
      wx.showToast({ title: (res && res.message) || '保存失败，请确认云函数已部署', icon: 'none', duration: 2200 });
      return;
    }

    const p = res.profile || {};
    this.setData({
      showProfileModal: false,
      myNickname: p.nickname || nick,
      myAvatar: p.avatarUrl || this.data.draftAvatar
    });
    wx.showToast({ title: '头像与昵称已更新！', icon: 'success' });
    if (this.data.activeTab !== 'mine') {
      this._fetchRanks(this.data.activeTab);
    }
  },

  onShareAppMessage() {
    const openid = cloud.getCachedOpenId();
    const query = openid ? `?inviter=${encodeURIComponent(openid)}` : '';
    return {
      title: this.data.bestScore > 0
        ? `我在《停准这一秒》拿到 ${this.data.bestScore} 分！点开和我加入好友排行榜一较高下！`
        : '精准停在 0.00 秒拿 100 分！点开和我一起进好友排行榜 PK！',
      path: `/pages/index/index${query}`
    };
  }
});
