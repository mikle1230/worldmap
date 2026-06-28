// cloudfunctions/checkIn/index.js
// 世界名胜打卡 — GPS 校验 + 拍照 + 心情 + 手动标记降级
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

const GPS_THRESHOLD = 500 // 500m
const MAX_RETRIES = 3

/**
 * Haversine 公式计算两点间距离（米）
 */
function getDistance(lat1, lng1, lat2, lng2) {
  const R = 6371000
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

exports.main = async (event) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID

  const {
    landmarkId,
    type = 'gps',           // 'gps' | 'manual'
    userLatitude,
    userLongitude,
    photoUrl = '',
    mood = '',
  } = event

  // ─── 参数校验 ─────────────────────────────
  if (!landmarkId) {
    return { success: false, message: '缺少名胜ID' }
  }
  if (!openid) {
    return { success: false, message: '用户身份获取失败' }
  }
  if (type === 'gps' && (userLatitude == null || userLongitude == null)) {
    return { success: false, message: '缺少定位信息，请开启GPS' }
  }

  try {
    // ─── 1. 校验名胜是否存在 ─────────────────
    const landmarkRes = await db.collection('landmarks').doc(landmarkId).get()
    if (!landmarkRes.data) {
      return { success: false, message: '名胜不存在' }
    }
    const landmark = landmarkRes.data

    // ─── 2. 查重 ─────────────────────────────
    const existRes = await db.collection('checkins')
      .where({ _openid: openid, landmarkId })
      .count()

    if (existRes.total > 0) {
      return { success: false, message: '你已经在这里打过卡了', alreadyCheckedIn: true }
    }

    // ─── 3. GPS 距离校验（仅 gps 模式） ─────
    let distance = -1
    if (type === 'gps') {
      distance = getDistance(
        userLatitude,
        userLongitude,
        landmark.location.latitude,
        landmark.location.longitude,
      )

      if (distance > GPS_THRESHOLD) {
        return {
          success: false,
          message: `距景点还有 ${Math.round(distance)}m，需在 ${GPS_THRESHOLD}m 范围内才能打卡`,
          distance: Math.round(distance),
          gpsFailed: true,
        }
      }
    }

    // ─── 4. 检查是否有旧的手动标记可升级 ────
    let upgradedManual = false
    if (type === 'gps') {
      const manualRes = await db.collection('checkins')
        .where({
          _openid: openid,
          landmarkId,
          type: 'manual',
          upgradedAt: _.not(_.exists(true)),
        })
        .limit(1)
        .get()

      if (manualRes.data.length > 0) {
        const manualRecord = manualRes.data[0]
        await db.collection('checkins').doc(manualRecord._id).update({
          data: {
            upgradedAt: Date.now(),
            upgradedByGps: true,
            gpsCheckinDistance: Math.round(distance),
          },
        })
        upgradedManual = true
      }
    }

    // ─── 5. 写入打卡记录 ────────────────────
    const now = Date.now()
    const checkinData = {
      _openid: openid,
      landmarkId,
      landmarkName: landmark.name,
      country: landmark.country,
      province: landmark.province || landmark.country,
      city: landmark.city,
      continent: landmark.continent,
      location: landmark.location,
      type,                          // 'gps' | 'manual'
      distance: type === 'gps' ? Math.round(distance) : -1,
      photoUrl,
      mood,
      checkInTime: now,
      createdAt: now,
    }

    const addResult = await db.collection('checkins').add({ data: checkinData })

    // ─── 6. 更新用户统计 ────────────────────
    await db.collection('userStats')
      .where({ _openid: openid })
      .update({
        data: {
          totalCheckIns: _.inc(1),
          lastCheckInTime: now,
          updatedAt: now,
        },
      })
      .catch(() =>
        db.collection('userStats').add({
          data: {
            _openid: openid,
            totalCheckIns: 1,
            lastCheckInTime: now,
            createdAt: now,
            updatedAt: now,
          },
        }),
      )

    // ─── 7. 更新名胜打卡计数 ────────────────
    await db.collection('landmarks').doc(landmarkId).update({
      data: { checkinCount: _.inc(1) },
    })

    return {
      success: true,
      data: {
        checkInId: addResult._id,
        landmarkId,
        type,
        distance: Math.round(distance),
        checkInTime: now,
        upgradedManual,
      },
    }
  } catch (err) {
    console.error('checkIn 云函数异常:', err)
    return { success: false, message: '服务器异常，请稍后重试' }
  }
}
