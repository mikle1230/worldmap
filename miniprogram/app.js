// app.js — 世界名胜打卡
App({
  onLaunch() {
    // 初始化云开发
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力');
      return;
    }
    wx.cloud.init({
      env: 'cloud1-d0g072vqfacd0b17e',
      traceUser: true
    });

    this.checkLocationAuth();
    this.doLogin();
  },

  /** 检查位置授权状态 */
  checkLocationAuth() {
    wx.getSetting({
      success: (res) => {
        const auth = res.authSetting['scope.userLocation'];
        this.globalData.locationAuthorized = auth !== false;
      }
    });
  },

  /** 静默登录 → 获取 openid 并初始化用户 */
  async doLogin() {
    try {
      const res = await wx.cloud.callFunction({
        name: 'login',
        data: {}
      });

      if (res.result.success) {
        const userData = res.result.data;
        this.globalData.openid = userData.openid;
        this.globalData.isLoggedIn = true;

        // 如果已有头像昵称，存起来
        if (userData.nickName) {
          this.globalData.userInfo = {
            nickName: userData.nickName,
            avatarUrl: userData.avatarUrl,
          };
        }

        console.log('✅ 登录成功', userData.openid.slice(-4));
      } else {
        console.warn('⚠️ 登录失败:', res.result.message);
      }
    } catch (err) {
      console.error('❌ 登录异常:', err);
    }
  },

  /** 用户主动授权头像昵称（由页面触发） */
  async authorizeUserInfo(userInfo) {
    if (!userInfo || !userInfo.nickName) return;

    this.globalData.userInfo = {
      nickName: userInfo.nickName,
      avatarUrl: userInfo.avatarUrl,
    };

    // 保存到云端
    try {
      const db = wx.cloud.database();
      const res = await db.collection('users')
        .where({ _openid: this.globalData.openid })
        .limit(1)
        .get();

      if (res.data.length > 0) {
        await db.collection('users').doc(res.data[0]._id).update({
          data: {
            nickName: userInfo.nickName,
            avatarUrl: userInfo.avatarUrl,
            updatedAt: Date.now(),
          }
        });
      }
    } catch (err) {
      console.error('保存用户信息失败:', err);
    }
  },

  globalData: {
    userInfo: null,
    openid: '',
    isLoggedIn: false,
    locationAuthorized: false,
    // 世界名胜数据缓存
    landmarks: [],
    // 用户已打卡名胜ID集合
    checkedInLandmarks: new Set(),
  }
});
