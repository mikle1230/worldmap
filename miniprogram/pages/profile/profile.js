// profile.js — 个人中心 / 打卡徽章
const app = getApp();
const db = wx.cloud.database();

Page({
  data: {
    avatarUrl: '',
    nickName: '',
    checkedCount: 0,
    totalBadges: 0,
    progressPercent: 0,
    badgeList: []
  },

  onLoad() {
    this.loadBadges();
  },

  onShow() {
    // 每次显示时刷新数据
    this.loadBadges();
  },

  /** 加载徽章列表 */
  async loadBadges() {
    wx.showLoading({ title: '加载中…' });
    try {
      // 1. 获取所有名胜（作为徽章全集）
      const countResult = await db.collection('landmarks').count();
      const allResult = await db.collection('landmarks').get();
      const allLandmarks = allResult.data;

      // 2. 获取用户打卡记录
      const checkRes = await wx.cloud.callFunction({
        name: 'getBadges',
        data: {}
      });

      const checkedIds = checkRes.result?.data || [];
      const checkedDetails = checkRes.result?.detail || [];
      const checkedMap = {};
      checkedIds.forEach((id) => {
        const detail = checkedDetails.find((d) => d.landmarkId === id);
        checkedMap[id] = {
          checkedIn: true,
          checkInTime: detail?.checkInTime || '',
        };
      });

      // 3. 合并生成徽章列表
      const badgeList = allLandmarks.map((lm) => {
        const checkInfo = checkedMap[lm._id];
        return {
          _id: lm._id,
          name: lm.name,
          badgeIcon: lm.badgeIcon || '/images/badge-default.png',
          thumbnail: lm.thumbnail,
          country: lm.country,
          city: lm.city,
          checkedIn: !!checkInfo,
          checkInTime: checkInfo ? this.formatTime(checkInfo.checkInTime) : ''
        };
      });

      const checkedCount = badgeList.filter((b) => b.checkedIn).length;
      const totalBadges = badgeList.length;
      const progressPercent = totalBadges > 0
        ? Math.round((checkedCount / totalBadges) * 100)
        : 0;

      this.setData({
        badgeList,
        checkedCount,
        totalBadges,
        progressPercent
      });
    } catch (err) {
      console.error('加载徽章失败:', err);
      wx.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },

  /** 点击徽章 → 查看详情 */
  onBadgeTap(e) {
    const badge = e.currentTarget.dataset.badge;
    if (!badge.checkedIn) {
      wx.showToast({ title: '还未解锁，快去打卡吧', icon: 'none' });
      return;
    }
    wx.showModal({
      title: badge.name,
      content: `${badge.country} · ${badge.city}\n打卡时间：${badge.checkInTime}`,
      showCancel: false,
      confirmText: '知道了'
    });
  },

  /** 格式化时间 */
  formatTime(timestamp) {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
});
