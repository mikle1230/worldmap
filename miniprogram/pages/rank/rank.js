// rank.js — 排行榜（6种维度，精品设计版）
const app = getApp()
const db = wx.cloud.database()

const TABS_ROW1 = [
  { key: 'global',    label: '🌐 总榜' },
  { key: 'continent', label: '🌍 大洲' },
  { key: 'country',   label: '🏳️ 国家' },
]
const TABS_ROW2 = [
  { key: 'province',  label: '🗺️ 省份' },
  { key: 'city',      label: '🏙️ 城市' },
  { key: 'landmark',  label: '🏛️ 景点' },
]

Page({
  data: {
    tabsRow1: TABS_ROW1,
    tabsRow2: TABS_ROW2,
    currentType: 'global',
    region: '',
    rankList: [],
    top3: [],
    myRank: -1,
    myCount: 0,
    loading: true,
    isLoggedIn: false,
    myNickName: '',
    isLandmarkRank: false,

    // 区域选择
    showRegionPicker: false,
    regionOptions: [],
    regionLabel: '选择区域',
    regionSearch: '',
    regionSearchResult: [],
  },

  onLoad() {
    this.loadRankings()
  },

  onShow() {
    this.setData({
      isLoggedIn: app.globalData.isLoggedIn,
      myNickName: app.globalData.userInfo?.nickName || '',
    })
  },

  /** 切换榜单 */
  switchType(e) {
    const type = e.currentTarget.dataset.type
    if (type === this.data.currentType) return

    const needsRegion = ['continent', 'country', 'province', 'city'].includes(type)

    this.setData({
      currentType: type,
      region: '',
      isLandmarkRank: type === 'landmark',
      top3: [],
      rankList: [],
      loading: true,
    })

    if (needsRegion) {
      this.loadRegionOptions(type)
    } else {
      this.loadRankings()
    }
  },

  /** 加载区域选项 */
  async loadRegionOptions(type) {
    wx.showLoading({ title: '加载中…' })
    try {
      const field = { continent: 'continent', country: 'country', province: 'province', city: 'city' }[type]

      // 从 landmarks 获取不重复区域
      const res = await wx.cloud.callFunction({ name: 'getLandmarks', data: { page: 1, pageSize: 500 } })
      const allLm = res.result?.data?.list || []
      const regionSet = new Set()
      allLm.forEach(lm => { if (lm[field]) regionSet.add(lm[field]) })
      const options = [...regionSet].sort()

      this.setData({
        regionOptions: options,
        regionSearchResult: options,
        showRegionPicker: true,
        regionLabel: `选择${['总榜','大洲','国家','省份','城市','景点'][['global','continent','country','province','city','landmark'].indexOf(type)]}`,
        regionSearch: '',
        loading: false,
      })
    } catch (err) {
      console.error(err)
      this.setData({ loading: false })
      wx.showToast({ title: '加载失败', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },

  onRegionSearch(e) {
    const val = e.detail.value
    const all = this.data.regionOptions
    this.setData({
      regionSearch: val,
      regionSearchResult: val ? all.filter(r => r.includes(val)) : all,
    })
  },

  onSelectRegion(e) {
    this.setData({ region: e.currentTarget.dataset.region, showRegionPicker: false, loading: true, top3: [], rankList: [] })
    this.loadRankings()
  },

  closeRegionPicker() {
    this.setData({ showRegionPicker: false })
  },

  /** 加载排行榜 */
  async loadRankings() {
    const { currentType, region } = this.data
    const myOpenid = app.globalData.openid

    try {
      const res = await wx.cloud.callFunction({
        name: 'getLeaderboard',
        data: { type: currentType, region },
      })

      if (!res.result?.success) {
        this.setData({ loading: false })
        return
      }

      const list = res.result.data.list || []
      const myRank = res.result.data.myRank || -1
      const myCount = res.result.data.myCount || 0

      let enriched
      if (currentType === 'landmark') {
        enriched = list.map(item => ({
          ...item, isMe: false,
          nickName: item.name,
          detail: `${item.country || '全球'} · ${item.count} 人打卡`,
        }))
      } else {
        enriched = list.map(item => {
          const isMe = item.openid === myOpenid
          return {
            ...item, isMe,
            nickName: isMe ? (app.globalData.userInfo?.nickName || '我') : `旅行者${item.openid.slice(-4)}`,
            detail: `已打卡 ${item.count} 处`,
          }
        })
      }

      this.setData({
        top3: enriched.slice(0, 3),
        rankList: enriched.slice(3),
        myRank: enriched.find(item => item.openid === myOpenid)?.rank || myRank,
        myCount,
        isLoggedIn: app.globalData.isLoggedIn,
        loading: false,
      })
    } catch (err) {
      console.error(err)
      this.setData({ loading: false })
      wx.showToast({ title: '网络异常', icon: 'none' })
    }
  },
})
