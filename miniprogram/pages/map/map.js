// map.js — 世界名胜打卡主地图逻辑（GPS 校验 + 拍照 + 心情 + 手动标记）
const app = getApp()
const db = wx.cloud.database()
const _ = db.command

const GPS_THRESHOLD = 500 // 500m
const MAX_RETRIES = 3
const BLANK_ICON = '/images/marker-blank.png'

Page({
  data: {
    center: {
      latitude: 35.0,
      longitude: 108.0,
    },
    scale: 5,
    markers: [],
    selectedLandmark: null,
    totalLandmarks: 0,
    checkedCount: 0,

    // ─── 打卡流程状态 ─────────────────────
    showCheckinModal: false,
    checkinStep: 'start', // start | photo | mood | submitting | done | fail
    checkinLandmark: null,
    photoTempPath: '',
    photoFileId: '',
    moodText: '',
    gpsRetryCount: 0,
    gpsError: '',
    gpsDistance: -1,

    // GPS 定位缓存
    currentLatitude: 0,
    currentLongitude: 0,
    locationAuthorized: false,

    // 加载状态
    loadingError: '',
  },

  onLoad() {
    this.initMapCenter()
    this.loadLandmarks()
  },

  onShow() {
    if (this.data.totalLandmarks > 0) {
      this.refreshCheckInStatus()
    }
  },

  // ═══════════════════════════════════════════
  //  定位
  // ═══════════════════════════════════════════

  /** 获取当前位置作为地图中心 */
  initMapCenter() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.setData({
          center: {
            latitude: res.latitude,
            longitude: res.longitude,
          },
          scale: 12,
          currentLatitude: res.latitude,
          currentLongitude: res.longitude,
          locationAuthorized: true,
        })
        app.globalData.locationAuthorized = true
      },
      fail: () => {
        console.log('用户拒绝或未授权位置，使用默认中心')
      },
    })
  },

  /** 刷新 GPS 定位缓存 */
  refreshLocation() {
    return new Promise((resolve) => {
      wx.getLocation({
        type: 'gcj02',
        success: (res) => {
          this.setData({
            currentLatitude: res.latitude,
            currentLongitude: res.longitude,
            locationAuthorized: true,
          })
          app.globalData.locationAuthorized = true
          resolve({ latitude: res.latitude, longitude: res.longitude })
        },
        fail: () => {
          resolve(null)
        },
      })
    })
  },

  // ═══════════════════════════════════════════
  //  名胜加载与标记
  // ═══════════════════════════════════════════

  async loadLandmarks() {
    wx.showLoading({ title: '加载名胜中…' })
    this.setData({ loadingError: '' })
    try {
      const res = await wx.cloud.callFunction({ name: 'getMapMarkers', data: {} })

      console.log('getMapMarkers 返回:', res.result?.success, '标记数:', res.result?.data?.total)

      const markersData = res.result?.data?.markers
      if (!markersData || markersData.length === 0) {
        this.setData({ loadingError: '景点数据为空' })
        wx.showToast({ title: '暂无景点数据', icon: 'none', duration: 3000 })
        return
      }

      app.globalData.landmarks = markersData.map(m => ({
        _id: m._id, name: m.name, emoji: m.emoji,
        country: m.country, city: m.city,
        location: { latitude: m.latitude, longitude: m.longitude },
      }))

      const markers = markersData.map((m) => ({
        id: m.id, latitude: m.latitude, longitude: m.longitude,
        iconPath: BLANK_ICON, width: 48, height: 48,
        label: {
          content: m.emoji || '📍',
          fontSize: 28,
          color: '#3B82F6',
          anchorX: 0,
          anchorY: 2,
        },
        callout: { content: m.name, fontSize: 12, color: '#333',
          bgColor: '#fff', borderRadius: 8, padding: 6, display: 'BYCLICK' },
        landmarkId: m._id,
      }))

      // 异步刷新打卡状态（成功后更新 emoji 样式）
      this.refreshCheckInStatus()

      this.setData({ markers, totalLandmarks: markers.length, loadingError: '' })
      console.log('✅ 地图标记加载完成, 共', markers.length, '个')

      this.refreshCheckInStatus() // 不阻塞，失败也不影响地图
    } catch (err) {
      console.error('加载名胜失败:', err)
      this.setData({ loadingError: '连接失败: ' + (err.errMsg || err.message || '') })
      wx.showToast({ title: '加载失败', icon: 'none' })
    } finally {
      wx.hideLoading()
    }
  },

  async refreshCheckInStatus() {
    try {
      const res = await wx.cloud.callFunction({
        name: 'getBadges',
        data: {},
      })

      const checkedIds = res.result?.data || []
      const checkedSet = new Set(checkedIds)
      app.globalData.checkedInLandmarks = checkedSet

      const landmarks = app.globalData.landmarks
      if (!landmarks || landmarks.length === 0) return

      const newMarkers = this.data.markers.map((marker) => {
        const isChecked = checkedSet.has(String(marker.landmarkId))
        const landmark = landmarks[marker.id]
        return {
          ...marker,
          label: {
            content: isChecked ? '✅' : (landmark?.emoji || '📍'),
            fontSize: isChecked ? 24 : 28,
            color: isChecked ? '#10B981' : '#3B82F6',
            anchorX: 0,
            anchorY: 2,
          },
        }
      })

      this.setData({
        markers: newMarkers,
        checkedCount: checkedIds.length,
      })
    } catch (err) {
      console.error('获取打卡状态失败:', err)
    }
  },

  onMarkerTap(e) {
    const markerId = e.detail.markerId
    const landmark = app.globalData.landmarks[markerId]

    if (!landmark) return

    const checkedIn = app.globalData.checkedInLandmarks.has(String(landmark._id))

    this.setData({
      selectedLandmark: {
        ...landmark,
        checkedIn,
      },
    })
  },

  onMapTap() {
    this.closeCard()
  },

  /** 地图组件错误（开发者工具中海外图块鉴权失败是常见提示，真机不受影响） */
  onMapError(e) {
    console.warn('地图组件提示:', e.detail)
  },

  closeCard() {
    this.setData({ selectedLandmark: null })
  },

  onRegionChange(e) {
    // 预留：按视野范围加载名胜（性能优化）
  },

  // ═══════════════════════════════════════════
  //  打卡流程 — 拍照打卡
  // ═══════════════════════════════════════════

  /** 打开拍照打卡模态框 */
  async startPhotoCheckin() {
    const { selectedLandmark } = this.data
    if (!selectedLandmark || selectedLandmark.checkedIn) return

    this.setData({
      checkinLandmark: selectedLandmark,
      showCheckinModal: true,
      checkinStep: 'photo',
      photoTempPath: '',
      photoFileId: '',
      moodText: '',
      gpsRetryCount: 0,
      gpsError: '',
      gpsDistance: -1,
    })

    await this.refreshLocation()
  },

  /** 拍照或选图 */
  choosePhoto() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['camera', 'album'],
      sizeType: ['compressed'],
      success: (res) => {
        const tempPath = res.tempFiles[0].tempFilePath
        this.setData({ photoTempPath: tempPath })
      },
      fail: () => {
        wx.showToast({ title: '取消拍照', icon: 'none' })
      },
    })
  },

  /** 重拍 */
  retakePhoto() {
    this.setData({ photoTempPath: '', photoFileId: '' })
    this.choosePhoto()
  },

  /** 输入心情 */
  onMoodInput(e) {
    this.setData({ moodText: e.detail.value })
  },

  /** 提交打卡 */
  async submitCheckin() {
    const { checkinLandmark, photoTempPath, moodText } = this.data

    if (!checkinLandmark) return

    this.setData({ checkinStep: 'submitting' })

    try {
      // ─── 1. 上传照片（如果有） ──────────
      let photoFileId = ''
      if (photoTempPath) {
        const suffix = photoTempPath.match(/\.(\w+)$/)?.[1] || 'jpg'
        const cloudPath = `checkins/${checkinLandmark._id}_${Date.now()}.${suffix}`
        const uploadRes = await wx.cloud.uploadFile({
          cloudPath,
          filePath: photoTempPath,
        })
        photoFileId = uploadRes.fileID
      }

      // ─── 2. GPS 定位 ────────────────────
      const location = await this.refreshLocation()
      if (!location) {
        this.setData({
          checkinStep: 'fail',
          gpsError: '无法获取位置',
        })
        return
      }

      // ─── 3. 调用云函数 ──────────────────
      const res = await wx.cloud.callFunction({
        name: 'checkIn',
        data: {
          landmarkId: checkinLandmark._id,
          type: 'gps',
          userLatitude: location.latitude,
          userLongitude: location.longitude,
          photoUrl: photoFileId,
          mood: moodText,
        },
      })

      if (res.result.success) {
        // ─── 打卡成功 ────────────────────
        app.globalData.checkedInLandmarks.add(String(checkinLandmark._id))

        this.setData({
          checkinStep: 'done',
          'selectedLandmark.checkedIn': true,
          checkedCount: this.data.checkedCount + 1,
        })

        await this.refreshCheckInStatus()
      } else if (res.result.gpsFailed) {
        // ─── GPS 距离不足 → 重试或降级 ────
        const retryCount = this.data.gpsRetryCount + 1
        this.setData({
          gpsRetryCount: retryCount,
          gpsError: res.result.message || `距景点 ${res.result.distance}m`,
          gpsDistance: res.result.distance || -1,
        })

        if (retryCount < MAX_RETRIES) {
          this.setData({
            checkinStep: 'photo',
          })
          wx.showToast({
            title: `距离不够，再试第 ${retryCount}/${MAX_RETRIES} 次`,
            icon: 'none',
          })
          setTimeout(() => this.submitCheckin(), 1500)
        } else {
          this.setData({ checkinStep: 'fail' })
        }
      } else {
        this.setData({
          checkinStep: 'fail',
          gpsError: res.result.message || '打卡失败',
        })
      }
    } catch (err) {
      console.error('打卡失败:', err)
      this.setData({
        checkinStep: 'fail',
        gpsError: '网络异常，请重试',
      })
    }
  },

  // ═══════════════════════════════════════════
  //  打卡流程 — 手动标记
  // ═══════════════════════════════════════════

  /** 手动标记 — 弹出确认 */
  startManualCheckin() {
    const { selectedLandmark } = this.data
    if (!selectedLandmark || selectedLandmark.checkedIn) return

    wx.showModal({
      title: '手动标记',
      content: `确认在「${selectedLandmark.name}」手动打卡？\n\n手动标记不计入排行榜排名`,
      confirmText: '确认标记',
      cancelText: '取消',
      success: async (res) => {
        if (res.confirm) {
          await this.submitManualCheckin()
        }
      },
    })
  },

  /** 执行手动标记 */
  async submitManualCheckin() {
    const { selectedLandmark } = this.data
    if (!selectedLandmark) return

    wx.showLoading({ title: '标记中…' })
    try {
      const result = await wx.cloud.callFunction({
        name: 'checkIn',
        data: {
          landmarkId: selectedLandmark._id,
          type: 'manual',
        },
      })

      if (result.result.success) {
        app.globalData.checkedInLandmarks.add(String(selectedLandmark._id))

        this.setData({
          'selectedLandmark.checkedIn': true,
          checkedCount: this.data.checkedCount + 1,
        })

        await this.refreshCheckInStatus()

        wx.hideLoading()
        wx.showToast({
          title: '已手动标记（不计排名）',
          icon: 'none',
          duration: 2000,
        })
      } else if (result.result.alreadyCheckedIn) {
        wx.hideLoading()
        wx.showToast({ title: '已打卡过了', icon: 'none' })
      } else {
        wx.hideLoading()
        wx.showToast({
          title: result.result.message || '标记失败',
          icon: 'none',
        })
      }
    } catch (err) {
      wx.hideLoading()
      console.error('手动标记失败:', err)
      wx.showToast({ title: '网络异常', icon: 'none' })
    }
  },

  /** GPS 失败后降级为手动标记 */
  fallbackToManual() {
    this.closeCheckinModal()
    this.startManualCheckin()
  },

  // ═══════════════════════════════════════════
  //  打卡模态框控制
  // ═══════════════════════════════════════════

  closeCheckinModal() {
    this.setData({
      showCheckinModal: false,
      checkinStep: 'start',
      checkinLandmark: null,
      photoTempPath: '',
      photoFileId: '',
      moodText: '',
      gpsRetryCount: 0,
      gpsError: '',
      gpsDistance: -1,
    })
  },

  onCheckinDone() {
    this.closeCheckinModal()
    this.closeCard()
  },

  // ═══════════════════════════════════════════
  //  导航 & 辅助
  // ═══════════════════════════════════════════

  navigateToLandmark() {
    const { selectedLandmark } = this.data
    if (!selectedLandmark) return

    wx.openLocation({
      latitude: selectedLandmark.location.latitude,
      longitude: selectedLandmark.location.longitude,
      name: selectedLandmark.name,
      address: `${selectedLandmark.country} · ${selectedLandmark.city}`,
      scale: 16,
    })
  },

  moveToCurrentLocation() {
    const mapCtx = wx.createMapContext('landmarkMap')
    mapCtx.moveToLocation({})
  },

  /** 重试加载（加载失败后的按钮） */
  retryLoad() {
    this.loadLandmarks()
  },
})
