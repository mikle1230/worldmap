// cloudfunctions/getMapMarkers/index.js
// 轻量级地图标记数据 — 只返回坐标+名称，带坐标校验
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

// 分类 → 明亮彩色 emoji
const CATEGORY_EMOJI = {
  '宫殿城堡': '👑',
  '古迹遗址': '🏺',
  '公园园林': '🌳',
  '纪念雕像': '🎭',
  '现代建筑': '🏙️',
  '博物馆文化': '🎨',
  '历史街区': '🏘️',
  '自然奇观': '⛰️',
  '海滩岛屿': '🏖️',
  '宗教场所': '⛪',
  '寺庙佛塔': '🛕',
  '桥梁工程': '🌉',
}

// 知名景点 → 专属 emoji
const FAMOUS_EMOJI = {
  '故宫博物院': '🏯', '长城': '🧱', '天坛': '⛩️', '颐和园': '🌿',
  '秦始皇兵马俑': '⚔️', '莫高窟': '🪷', '布达拉宫': '🏔️',
  '西湖': '🌊', '苏州古典园林（拙政园）': '🎋', '黄山风景名胜区': '🗻',
  '漓江风景名胜区': '🚣', '张家界国家森林公园': '🌲', '九寨沟风景名胜区': '💎',
  '丽江古城': '🏮', '乐山大佛': '🙏', '平遥古城': '🏗️',
  '承德避暑山庄': '🌄', '鼓浪屿风景名胜区': '🎵', '龙门石窟': '🪨',
  '云冈石窟': '🪨', '庐山风景名胜区': '🏔️', '武夷山风景名胜区': '🍵',
  '大足石刻': '🗿', '峨眉山风景名胜区': '☯️',
  '埃菲尔铁塔': '🗼', '卢浮宫': '🖼️', '凡尔赛宫': '💎',
  '巴黎圣母院': '⛪', '大英博物馆': '🏛️', '伦敦塔': '🏰',
  '大本钟': '🕰️', '白金汉宫': '👑', '罗马斗兽场': '🏟️',
  '米兰大教堂': '⛪', '比萨斜塔': '📐', '威尼斯大运河': '🚤',
  '圣彼得大教堂': '⛪', '圣家堂': '🏗️', '阿尔罕布拉宫': '🏰',
  '新天鹅堡': '🏰', '勃兰登堡门': '🚪', '雅典卫城': '🏛️',
  '圣托里尼': '🌅', '桑斯安斯风车村': '🌷', '小美人鱼铜像': '🧜‍♀️',
  '富士山': '🗻', '金阁寺': '✨', '泰姬陵': '🕌',
  '吴哥窟': '🏛️', '婆罗浮屠': '🛕', '下龙湾': '🏝️',
  '圣索菲亚大教堂': '🕌', '佩特拉': '🏜️', '济州岛': '🏝️',
  '滨海湾金沙': '🌃', '巴厘岛': '🌺',
  '自由女神像': '🗽', '时代广场': '🌃', '金门大桥': '🌉',
  '好莱坞标志': '🎬', '大峡谷国家公园': '🏜️', '黄石国家公园': '🌋',
  '尼亚加拉瀑布': '🌊', '奇琴伊察': '🏛️', '特奥蒂瓦坎': '🏛️',
  '基督救世主像': '✝️', '科帕卡巴纳海滩': '🏖️', '伊瓜苏瀑布': '🌊',
  '马丘比丘': '🏔️', '纳斯卡线条': '🌀', '亚马逊雨林': '🌴',
  '乌尤尼盐沼': '🪞', '复活节岛': '🗿', '吉萨金字塔群': '🔺',
  '狮身人面像': '🐱', '好望角': '🌊', '桌山': '🗻',
  '马赛马拉国家保护区': '🦁', '塞伦盖蒂国家公园': '🦒', '乞力马扎罗山': '❄️',
  '悉尼歌剧院': '🎵', '大堡礁': '🐠', '乌鲁鲁巨岩': '🪨',
  '霍比屯': '🏡', '斐济群岛': '🌴', '卡帕多奇亚': '🎈',
  '蓝色清真寺': '🕌', '西斯廷教堂': '🎨', '卢克索神庙': '🏛️',
  '坎昆': '🏝️', '墨西哥城历史中心': '🏛️', '彩虹山': '🌈',
  '帝王谷': '🔱', '威尼斯人度假村': '🎰', '伦敦眼': '🎡',
  '哈利法塔': '🌆', '帆船酒店': '⛵', '湘西凤凰古城': '🏮',
  '青海湖': '🌊', '纳木错': '💎', '赛里木湖': '💎',
  '喀纳斯湖': '🏔️', '腾冲火山热海': '♨️',
}

function getEmoji(lm) {
  // 优先用知名景点专属 emoji
  if (FAMOUS_EMOJI[lm.name]) return FAMOUS_EMOJI[lm.name]
  // 其次按分类
  if (lm.category && CATEGORY_EMOJI[lm.category]) return CATEGORY_EMOJI[lm.category]
  // 最后默认
  return '📍'
}

exports.main = async (event) => {
  try {
    const total = await db.collection('landmarks').count()

    const BATCH = 100
    const tasks = []
    for (let i = 0; i < total.total; i += BATCH) {
      tasks.push(
        db.collection('landmarks').skip(i).limit(BATCH).get()
      )
    }
    // 并行读取
    const allResults = []
    for (let i = 0; i < tasks.length; i += 5) {
      const batch = await Promise.all(tasks.slice(i, i + 5))
      allResults.push(...batch)
    }

    const allLandmarks = []
    allResults.forEach(res => allLandmarks.push(...res.data))

    // 提取地图字段 + 校验坐标合法性
    const markers = []
    const badCoords = []

    allLandmarks.forEach((lm, index) => {
      // 优先用数字字段（latitude/longitude），不用 GeoPoint
      let lat = lm.latitude
      let lng = lm.longitude

      // 检查数值合法性
      if (lat == null || lng == null || isNaN(lat) || isNaN(lng) ||
          lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        badCoords.push({ name: lm.name, lat, lng })
        return // 跳过这个景点
      }

      markers.push({
        id: index,
        _id: lm._id,
        name: lm.name,
        latitude: lat,
        longitude: lng,
        emoji: getEmoji(lm),
        country: lm.country,
        city: lm.city,
      })
    })

    console.log(`地图标记: ${markers.length} 个有效, ${badCoords.length} 个坐标异常`)

    return {
      success: true,
      data: {
        markers,
        total: markers.length,
        skipped: badCoords.length,
      },
    }
  } catch (err) {
    console.error('getMapMarkers 异常:', err)
    return { success: false, data: { markers: [], total: 0 }, message: err.message }
  }
}
