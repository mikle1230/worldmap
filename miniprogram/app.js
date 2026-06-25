// app.js
App({
  onLaunch() {
    // 初始化云开发
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力');
      return;
    }
    wx.cloud.init({
      env: 'your-cloud-env-id', // 替换为你的云环境ID
      traceUser: true
    });

    this.checkLocationAuth();
    this.loadGlobalData();
  },

  /** 检查位置授权状态 */
  checkLocationAuth() {
    wx.getSetting({
      success: (res) => {
        const auth = res.authSetting['scope.userLocation'];
        this.globalData.locationAuthorized = auth !== false; // undefined 或 true 都视为已授权
      }
    });
  },

  /** 加载全局数据（用户openid等） */
  async loadGlobalData() {
    try {
      const db = wx.cloud.database();
      // 预留：可在此获取用户信息、签到记录等全局数据
    } catch (err) {
      console.error('全局数据加载失败:', err);
    }
  },

  globalData: {
    userInfo: null,
    openid: '',
    locationAuthorized: false,
    // 世界名胜数据缓存
    landmarks: [],
    // 用户已打卡名胜ID集合
    checkedInLandmarks: new Set(),
    // 高德地图Key（请在控制台申请）
    amapKey: 'your-amap-key-here'
  }
});
