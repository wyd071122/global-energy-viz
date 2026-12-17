# 全球电力转型可视化分析平台 (Global Power Shift 2000–2024)

基于 **Our World in Data — World Energy Data**（整合自 Ember 年度电力数据与 Energy Institute《世界能源统计年鉴》）构建的 2000–2024 年全球电力数据清洗管线与纯静态交互式可视化分析平台。

- **在线公开访问（GitHub Pages）**：https://wyd071122.github.io/global-energy-viz/
- **数据源主页**：https://github.com/owid/energy-data

## 核心功能

1. **全球联动控制栏**：支持全球（`OWID_WRL`）及 195 个主权国家/地区切换，并提供 2000–2024 年时间滑块与「播放演变」25 年动态演示。
2. **动态指标卡**：实时计算年度总发电量（TWh）、可再生能源占比（%）、风光合计占比（%）与度电碳排放强度（gCO₂/kWh）。
3. **四组 ECharts 交互视图**：
   - **电源结构 25 年演变轨迹**：8 类电源堆叠面积图，支持 `占比 (%)` 与 `发电量 (TWh)` 模式切换。
   - **全球脱碳路径四象限气泡图**：可再生占比 vs 碳强度（面积映射发电总量，颜色区分 5 类脱碳路径），点击气泡可全局切换焦点国家。
   - **全球主要经济体排行 Top 15**：支持 `总发电量`、`可再生%`、`风光%`、`碳强度`、`人均用电` 五维排行。
   - **2023→2024 全球电力增量贡献拆解**：对比中国、美国、印度与世界其他地区对总发电、可再生、光伏与风电增量的贡献比例。
4. **规范化数据探索器**：支持关键词搜索、脱碳路径筛选、多列排序、一键导出当前筛选 CSV，以及完整的字段字典与数据来源说明。

## 仓库结构

```text
├── docs/                          # GitHub Pages 纯静态站点（零后端依赖，可离线直开）
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   ├── assets/echarts.min.js
│   └── data/dashboard_data.js
├── data/processed/                # Python 清洗生成的规范化数据表与字段字典
│   ├── global_electricity_2000_2024.csv
│   ├── country_2024_snapshot.csv
│   └── schema.json
├── scripts/
│   └── build_dataset.py           # 数据抓取、清洗、指标派生与前端数据包生成脚本
├── pyproject.toml
└── uv.lock
```

## 本地复现数据处理

```bash
uv sync
uv run python scripts/build_dataset.py
```
