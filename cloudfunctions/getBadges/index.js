// cloudfunctions/getBadges/index.js
// 获取当前用户已打卡的名胜列表（徽章数据）
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  if (!openid) {
    return { success: false, data: [], message: '未登录' };
  }

  try {
    const page = event.page || 1;
    const pageSize = event.pageSize || 200;

    // 查询该用户所有打卡记录
    const result = await db.collection('checkins')
      .where({ _openid: openid })
      .orderBy('checkInTime', 'desc')
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .get();

    // 提取 landmarkId 列表
    const checkedIds = result.data.map((item) => item.landmarkId);

    // 同时返回详细信息
    return {
      success: true,
      data: checkedIds,
      detail: result.data,
      total: result.data.length
    };
  } catch (err) {
    console.error('getBadges 云函数异常:', err);
    return { success: false, data: [], message: err.message };
  }
};
