// map.js — 世界名胜打卡主地图逻辑
const app = getApp();
const db = wx.cloud.database();
const _ = db.command;

Page({
  data: {
    amapKey: '',
    center: {
      latitude: 30.0,
      longitude: 104.0
    },
    scale: 3,
    markers: [],
    // 当前选中的名胜
    selectedLandmark: null,
    // 统计
    totalLandmarks: 0,
    checkedCount: 0
  },

  onLoad() {
    this.setData({ amapKey: app.globalData.amapKey });
    this.initMapCenter();
    this.loadLandmarks();
  },

  onShow() {
    // 每次显示时刷新打卡状态
    if (this.data.totalLandmarks > 0) {
      this.refreshCheckInStatus();
    }
  },

  /** 获取当前位置作为地图中心 */
  initMapCenter() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.setData({
          center: {
            latitude: res.latitude,
            longitude: res.longitude
          },
          scale: 12
        });
        app.globalData.locationAuthorized = true;
      },
      fail: () => {
        console.log('用户拒绝或未授权位置，使用默认中心');
      }
    });
  },

  /** 从云数据库加载名胜列表并渲染标记 */
  async loadLandmarks() {
    wx.showLoading({ title: '加载名胜中…' });
    try {
      const MAX_LIMIT = 100;
      const countResult = await db.collection('landmarks').count();
      const total = countResult.total;

      if (total === 0) {
        wx.hideLoading();
        wx.showToast({ title: '暂无数据', icon: 'none' });
        return;
      }

      // 分批拉取
      const batchTimes = Math.ceil(total / MAX_LIMIT);
      const tasks = [];
      for (let i = 0; i < batchTimes; i++) {
        tasks.push(
          db.collection('landmarks')
            .skip(i * MAX_LIMIT)
            .limit(MAX_LIMIT)
            .get()
        );
      }
      const results = await Promise.all(tasks);

      let landmarks = [];
      results.forEach((res) => {
        landmarks = landmarks.concat(res.data);
      });

      // 缓存到全局
      app.globalData.landmarks = landmarks;

      // 生成地图 markers
      const markers = landmarks.map((lm) => ({
        id: Number(lm._id) || lm.index,
        latitude: lm.location.latitude,
        longitude: lm.location.longitude,
        iconPath: lm.iconPath || '/images/marker-landmark.png',
        width: 36,
        height: 44,
        callout: {
          content: lm.name,
          fontSize: 12,
          color: '#333',
          bgColor: '#fff',
          borderRadius: 8,
          padding: 6,
          display: 'BYCLICK'
        },
        label: {
          content: lm.label || lm.name,
          fontSize: 11,
          color: '#1AAD19',
          anchorX: -10,
          anchorY: -30
        },
        // 自定义属性
        landmarkId: lm._id
      }));

      this.setData({
        markers,
        totalLandmarks: landmarks.length
      });

      await this.refreshCheckInStatus();
    } catch (err) {
      console.error('加载名胜失败:', err);
      wx.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },

  /** 刷新用户的打卡状态 */
  async refreshCheckInStatus() {
    try {
      // 调用云函数获取用户已打卡列表
      const res = await wx.cloud.callFunction({
        name: 'getBadges',
        data: {}
      });

      const checkedIds = res.result?.data || [];
      const checkedSet = new Set(checkedIds);
      app.globalData.checkedInLandmarks = checkedSet;

      // 更新 markers 中已打卡的图标
      const landmarks = app.globalData.landmarks;
      const newMarkers = this.data.markers.map((marker) => {
        const isChecked = checkedSet.has(String(marker.landmarkId));
        return {
          ...marker,
          iconPath: isChecked ? '/images/marker-checked.png' : '/images/marker-landmark.png'
        };
      });

      this.setData({
        markers: newMarkers,
        checkedCount: checkedIds.length
      });
    } catch (err) {
      console.error('获取打卡状态失败:', err);
    }
  },

  /** 点击地图标记 → 展示名胜详情卡片 */
  onMarkerTap(e) {
    const markerId = e.detail.markerId;
    const landmark = app.globalData.landmarks.find(
      (lm) => Number(lm._id) === markerId
    );

    if (!landmark) return;

    // 判断是否已打卡
    const checkedIn = app.globalData.checkedInLandmarks.has(String(landmark._id));

    this.setData({
      selectedLandmark: {
        ...landmark,
        checkedIn
      }
    });
  },

  /** 点击地图空白区域 → 关闭卡片 */
  onMapTap() {
    this.closeCard();
  },

  /** 关闭名胜卡片 */
  closeCard() {
    this.setData({ selectedLandmark: null });
  },

  /** 地图区域变化事件 */
  onRegionChange(e) {
    // 可用于按视野范围加载名胜（性能优化）
    if (e.type === 'end') {
      // const { center, scale } = e.detail;
    }
  },

  /** 执行打卡 */
  async doCheckIn(e) {
    const landmarkId = e.currentTarget.dataset.id;

    wx.showLoading({ title: '打卡中…' });
    try {
      const res = await wx.cloud.callFunction({
        name: 'checkIn',
        data: { landmarkId }
      });

      if (res.result && res.result.success) {
        // 更新本地状态
        app.globalData.checkedInLandmarks.add(String(landmarkId));

        this.setData({
          'selectedLandmark.checkedIn': true,
          checkedCount: this.data.checkedCount + 1
        });

        // 刷新 markers
        await this.refreshCheckInStatus();

        wx.showToast({ title: '打卡成功！🎉', icon: 'success' });
      } else {
        wx.showToast({ title: res.result?.message || '打卡失败', icon: 'none' });
      }
    } catch (err) {
      console.error('打卡失败:', err);
      wx.showToast({ title: '网络异常，请重试', icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },

  /** 导航至名胜 */
  navigateToLandmark() {
    const { selectedLandmark } = this.data;
    if (!selectedLandmark) return;

    wx.openLocation({
      latitude: selectedLandmark.location.latitude,
      longitude: selectedLandmark.location.longitude,
      name: selectedLandmark.name,
      address: `${selectedLandmark.country} · ${selectedLandmark.city}`,
      scale: 16
    });
  },

  /** 回到当前定位 */
  moveToCurrentLocation() {
    const mapCtx = wx.createMapContext('landmarkMap');
    mapCtx.moveToLocation({});
  }
});
