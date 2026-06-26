// rank.js — 排行榜页面
const app = getApp()

Page({
  data: {
    currentType: 'global',
    rankList: [],
    myRank: -1,
    myCount: 0,
    loading: true,
  },

  onLoad() {
    this.loadRankings()
  },

  onShow() {
    // 每次显示刷新
    if (!this.data.loading) {
      this.loadRankings()
    }
  },

  /** 切换榜单类型 */
  switchType(e) {
    const type = e.currentTarget.dataset.type
    if (type === this.data.currentType) return

    this.setData({ currentType: type, loading: true })
    this.loadRankings()
  },

  /** 加载排行榜数据 */
  async loadRankings() {
    const { currentType } = this.data

    try {
      const res = await wx.cloud.callFunction({
        name: 'getLeaderboard',
        data: { type: currentType },
      })

      if (res.result.success) {
        const list = res.result.data.list || []
        const myRank = res.result.data.myRank || -1
        const myCount = res.result.data.myCount || 0

        // 模拟用户昵称（后续接入用户系统后替换）
        const enriched = list.map((item) => ({
          ...item,
          nickName: item.openid === app.globalData.openid
            ? (app.globalData.userInfo?.nickName || '我')
            : `旅行者${item.openid.slice(-4)}`,
          detail: `已打卡 ${item.count} 处名胜`,
        }))

        this.setData({
          rankList: enriched,
          myRank: enriched.find((item) => item.openid === app.globalData.openid)
            ?.rank || myRank,
          myCount,
          loading: false,
        })
      } else {
        this.setData({ loading: false })
        wx.showToast({ title: '加载失败', icon: 'none' })
      }
    } catch (err) {
      console.error('加载排行榜失败:', err)
      this.setData({ loading: false })
      wx.showToast({ title: '网络异常', icon: 'none' })
    }
  },

  /** 滚动到我的排名（预留） */
  scrollToMyRank() {
    // 后续可实现滚动到列表中自己的位置
  },
})
