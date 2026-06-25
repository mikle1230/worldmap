// cloudfunctions/checkIn/index.js
// 世界名胜打卡 — 记录用户在某名胜的签到
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;

  const { landmarkId } = event;

  // ─── 参数校验 ───────────────────────────
  if (!landmarkId) {
    return { success: false, message: '缺少名胜ID' };
  }

  if (!openid) {
    return { success: false, message: '用户身份获取失败' };
  }

  try {
    // ─── 1. 校验名胜是否存在 ─────────────────
    const landmarkRes = await db.collection('landmarks').doc(landmarkId).get();
    if (!landmarkRes.data) {
      return { success: false, message: '名胜不存在' };
    }

    // ─── 2. 查重：是否已经打卡 ───────────────
    const existRes = await db.collection('checkins')
      .where({
        _openid: openid,
        landmarkId: landmarkId
      })
      .count();

    if (existRes.total > 0) {
      return { success: false, message: '你已经在这里打过卡了' };
    }

    // ─── 3. 写入打卡记录 ─────────────────────
    const now = Date.now();
    const checkInResult = await db.collection('checkins').add({
      data: {
        _openid: openid,
        landmarkId: landmarkId,
        landmarkName: landmarkRes.data.name,
        country: landmarkRes.data.country,
        city: landmarkRes.data.city,
        location: landmarkRes.data.location,
        checkInTime: now,
        createdAt: now
      }
    });

    // ─── 4. 更新用户统计（可选） ──────────────
    await db.collection('userStats')
      .where({ _openid: openid })
      .update({
        data: {
          totalCheckIns: _.inc(1),
          lastCheckInTime: now,
          updatedAt: now
        }
      })
      .catch(() => {
        // 若记录不存在则创建
        return db.collection('userStats').add({
          data: {
            _openid: openid,
            totalCheckIns: 1,
            lastCheckInTime: now,
            createdAt: now,
            updatedAt: now
          }
        });
      });

    // ─── 5. 更新名胜本身的打卡计数 ────────────
    await db.collection('landmarks').doc(landmarkId).update({
      data: {
        checkInCount: _.inc(1)
      }
    });

    return {
      success: true,
      data: {
        checkInId: checkInResult._id,
        landmarkId: landmarkId,
        checkInTime: now
      }
    };
  } catch (err) {
    console.error('checkIn 云函数异常:', err);
    return { success: false, message: '服务器异常，请稍后重试', error: err.message };
  }
};
