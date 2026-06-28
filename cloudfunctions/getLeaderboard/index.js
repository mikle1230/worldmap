// cloudfunctions/getLeaderboard/index.js
// 排行榜 — 支持总榜/大洲榜/国家榜/省榜/城市榜/景点榜
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event) => {
  const { type = 'global', region = '' } = event
  const wxContext = cloud.getWXContext()
  const myOpenid = wxContext.OPENID

  try {
    // ─── 景点榜：按景点打卡人数排名 ───────
    if (type === 'landmark') {
      return await getLandmarkRanking(myOpenid)
    }

    // ─── 用户排名榜 ──────────────────────
    const MAX_BATCH = 100
    const countRes = await db.collection('checkins').count()
    const total = countRes.total
    let allCheckins = []

    for (let i = 0; i < total; i += MAX_BATCH) {
      const res = await db.collection('checkins').skip(i).limit(MAX_BATCH).get()
      allCheckins = allCheckins.concat(res.data)
    }

    // 只统计 GPS 打卡（手动不计入排行）
    allCheckins = allCheckins.filter(c => c.type === 'gps')

    // 按条件筛选
    let filtered = allCheckins
    if (region) {
      switch (type) {
        case 'continent':
          filtered = allCheckins.filter(c => c.continent === region)
          break
        case 'country':
          filtered = allCheckins.filter(c => c.country === region)
          break
        case 'province':
          filtered = allCheckins.filter(c => c.province === region)
          break
        case 'city':
          filtered = allCheckins.filter(c => c.city === region)
          break
      }
    }

    // 按用户 + 景点去重
    const seen = new Set()
    const userCounts = {}
    filtered.forEach(c => {
      const key = `${c._openid}:${c.landmarkId}`
      if (seen.has(key)) return
      seen.add(key)
      userCounts[c._openid] = (userCounts[c._openid] || 0) + 1
    })

    // 排序取前 100
    const sorted = Object.entries(userCounts)
      .map(([openid, count]) => ({ openid, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 100)

    const list = sorted.map((item, i) => ({
      openid: item.openid,
      count: item.count,
      rank: i + 1,
    }))

    const myRank = list.findIndex(item => item.openid === myOpenid)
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

/** 景点榜：按打卡人数排序 */
async function getLandmarkRanking(myOpenid) {
  try {
    // 用链式 aggregate API
    const result = await db.collection('checkins')
      .aggregate()
      .match({ type: 'gps' })
      .group({
        _id: '$landmarkId',
        landmarkName: db.command.aggregate.first('$landmarkName'),
        country: db.command.aggregate.first('$country'),
        count: db.command.aggregate.sum(1),
      })
      .sort({ count: -1 })
      .limit(100)
      .end()

    const list = (result.list || []).map((item, i) => ({
      landmarkId: item._id,
      name: item.landmarkName || '',
      country: item.country || '',
      count: item.count || 0,
      rank: i + 1,
    }))

    return {
      success: true,
      data: {
        list,
        myRank: -1,
        myCount: 0,
        total: list.length,
        type: 'landmark',
        region: '',
      },
    }
  } catch (err) {
    console.error('getLandmarkRanking 异常:', err)
    return { success: false, data: { list: [], myRank: -1, myCount: 0 } }
  }
}
