// cloudfunctions/getTopBadges/index.js
// 获取世界前100知名景点徽章 + 按大洲分组
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

const CONTINENT_ORDER = ['亚洲', '欧洲', '北美洲', '南美洲', '非洲', '大洋洲']
const CONTINENT_EMOJI = { '亚洲': '🌏', '欧洲': '🌍', '北美洲': '🌎', '南美洲': '🌎', '非洲': '🌍', '大洋洲': '🌏' }

// 同 getMapMarkers 的 emoji 映射
const CATEGORY_EMOJI = {
  '宫殿城堡':'👑','古迹遗址':'🏺','公园园林':'🌳','纪念雕像':'🎭',
  '现代建筑':'🏙️','博物馆文化':'🎨','历史街区':'🏘️','自然奇观':'⛰️',
  '海滩岛屿':'🏖️','宗教场所':'⛪','寺庙佛塔':'🛕','桥梁工程':'🌉',
}
const FAMOUS_EMOJI = {
  '故宫博物院':'🏯','长城':'🧱','天坛':'⛩️','颐和园':'🌿',
  '秦始皇兵马俑':'⚔️','莫高窟':'🪷','布达拉宫':'🏔️',
  '西湖':'🌊','黄山风景名胜区':'🗻','漓江风景名胜区':'🚣',
  '九寨沟风景名胜区':'💎','丽江古城':'🏮','乐山大佛':'🙏',
  '埃菲尔铁塔':'🗼','卢浮宫':'🖼️','罗马斗兽场':'🏟️',
  '比萨斜塔':'📐','自由女神像':'🗽','富士山':'🗻',
  '泰姬陵':'🕌','吴哥窟':'🏛️','悉尼歌剧院':'🎵',
  '吉萨金字塔群':'🔺','狮身人面像':'🐱','马丘比丘':'🏔️',
  '尼亚加拉瀑布':'🌊','大峡谷国家公园':'🏜️','黄石国家公园':'🌋',
}
function getEmoji(lm) {
  if (FAMOUS_EMOJI[lm.name]) return FAMOUS_EMOJI[lm.name];
  if (lm.category && CATEGORY_EMOJI[lm.category]) return CATEGORY_EMOJI[lm.category];
  return '📍';
}

exports.main = async (event) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  try {
    // 1. 读取 top100 景点
    let topLm = []
    const topRes = await db.collection('landmarks').where({ isTop100: true }).limit(100).get()
    if (topRes.data.length >= 80) {
      topLm = topRes.data
    } else {
      const fallback = await db.collection('landmarks').orderBy('_id', 'asc').limit(100).get()
      topLm = fallback.data
    }

    // 2. 查用户打卡记录
    const checkRes = await db.collection('checkins').where({ _openid: openid }).get()
    const checkedIds = new Set()
    const checkTimes = {}
    checkRes.data.forEach(c => {
      checkedIds.add(c.landmarkId)
      if (!checkTimes[c.landmarkId]) checkTimes[c.landmarkId] = c.checkInTime
    })

    // 3. 按大洲分组
    const continentMap = {}
    topLm.forEach(lm => {
      const cont = lm.continent || '其他'
      if (!continentMap[cont]) continentMap[cont] = []
      continentMap[cont].push({
        _id: lm._id,
        name: lm.name,
        emoji: getEmoji(lm),
        continent: cont,
        checkedIn: checkedIds.has(lm._id),
        checkInTime: checkTimes[lm._id] || '',
      })
    })

    // 4. 组装分区数据
    const continents = CONTINENT_ORDER
      .filter(c => continentMap[c])
      .map(cont => {
        const badges = continentMap[cont]
        const total = badges.length
        const done = badges.filter(b => b.checkedIn).length
        return {
          key: cont,
          name: cont,
          emoji: CONTINENT_EMOJI[cont] || '🌍',
          badges,
          total,
          done,
          percent: Math.round((done / total) * 100),
        }
      })

    // 其他大洲
    const otherConts = Object.keys(continentMap).filter(c => !CONTINENT_ORDER.includes(c))
    if (otherConts.length > 0) {
      otherConts.forEach(c => {
        const badges = continentMap[c]
        const total = badges.length
        const done = badges.filter(b => b.checkedIn).length
        continents.push({
          key: c, name: c, emoji: '🌍', badges, total, done,
          percent: Math.round((done / total) * 100),
        })
      })
    }

    const totalAll = topLm.length
    const doneAll = topLm.filter(lm => checkedIds.has(lm._id)).length

    return {
      success: true,
      data: {
        continents,
        totalBadges: totalAll,
        checkedCount: doneAll,
        progressPercent: Math.round((doneAll / totalAll) * 100),
      },
    }
  } catch (err) {
    console.error('getTopBadges 异常:', err)
    return { success: false, data: { continents: [], totalBadges: 0, checkedCount: 0, progressPercent: 0 } }
  }
}
