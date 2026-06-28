// cloudfunctions/login/index.js
// 用户登录 — 获取 openid，初始化/查询用户数据
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  if (!openid) {
    return { success: false, message: '获取用户身份失败' }
  }

  try {
    // ─── 1. 查询用户是否存在 ─────────────────
    let userRes = await db.collection('users')
      .where({ _openid: openid })
      .limit(1)
      .get()

    let isNewUser = false
    let user = userRes.data[0]

    if (!user) {
      // ─── 2. 新用户 → 创建记录 ─────────────
      isNewUser = true
      const now = Date.now()
      const newUser = {
        _openid: openid,
        nickName: '',
        avatarUrl: '',
        createdTime: now,
        lastLoginTime: now,
        updatedAt: now,
      }

      const addRes = await db.collection('users').add({ data: newUser })
      user = { ...newUser, _id: addRes._id }
    } else {
      // ─── 3. 老用户 → 更新登录时间 ─────────
      await db.collection('users').doc(user._id).update({
        data: { lastLoginTime: Date.now() }
      })
    }

    return {
      success: true,
      data: {
        openid: openid,
        isNewUser,
        nickName: user.nickName || '',
        avatarUrl: user.avatarUrl || '',
        createdAt: user.createdTime || user.createdAt,
      }
    }
  } catch (err) {
    console.error('login 云函数异常:', err)
    return { success: false, message: '服务器异常' }
  }
}
