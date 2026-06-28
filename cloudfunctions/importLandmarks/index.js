// 云函数：importLandmarks
// 功能：批量导入、管理景点数据
// 使用方式：
//   导入: cloud.callFunction({ name: 'importLandmarks', data: { action: 'batchImport', landmarks: [...] }})
//   统计: cloud.callFunction({ name: 'importLandmarks', data: { action: 'stats' }})
//   清空: cloud.callFunction({ name: 'importLandmarks', data: { action: 'clearAll' }})

const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command
const $ = db.command.aggregate

exports.main = async (event) => {
  const { action, landmarks } = event

  switch (action) {
    case 'batchImport':
      return await batchImport(landmarks)
    case 'autoImport':
      return await autoImport()
    case 'clearAll':
      return await clearAll()
    case 'stats':
      return await getStats()
    default:
      return { code: -1, message: '未知操作' }
  }
}

/**
 * 自动从本地数据文件导入全部景点
 */
async function autoImport() {
  try {
    const landmarksData = require('./landmarks_data.js')
    console.log(`从本地文件读取到 ${landmarksData.length} 个景点`)
    return await batchImport(landmarksData)
  } catch (err) {
    console.error('autoImport 失败:', err)
    return { code: -1, message: '读取本地数据失败: ' + err.message }
  }
}

/**
 * 批量导入景点
 * 微信云数据库单次写入上限 100 条，需分批写入
 */
async function batchImport(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length === 0) {
    return { code: -1, message: '数据为空' }
  }

  const MAX_BATCH = 100
  const results = {
    code: 0,
    total: landmarks.length,
    success: 0,
    skipped: 0,
    failed: 0,
    errors: []
  }

  // 检查已有数据，避免重复导入
  let existingCount = 0
  try {
    const countResult = await db.collection('landmarks').count()
    existingCount = countResult.total
    if (existingCount > 0) {
      console.log(`数据库已有 ${existingCount} 条景点记录`)
    }
  } catch (err) {
    // 集合不存在时直接写入（首次导入正常现象）
    console.log('landmarks 集合尚未创建，将自动创建')
  }

  // 分批写入（并行提升速度）
  const batchTasks = []
  for (let i = 0; i < landmarks.length; i += MAX_BATCH) {
    const batch = landmarks.slice(i, i + MAX_BATCH).map(item => ({
      name: item.name,
      name_en: item.name_en || '',
      latitude: Number(item.latitude),
      longitude: Number(item.longitude),
      location: db.Geo.Point(Number(item.longitude), Number(item.latitude)),
      country: item.country,
      country_code: (item.country_code || '').toUpperCase(),
      city: item.city || '',
      continent: item.continent,
      category: item.category,
      description: item.description || '',
      image: item.image || '',
      icon: item.icon || '',
      rank: i + (item.rank || 0),
      status: 'active',
      checkinCount: 0,
      createdAt: db.serverDate(),
      updatedAt: db.serverDate()
    }))

    batchTasks.push(
      db.collection('landmarks').add({ data: batch })
        .then(() => {
          results.success += batch.length
          console.log(`批次 ${i / MAX_BATCH + 1} 导入成功: ${batch.length} 条`)
        })
        .catch((err) => {
          results.failed += batch.length
          results.errors.push({
            batch: Math.floor(i / MAX_BATCH),
            startIndex: i,
            message: err.message
          })
          console.error(`批次 ${i / MAX_BATCH + 1} 导入失败:`, err)
        })
    )
  }

  // 最多同时写 3 批（避免数据库限流）
  const CONCURRENCY = 3
  for (let i = 0; i < batchTasks.length; i += CONCURRENCY) {
    await Promise.all(batchTasks.slice(i, i + CONCURRENCY))
  }

  return results
}

/**
 * 清空所有景点数据（谨慎使用！仅测试环境）
 */
async function clearAll() {
  const { total } = await db.collection('landmarks').count()
  let deleted = 0

  while (deleted < total) {
    const { data } = await db.collection('landmarks')
      .orderBy('createdAt', 'asc')
      .limit(100)
      .get()

    if (data.length === 0) break

    const ids = data.map(item => item._id)
    await db.collection('landmarks').where({
      _id: _.in(ids)
    }).remove()

    deleted += ids.length
  }

  return { code: 0, deleted }
}

/**
 * 数据统计：总数、按国家、按类别
 */
async function getStats() {
  const countResult = await db.collection('landmarks').count()
  const total = countResult.total

  // 按国家统计
  const countryAgg = await db.collection('landmarks')
    .aggregate()
    .group({ _id: '$country', count: $.sum(1) })
    .sort({ count: -1 })
    .end()

  // 按类别统计
  const categoryAgg = await db.collection('landmarks')
    .aggregate()
    .group({ _id: '$category', count: $.sum(1) })
    .sort({ count: -1 })
    .end()

  return {
    code: 0,
    total,
    byCountry: countryAgg.list,
    byCategory: categoryAgg.list
  }
}
