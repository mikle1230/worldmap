// cloudfunctions/getLeaderboard/index.js
// 世界名胜打卡 — 排行榜（实时聚合，后续改为预计算快照）
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event) => {
  const { type = 'global', region = '' } = event
  const wxContext = cloud.getWXContext()
  const myOpenid = wxContext.OPENID

  try {
    // ─── 1. 获取所有打卡记录 ────────────
    // （MVP 阶段数据量不大，直接拉取；后续改为预计算快照）
    const MAX_BATCH = 100
    const countRes = await db.collection('checkins').count()
    const total = countRes.total
    let allCheckins = []

    for (let i = 0; i < total; i += MAX_BATCH) {
      const res = await db.collection('checkins')
        .skip(i)
        .limit(MAX_BATCH)
        .get()
      allCheckins = allCheckins.concat(res.data)
    }

    // ─── 2. 按条件筛选 ──────────────────
    let filtered = allCheckins
    if (type !== 'global' && region) {
      filtered = allCheckins.filter((c) => c[type] === region)
    }

    // ─── 3. 按用户 + 景点去重，统计 ─────
    const seen = new Set()
    const userCounts = {}

    filtered.forEach((c) => {
      const key = `${c._openid}:${c.landmarkId}`
      if (seen.has(key)) return
      seen.add(key)
      userCounts[c._openid] = (userCounts[c._openid] || 0) + 1
    })

    // ─── 4. 排序 ─────────────────────────
    const sorted = Object.entries(userCounts)
      .map(([openid, count]) => ({ openid, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 100)

    const list = sorted.map((item, i) => ({
      openid: item.openid,
      count: item.count,
      rank: i + 1,
    }))

    // ─── 5. 当前用户排名 ────────────────
    const myRank = list.findIndex((item) => item.openid === myOpenid)
    const myCount = userCounts[myOpenid] || 0

    return {
      success: true,
      data: {
        list,
        myRank: myRank >= 0 ? myRank + 1 : -1,
        myCount,
        total: list.length,
        type,
        region,
      },
    }
  } catch (err) {
    console.error('getLeaderboard 异常:', err)
    return { success: false, data: { list: [], myRank: -1, myCount: 0 } }
  }
}
