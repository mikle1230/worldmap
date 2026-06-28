// cloudfunctions/getLandmarks/index.js
// 获取世界名胜列表 — 支持分页、按国家/大洲筛选、搜索
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

exports.main = async (event, context) => {
  try {
    const {
      page = 1,
      pageSize = 50,
      continent = '',   // 按大洲筛选：亚洲/欧洲/北美洲/南美洲/非洲/大洋洲
      country = '',     // 按国家筛选
      keyword = '',     // 关键词搜索
      orderBy = 'name'  // 排序字段
    } = event;

    // ─── 构建查询条件 ───────────────────────
    const where = {};

    if (continent) {
      where.continent = continent;
    }

    if (country) {
      where.country = db.RegExp({
        regexp: country,
        options: 'i'
      });
    }

    if (keyword) {
      where.name = db.RegExp({
        regexp: keyword,
        options: 'i'
      });
    }

    // ─── 查询数据 ───────────────────────────
    const countResult = await db.collection('landmarks')
      .where(where)
      .count();

    const listResult = await db.collection('landmarks')
      .where(where)
      .orderBy(orderBy, 'asc')
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .get();

    return {
      success: true,
      data: {
        list: listResult.data,
        total: countResult.total,
        page: page,
        pageSize: pageSize,
        totalPages: Math.ceil(countResult.total / pageSize)
      }
    };
  } catch (err) {
    console.error('getLandmarks 云函数异常:', err);
    return { success: false, data: { list: [], total: 0 }, message: err.message };
  }
};
