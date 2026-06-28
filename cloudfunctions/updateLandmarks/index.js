// 云函数：updateLandmarks
// 更新景点数据：添加省份映射 + top100标记
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

// 城市→省份映射
const cityToProvince = {
  '北京市':'北京','天津市':'天津','上海市':'上海','重庆市':'重庆',
  '石家庄市':'河北','唐山市':'河北','秦皇岛市':'河北','保定市':'河北','承德市':'河北','邯郸市':'河北',
  '太原市':'山西','大同市':'山西','晋中市':'山西','临汾市':'山西','忻州市':'山西','朔州市':'山西','晋城市':'山西',
  '呼和浩特市':'内蒙古','呼伦贝尔市':'内蒙古','鄂尔多斯市':'内蒙古','兴安盟':'内蒙古','满洲里市':'内蒙古','阿拉善盟':'内蒙古',
  '沈阳市':'辽宁','大连市':'辽宁','鞍山市':'辽宁','本溪市':'辽宁','丹东市':'辽宁','盘锦市':'辽宁','锦州市':'辽宁',
  '长春市':'吉林','吉林市':'吉林','延边州':'吉林','松原市':'吉林','通化市':'吉林','白城市':'吉林',
  '哈尔滨市':'黑龙江','黑河市':'黑龙江','牡丹江市':'黑龙江','齐齐哈尔市':'黑龙江','大兴安岭地区':'黑龙江',
  '南京市':'江苏','苏州市':'江苏','扬州市':'江苏','无锡市':'江苏','常州市':'江苏',
  '杭州市':'浙江','嘉兴市':'浙江','舟山市':'浙江','温州市':'浙江','湖州市':'浙江','绍兴市':'浙江','淳安县':'浙江','东阳市':'浙江',
  '合肥市':'安徽','黄山市':'安徽','池州市':'安徽','安庆市':'安徽','滁州市':'安徽',
  '福州市':'福建','厦门市':'福建','泉州市':'福建','龙岩市':'福建','莆田市':'福建','宁德市':'福建','武夷山市':'福建','福鼎市':'福建',
  '南昌市':'江西','九江市':'江西','上饶市':'江西','景德镇市':'江西','鹰潭市':'江西','吉安市':'江西','宜春市':'江西',
  '济南市':'山东','青岛市':'山东','烟台市':'山东','泰安市':'山东','曲阜市':'山东','威海市':'山东','临沂市':'山东','枣庄市':'山东',
  '郑州市':'河南','洛阳市':'河南','开封市':'河南','安阳市':'河南','焦作市':'河南','登封市':'河南','林州市':'河南',
  '武汉市':'湖北','宜昌市':'湖北','十堰市':'湖北','咸宁市':'湖北','荆州市':'湖北','神农架林区':'湖北','恩施市':'湖北','秭归县':'湖北',
  '长沙市':'湖南','张家界市':'湖南','岳阳市':'湖南','韶山市':'湖南','衡阳市':'湖南','湘西州':'湖南','郴州市':'湖南',
  '广州市':'广东','深圳市':'广东','珠海市':'广东','佛山市':'广东','韶关市':'广东','肇庆市':'广东','惠州市':'广东','东莞市':'广东','梅州市':'广东','开平市':'广东',
  '南宁市':'广西','桂林市':'广西','北海市':'广西','崇左市':'广西','贺州市':'广西',
  '海口市':'海南','三亚市':'海南','保亭县':'海南','陵水县':'海南',
  '成都市':'四川','乐山市':'四川','阿坝州':'四川','甘孜州':'四川','宜宾市':'四川','都江堰市':'四川','峨眉山市':'四川','阆中市':'四川','南川区':'重庆',
  '贵阳市':'贵州','黔东南州':'贵州','黔南州':'贵州','安顺市':'贵州','铜仁市':'贵州','毕节市':'贵州',
  '昆明市':'云南','丽江市':'云南','大理州':'云南','迪庆州':'云南','西双版纳州':'云南','红河州':'云南','保山市':'云南','德宏州':'云南','普洱市':'云南','大理市':'云南','腾冲市':'云南',
  '拉萨市':'西藏','林芝市':'西藏','日喀则市':'西藏','山南市':'西藏','当雄县':'西藏','浪卡子县':'西藏',
  '西安市':'陕西','宝鸡市':'陕西','延安市':'陕西','汉中市':'陕西','渭南市':'陕西','咸阳市':'陕西','扶风县':'陕西','黄陵县':'陕西',
  '兰州市':'甘肃','酒泉市':'甘肃','天水市':'甘肃','张掖市':'甘肃','嘉峪关市':'甘肃','甘南州':'甘肃','平凉市':'甘肃','敦煌市':'甘肃',
  '西宁市':'青海','海东市':'青海','海南州':'青海','海西州':'青海','玉树州':'青海','海北州':'青海',
  '银川市':'宁夏','中卫市':'宁夏','固原市':'宁夏',
  '乌鲁木齐市':'新疆','吐鲁番市':'新疆','阿勒泰地区':'新疆','喀什地区':'新疆','伊犁州':'新疆','阜康市':'新疆','新源县':'新疆','博尔塔拉州':'新疆',
  '香港':'香港','澳门':'澳门',
  '台北市':'台湾','台中市':'台湾','嘉义县':'台湾','南投县':'台湾','屏东县':'台湾','花莲县':'台湾','新北市':'台湾',
};

exports.main = async (event) => {
  const { action } = event

  switch (action) {
    case 'update':
      return await updateLandmarks()
    case 'stats':
      return await getStats()
    default:
      return { code: -1, message: '未知操作' }
  }
}

async function updateLandmarks() {
  // 1. 读取 top100 列表
  let top100Names = []
  try {
    top100Names = require('./top100.json')
    console.log('已加载 top100 列表:', top100Names.length)
  } catch (e) {
    console.log('top100.json 未找到，跳过 top100 标记')
  }

  // 2. 读取所有景点
  const total = await db.collection('landmarks').count()
  const landmarks = []
  const MAX_LIMIT = 100
  for (let i = 0; i < total.total; i += MAX_LIMIT) {
    const res = await db.collection('landmarks').skip(i).limit(MAX_LIMIT).get()
    landmarks.push(...res.data)
  }
  console.log('数据库已有景点:', landmarks.length)

  let updated = 0
  let errors = []

  // 3. 逐条更新（云数据库单次限制）
  for (const lm of landmarks) {
    const updateData = {}

    // 省份映射
    if (lm.country === '中国' && lm.city && cityToProvince[lm.city]) {
      updateData.province = cityToProvince[lm.city]
    } else if (lm.country !== '中国') {
      // 国外景点用国家名作为省份
      updateData.province = lm.country
    }

    // top100 标记
    if (top100Names.length > 0) {
      updateData.isTop100 = top100Names.includes(lm.name)
    }

    if (Object.keys(updateData).length === 0) continue

    try {
      await db.collection('landmarks').doc(lm._id).update({ data: updateData })
      updated++
    } catch (err) {
      errors.push({ id: lm._id, name: lm.name, message: err.message })
    }
  }

  return {
    code: 0,
    total: landmarks.length,
    updated,
    errors: errors.length,
    errorDetails: errors.slice(0, 5),
    top100Count: top100Names.length,
  }
}

async function getStats() {
  const countResult = await db.collection('landmarks').count()
  const top100Count = (await db.collection('landmarks').where({ isTop100: true }).count()).total
  return {
    code: 0,
    total: countResult.total,
    top100: top100Count,
  }
}
