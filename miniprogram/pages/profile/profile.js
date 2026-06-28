// profile.js — 个人中心（大洲分区徽章版）
const app = getApp()

Page({
  data: {
    // 用户信息
    isLoggedIn: false,
    avatarUrl: '',
    nickName: '',

    // 统计
    checkedCount: 0,
    totalBadges: 0,
    progressPercent: 0,

    // 大洲分区
    continents: [],
    expandedMap: {}, // { '亚洲': true, '欧洲': false, ... }

    loading: true,
  },

  onLoad() {
    this.loadUserInfo()
    this.loadBadges()
  },

  onShow() {
    this.loadUserInfo()
  },

  loadUserInfo() {
    const isLoggedIn = app.globalData.isLoggedIn
    const userInfo = app.globalData.userInfo
    this.setData({
      isLoggedIn,
      avatarUrl: userInfo?.avatarUrl || '',
      nickName: userInfo?.nickName || (isLoggedIn ? this.getDefaultName() : ''),
    })
  },

  onLoginTap() {
    if (this.data.isLoggedIn) { wx.showToast({ title: '已登录', icon: 'success' }); return }
    this.setData({ isLoggedIn: true, nickName: this.getDefaultName() })
    wx.showToast({ title: '欢迎旅行者！', icon: 'none' })
  },

  getDefaultName() {
    const openid = app.globalData.openid
    return openid ? `旅行者${openid.slice(-4)}` : '旅行者'
  },

  /** 加载徽章 */
  async loadBadges() {
    this.setData({ loading: true })
    try {
      const res = await wx.cloud.callFunction({ name: 'getTopBadges', data: {} })
      if (!res.result?.success) throw new Error('加载失败')

      const { continents, checkedCount, totalBadges, progressPercent } = res.result.data

      // 默认收起已满的洲
      const expandedMap = {}
      continents.forEach(c => {
        expandedMap[c.key] = c.done < c.total // 没集满的默认展开
      })

      this.setData({
        continents,
        checkedCount,
        totalBadges,
        progressPercent,
        expandedMap,
        loading: false,
      })
    } catch (err) {
      console.error(err)
      wx.showToast({ title: '加载失败', icon: 'none' })
      this.setData({ loading: false })
    }
  },

  /** 切换大洲展开/收起 */
  toggleContinent(e) {
    const key = e.currentTarget.dataset.key
    const map = { ...this.data.expandedMap }
    map[key] = !map[key]
    this.setData({ expandedMap: map })
  },

  /** 点击徽章 */
  onBadgeTap(e) {
    const badge = e.currentTarget.dataset.badge
    if (!badge.checkedIn) {
      wx.showToast({ title: '还未解锁 ✈️', icon: 'none' })
      return
    }
    wx.showModal({
      title: badge.emoji + ' ' + badge.name,
      content: badge.checkInTime ? `📅 ${this.formatTime(badge.checkInTime)}` : '已解锁',
      showCancel: false,
      confirmText: '知道了',
      confirmColor: '#3B82F6',
    })
  },

  onSharePoster() {
    if (this.data.checkedCount === 0) { wx.showToast({ title: '还没有打卡记录', icon: 'none' }); return }
    wx.showToast({ title: '海报功能开发中…', icon: 'none' })
  },

  onViewMap() {
    wx.switchTab({ url: '/pages/map/map' })
  },

  formatTime(ts) {
    if (!ts) return ''
    const d = new Date(ts)
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
  },
})
