# 全球电力转型观测台 (Global Power Shift 2000–2024)

基于 **Our World in Data — World Energy Data**（整合自 Ember 年度电力数据与 Energy Institute《世界能源统计年鉴》）构建的 2000–2024 年全球电力数据清洗管线与纯静态交互式可视化观测台。

- **在线公开访问（GitHub Pages）**：https://wyd071122.github.io/global-energy-viz/
- **数据源主页**：https://github.com/owid/energy-data

## 界面预览

![首屏观测台与电源结构轨迹](assets/preview-hero.png)

![全球脱碳路径四象限与国家档案](assets/preview-quadrant.png)

## 核心功能

1. **深海板岩命令区与实时电力构成切片条**：顶部实时展示当前焦点国家/年份的可再生能源、核电与化石能源构成比例条及低碳电力总占比，右侧非对称遥测面板联动呈现年度总发电量（TWh）、可再生占比、风光合计占比与度电碳排放强度。
2. **全球联动控制栏**：支持全球（`OWID_WRL`）及 195 个主权国家/地区切换，并提供 2000–2024 年时间滑块与「播放演变」25 年动态演示。
3. **非对称主视觉分析阶段**：
   - **电源结构 25 年演变轨迹**：8 类电源（煤、气、油、核、水、风、光、其他可再生）堆叠面积图，支持 `占比 (%)` 与 `发电量 (TWh)` 切换。
   - **2023→2024 全球增量贡献拆解**：突出全球绿电净增量及中国对可再生能源、光伏与风电增量的贡献占比。
   - **宽幅脱碳四象限气泡图与焦点国家档案**：可再生占比 vs 碳强度四象限气泡分布（点击任意气泡全局聚焦），右侧联动展示该国八类电源精细比例条及 2000 年以来转型计分卡。
   - **Top 15 排行与编辑式洞察**：支持 `总发电量`、`可再生%`、`风光%`、`碳强度`、`人均用电` 五维排行及动态计算的核心数据发现。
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
├── assets/                        # README 预览截图
├── scripts/
│   ├── build_dataset.py           # 数据抓取、清洗、指标派生与前端数据包生成脚本
│   └── publish_github.py          # GitHub 仓库与 Pages 同步脚本
├── pyproject.toml
└── uv.lock
```

## 本地复现数据处理

```bash
uv sync
uv run python scripts/build_dataset.py
```
