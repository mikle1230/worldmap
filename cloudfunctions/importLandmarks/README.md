# importLandmarks 云函数

批量导入景点数据到微信云数据库。

## 使用方式

### 1. 部署云函数

```bash
# 在微信开发者工具中，右键 cloudfunctions/importLandmarks → 上传并部署
# 或在终端中：
cd cloudfunctions/importLandmarks
npm install
```

### 2. 在云开发控制台测试

在云开发控制台 → 云函数 → importLandmarks → 测试，传入参数：

**导入数据：**
```json
{
  "action": "batchImport",
  "landmarks": [
    {
      "name": "埃菲尔铁塔",
      "name_en": "Eiffel Tower",
      "latitude": 48.8584,
      "longitude": 2.2945,
      "country": "法国",
      "country_code": "FRA",
      "city": "巴黎",
      "continent": "欧洲",
      "category": "现代建筑",
      "description": "世界著名钢铁结构建筑，巴黎地标"
    }
  ]
}
```

**查看统计：**
```json
{ "action": "stats" }
```

**清空数据（仅测试环境）：**
```json
{ "action": "clearAll" }
```

### 3. 使用工具脚本导入

将 `landmarks_merged.json` 上传到云存储，或直接在测试参数中粘贴数据。

### 4. 数据库集合

云数据库会自动创建 `landmarks` 集合，每条记录字段：

| 字段 | 类型 | 说明 |
|------|------|------|
| name | string | 中文名 |
| name_en | string | 英文名 |
| latitude | number | 纬度 |
| longitude | number | 经度 |
| location | GeoPoint | 地理坐标（用于地理查询） |
| country | string | 国家 |
| country_code | string | 三位国家代码 |
| city | string | 城市 |
| continent | string | 大洲 |
| category | string | 类别 |
| description | string | 简介 |
| image | string | 封面图云存储路径 |
| icon | string | 图标云存储路径 |
| status | string | active / inactive |
| checkinCount | number | 打卡人数（预计算） |
| rank | number | 排序权重 |
| createdAt | Date | 创建时间 |
| updatedAt | Date | 更新时间 |

### 5. 数据库索引建议

在云开发控制台为 `landmarks` 集合创建以下索引：
- `status` + `rank`（景点列表排序用）
- `country_code`（按国家统计用）
- `continent`（按大洲筛选用）
- `category`（按类别筛选用）
- `location`（2dsphere 索引，地理位置查询用）
