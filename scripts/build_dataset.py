"""ETL & normalization pipeline for Our World in Data — World Energy Data (2000-2024).

Downloads raw OWID Energy CSV and vendors ECharts 5.5.1 locally for offline use,
normalizes 2000-2024 electricity generation and decarbonization metrics, exports
CSVs + JSON schema, and writes app/data/dashboard_data.js.
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import json
from collections import defaultdict
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
PROCESSED_DIR = ROOT / "data" / "processed"
APP_ASSETS_DIR = ROOT / "app" / "assets"
APP_DATA_DIR = ROOT / "app" / "data"

OWID_CSV_URL = "https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv"
ECHARTS_URL = "https://cdn.jsdelivr.net/npm/echarts@5.5.1/dist/echarts.min.js"

COUNTRY_ZH: dict[str, str] = {
    "World": "全球",
    "China": "中国",
    "United States": "美国",
    "India": "印度",
    "Russia": "俄罗斯",
    "Japan": "日本",
    "Brazil": "巴西",
    "Canada": "加拿大",
    "South Korea": "韩国",
    "France": "法国",
    "Germany": "德国",
    "United Kingdom": "英国",
    "Saudi Arabia": "沙特阿拉伯",
    "Iran": "伊朗",
    "Indonesia": "印度尼西亚",
    "Mexico": "墨西哥",
    "Turkey": "土耳其",
    "Italy": "意大利",
    "Spain": "西班牙",
    "Australia": "澳大利亚",
    "Vietnam": "越南",
    "Taiwan": "中国台湾",
    "South Africa": "南非",
    "Egypt": "埃及",
    "Thailand": "泰国",
    "Poland": "波兰",
    "Malaysia": "马来西亚",
    "Sweden": "瑞典",
    "Norway": "挪威",
    "Argentina": "阿根廷",
    "Pakistan": "巴基斯坦",
    "United Arab Emirates": "阿联酋",
    "Netherlands": "荷兰",
    "Ukraine": "乌克兰",
    "Kazakhstan": "哈萨克斯坦",
    "Philippines": "菲律宾",
    "Bangladesh": "孟加拉国",
    "Chile": "智利",
    "Colombia": "哥伦比亚",
    "Belgium": "比利时",
    "Switzerland": "瑞士",
    "Austria": "奥地利",
    "Denmark": "丹麦",
    "Finland": "芬兰",
    "Portugal": "葡萄牙",
    "New Zealand": "新西兰",
    "Singapore": "新加坡",
    "Greece": "希腊",
    "Czechia": "捷克",
    "Romania": "罗马尼亚",
    "Israel": "以色列",
    "Iraq": "伊拉克",
    "Algeria": "阿尔及利亚",
    "Nigeria": "尼日利亚",
    "Morocco": "摩洛哥",
    "Paraguay": "巴拉圭",
    "Iceland": "冰岛",
}

FEATURED_ISOS = [
    "OWID_WRL",
    "CHN",
    "USA",
    "IND",
    "DEU",
    "FRA",
    "BRA",
    "GBR",
    "JPN",
    "NOR",
    "RUS",
    "CAN",
    "KOR",
    "AUS",
    "TUR",
]

SHARE_COLS = [
    "renewables_share_elec",
    "low_carbon_share_elec",
    "fossil_share_elec",
    "solar_share_elec",
    "wind_share_elec",
    "hydro_share_elec",
    "nuclear_share_elec",
    "coal_share_elec",
    "gas_share_elec",
    "oil_share_elec",
    "other_renewables_share_elec",
]

TWH_COLS = [
    "coal_electricity",
    "gas_electricity",
    "oil_electricity",
    "nuclear_electricity",
    "hydro_electricity",
    "wind_electricity",
    "solar_electricity",
    "other_renewable_electricity",
    "renewables_electricity",
    "fossil_electricity",
]

CSV_FIELDS = [
    "iso_code",
    "country",
    "country_zh",
    "year",
    "population",
    "electricity_generation",
    "per_capita_electricity",
    "carbon_intensity_elec",
    *SHARE_COLS,
    "solar_wind_share_elec",
    *TWH_COLS,
    "archetype",
]


def to_float(val: str | None) -> float | None:
    if val is None or val == "":
        return None
    try:
        return float(val)
    except ValueError:
        return None


def round_opt(val: float | None, digits: int = 2) -> float | None:
    if val is None:
        return None
    return round(val, digits)


def classify_archetype(
    ren_pct: float | None,
    nuc_pct: float | None,
    ci: float | None,
    sw_pct: float,
    fossil_pct: float | None,
) -> str:
    """Assign 5-value controlled decarbonization archetype."""
    if (ren_pct or 0.0) >= 60.0:
        return "绿电主导型"
    if (nuc_pct or 0.0) >= 30.0 and (ci if ci is not None else 999.0) < 250.0:
        return "核电低碳型"
    if sw_pct >= 20.0:
        return "风光转型型"
    if (fossil_pct or 0.0) >= 60.0:
        return "化石主力型"
    return "多元过渡型"


def download_file(url: str, dest: Path) -> bytes:
    dest.parent.mkdir(parents=True, exist_ok=True)
    resp = requests.get(url, headers={"User-Agent": "GlobalEnergyViz/1.0"}, timeout=45)
    resp.raise_for_status()
    dest.write_bytes(resp.content)
    return resp.content


def fetch_sources() -> str:
    raw_csv_path = RAW_DIR / "owid-energy-data.csv"
    print(f"Downloading OWID Energy dataset from {OWID_CSV_URL} ...")
    csv_bytes = download_file(OWID_CSV_URL, raw_csv_path)
    print(f"  Saved {raw_csv_path} ({len(csv_bytes):,} bytes)")

    echarts_path = APP_ASSETS_DIR / "echarts.min.js"
    print(f"Vendoring ECharts 5.5.1 from {ECHARTS_URL} ...")
    ec_bytes = download_file(ECHARTS_URL, echarts_path)
    if len(ec_bytes) <= 200_000:
        raise AssertionError(f"echarts.min.js unexpectedly small: {len(ec_bytes)} bytes")
    print(f"  Saved {echarts_path} ({len(ec_bytes):,} bytes)")

    return csv_bytes.decode("utf-8")


def process_rows(raw_csv_text: str) -> list[dict]:
    reader = csv.DictReader(io.StringIO(raw_csv_text))
    records: list[dict] = []

    for row in reader:
        country = row.get("country", "").strip()
        iso = row.get("iso_code", "").strip()
        yr_str = row.get("year", "").strip()
        if not yr_str:
            continue
        year = int(yr_str)
        if not (2000 <= year <= 2024):
            continue

        is_world = country == "World"
        if is_world:
            iso = "OWID_WRL"
        elif not (len(iso) == 3):
            continue

        gen = to_float(row.get("electricity_generation"))
        if gen is None or gen <= 0:
            continue

        pop_f = to_float(row.get("population"))
        rec: dict = {
            "iso_code": iso,
            "country": country,
            "country_zh": COUNTRY_ZH.get(country, country),
            "year": year,
            "population": int(round(pop_f)) if pop_f is not None else None,
            "electricity_generation": round(gen, 2),
            "per_capita_electricity": round_opt(to_float(row.get("per_capita_electricity")), 1),
            "carbon_intensity_elec": round_opt(to_float(row.get("carbon_intensity_elec")), 1),
        }

        for col in SHARE_COLS:
            rec[col] = round_opt(to_float(row.get(col)), 2)

        sw_pct = round((rec["solar_share_elec"] or 0.0) + (rec["wind_share_elec"] or 0.0), 2)
        rec["solar_wind_share_elec"] = sw_pct

        for col in TWH_COLS:
            rec[col] = round_opt(to_float(row.get(col)), 2)

        rec["archetype"] = classify_archetype(
            rec["renewables_share_elec"],
            rec["nuclear_share_elec"],
            rec["carbon_intensity_elec"],
            sw_pct,
            rec["fossil_share_elec"],
        )
        records.append(rec)

    records.sort(key=lambda r: (r["year"], -(r["electricity_generation"] or 0.0)))
    return records


def build_schema() -> list[dict]:
    return [
        {"name": "iso_code", "type": "string", "unit": "ISO3 / OWID_WRL", "description": "国家或全球标准代码（全球映射为 OWID_WRL，主权国家为3位ISO代码）"},
        {"name": "country", "type": "string", "unit": "-", "description": "Our World in Data 原始英文国家/地区名称"},
        {"name": "country_zh", "type": "string", "unit": "-", "description": "标准化中文名称（主要经济体映射中文，其余保留标准英文名）"},
        {"name": "year", "type": "integer", "unit": "年", "description": "统计年份（2000–2024）"},
        {"name": "population", "type": "integer", "unit": "人", "description": "年度人口规模"},
        {"name": "electricity_generation", "type": "float", "unit": "TWh", "description": "年度总发电量（太瓦时）"},
        {"name": "per_capita_electricity", "type": "float", "unit": "kWh/人", "description": "人均年发电量（千瓦时/人）"},
        {"name": "carbon_intensity_elec", "type": "float", "unit": "gCO₂/kWh", "description": "度电碳排放强度（克二氧化碳当量/千瓦时）"},
        {"name": "renewables_share_elec", "type": "float", "unit": "%", "description": "可再生能源（水、风、光及其他可再生）发电占比"},
        {"name": "low_carbon_share_elec", "type": "float", "unit": "%", "description": "低碳电力（可再生能源 + 核电）总占比"},
        {"name": "fossil_share_elec", "type": "float", "unit": "%", "description": "化石能源（煤、气、油）发电占比"},
        {"name": "solar_share_elec", "type": "float", "unit": "%", "description": "太阳能光伏发电占比"},
        {"name": "wind_share_elec", "type": "float", "unit": "%", "description": "风力发电占比"},
        {"name": "solar_wind_share_elec", "type": "float", "unit": "%", "description": "派生指标：光伏与风电合计占比（solar_share_elec + wind_share_elec）"},
        {"name": "hydro_share_elec", "type": "float", "unit": "%", "description": "水力发电占比"},
        {"name": "nuclear_share_elec", "type": "float", "unit": "%", "description": "核能发电占比"},
        {"name": "coal_share_elec", "type": "float", "unit": "%", "description": "煤电占比"},
        {"name": "gas_share_elec", "type": "float", "unit": "%", "description": "气电占比"},
        {"name": "oil_share_elec", "type": "float", "unit": "%", "description": "油电及其他化石占比"},
        {"name": "other_renewables_share_elec", "type": "float", "unit": "%", "description": "生物质/地热等其他可再生能源发电占比"},
        {"name": "coal_electricity / ... / fossil_electricity", "type": "float", "unit": "TWh", "description": "分电源绝对发电量（煤、气、油、核、水、风、光、其他可再生、可再生合计、化石合计）"},
        {"name": "archetype", "type": "enum(5)", "unit": "-", "description": "派生脱碳路径分类：绿电主导型 / 核电低碳型 / 风光转型型 / 多元过渡型 / 化石主力型"},
    ]


def write_csvs_and_schema(records: list[dict], schema_fields: list[dict]) -> list[dict]:
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    full_csv = PROCESSED_DIR / "global_electricity_2000_2024.csv"
    with full_csv.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=CSV_FIELDS)
        writer.writeheader()
        writer.writerows(records)

    snap_2024 = [r for r in records if r["year"] == 2024 and r["iso_code"] != "OWID_WRL"]
    snap_2024.sort(key=lambda r: -(r["electricity_generation"] or 0.0))

    snap_csv = PROCESSED_DIR / "country_2024_snapshot.csv"
    with snap_csv.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=CSV_FIELDS)
        writer.writeheader()
        writer.writerows(snap_2024)

    schema_doc = {
        "title": "全球电力转型结构化数据集 (2000–2024)",
        "source": {
            "name": "Our World in Data — Energy Dataset (owid-energy-data.csv)",
            "upstream": "Ember Yearly Electricity Data & Energy Institute Statistical Review of World Energy",
            "url": OWID_CSV_URL,
            "fetched_at_utc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        "row_count_panel": len(records),
        "row_count_2024_sovereigns": len(snap_2024),
        "fields": schema_fields,
    }
    (PROCESSED_DIR / "schema.json").write_text(
        json.dumps(schema_doc, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return snap_2024


def build_dashboard_payload(
    records: list[dict], snap_2024: list[dict], schema_fields: list[dict]
) -> dict:
    by_iso: dict[str, list[dict]] = defaultdict(list)
    by_year_raw: dict[int, list[dict]] = defaultdict(list)
    latest_entity_meta: dict[str, dict] = {}

    for r in records:
        by_iso[r["iso_code"]].append(r)
        if r["iso_code"] != "OWID_WRL":
            by_year_raw[r["year"]].append(r)
        latest_entity_meta[r["iso_code"]] = {
            "country": r["country"],
            "country_zh": r["country_zh"],
            "gen2024": None,
        }

    for r in records:
        if r["year"] == 2024:
            latest_entity_meta[r["iso_code"]]["gen2024"] = r["electricity_generation"]

    # Build time-series dict keyed by iso_code
    series: dict[str, dict] = {}
    for iso, rows in by_iso.items():
        rows.sort(key=lambda x: x["year"])
        series[iso] = {
            "years": [x["year"] for x in rows],
            "gen": [x["electricity_generation"] for x in rows],
            "renPct": [x["renewables_share_elec"] for x in rows],
            "lowCarbonPct": [x["low_carbon_share_elec"] for x in rows],
            "fossilPct": [x["fossil_share_elec"] for x in rows],
            "swPct": [x["solar_wind_share_elec"] for x in rows],
            "ci": [x["carbon_intensity_elec"] for x in rows],
            "perCap": [x["per_capita_electricity"] for x in rows],
            "coalPct": [x["coal_share_elec"] for x in rows],
            "gasPct": [x["gas_share_elec"] for x in rows],
            "oilPct": [x["oil_share_elec"] for x in rows],
            "nucPct": [x["nuclear_share_elec"] for x in rows],
            "hydroPct": [x["hydro_share_elec"] for x in rows],
            "windPct": [x["wind_share_elec"] for x in rows],
            "solarPct": [x["solar_share_elec"] for x in rows],
            "otherRenPct": [x["other_renewables_share_elec"] for x in rows],
            "coalTwh": [x["coal_electricity"] for x in rows],
            "gasTwh": [x["gas_electricity"] for x in rows],
            "oilTwh": [x["oil_electricity"] for x in rows],
            "nucTwh": [x["nuclear_electricity"] for x in rows],
            "hydroTwh": [x["hydro_electricity"] for x in rows],
            "windTwh": [x["wind_electricity"] for x in rows],
            "solarTwh": [x["solar_electricity"] for x in rows],
            "otherRenTwh": [x["other_renewable_electricity"] for x in rows],
        }

    # Build compact year slices for sovereigns
    # [iso, gen, renPct, swPct, ci, perCap, nucPct, fossilPct, archetype]
    by_year: dict[str, list[list]] = {}
    for yr in range(2000, 2025):
        yr_rows = sorted(
            by_year_raw[yr], key=lambda x: -(x["electricity_generation"] or 0.0)
        )
        by_year[str(yr)] = [
            [
                x["iso_code"],
                x["electricity_generation"],
                x["renewables_share_elec"],
                x["solar_wind_share_elec"],
                x["carbon_intensity_elec"],
                x["per_capita_electricity"],
                x["nuclear_share_elec"],
                x["fossil_share_elec"],
                x["archetype"],
            ]
            for x in yr_rows
        ]

    # Lookup helper for 2023 -> 2024 growth decomposition
    lookup = {(r["iso_code"], r["year"]): r for r in records}
    w24 = lookup[("OWID_WRL", 2024)]
    w23 = lookup[("OWID_WRL", 2023)]
    w00 = lookup[("OWID_WRL", 2000)]

    def delta(iso: str, col: str) -> float:
        return round((lookup[(iso, 2024)][col] or 0.0) - (lookup[(iso, 2023)][col] or 0.0), 1)

    metrics_map = [
        ("total_gen", "总发电量增量", "electricity_generation"),
        ("renewables", "可再生能源增量", "renewables_electricity"),
        ("solar", "光伏发电增量", "solar_electricity"),
        ("wind", "风电发电增量", "wind_electricity"),
    ]
    growth_rows = []
    for key, label, col in metrics_map:
        dw = delta("OWID_WRL", col)
        dc = delta("CHN", col)
        du = delta("USA", col)
        di = delta("IND", col)
        drow = round(dw - dc - du - di, 1)
        growth_rows.append(
            {
                "key": key,
                "label": label,
                "world": dw,
                "china": dc,
                "usa": du,
                "india": di,
                "row": drow,
                "chinaSharePct": round(dc / dw * 100, 1) if dw else 0.0,
            }
        )

    # Dynamic computed insights
    g_tot, g_ren, g_sol, g_wnd = growth_rows
    c24 = lookup[("CHN", 2024)]
    u24 = lookup[("USA", 2024)]
    d24 = lookup[("DEU", 2024)]
    f24 = lookup[("FRA", 2024)]
    b24 = lookup[("BRA", 2024)]
    i24 = lookup[("IND", 2024)]
    sw_world_2000 = w00["solar_wind_share_elec"]
    sw_world_2024 = w24["solar_wind_share_elec"]
    ren_world_2000 = w00["renewables_share_elec"]
    ren_world_2024 = w24["renewables_share_elec"]

    insights = [
        {
            "title": "全球风光占比 25 年跃升超 70 倍，绿电跨过 30% 门槛",
            "detail": (
                f"全球发电量由 2000 年 {w00['electricity_generation']:,.0f} TWh 增至 2024 年 {w24['electricity_generation']:,.0f} TWh；"
                f"可再生能源占比从 {ren_world_2000:.1f}% 升至 {ren_world_2024:.1f}%，其中光伏+风电合计从 {sw_world_2000:.2f}% 跃升至 {sw_world_2024:.1f}%，"
                f"推动全球度电碳强度降至 {w24['carbon_intensity_elec']:.1f} gCO₂/kWh。"
            ),
        },
        {
            "title": f"2024 年全球绿电新增量中，中国贡献近六成（{g_ren['chinaSharePct']:.1f}%）",
            "detail": (
                f"2023→2024 年全球总发电新增 {g_tot['world']:,.1f} TWh、可再生能源新增 {g_ren['world']:,.1f} TWh；"
                f"中国分别贡献 +{g_tot['china']:,.1f} TWh（{g_tot['chinaSharePct']:.1f}%）和 +{g_ren['china']:,.1f} TWh（{g_ren['chinaSharePct']:.1f}%），"
                f"并在全球光伏增量（+{g_sol['china']:,.1f}/{g_sol['world']:,.1f} TWh，{g_sol['chinaSharePct']:.1f}%）与风电增量（+{g_wnd['china']:,.1f}/{g_wnd['world']:,.1f} TWh，{g_wnd['chinaSharePct']:.1f}%）中均占半壁以上。"
            ),
        },
        {
            "title": "五大经济体走出典型的四类差异化脱碳轨迹",
            "detail": (
                f"2024 年：巴西凭水电+风光实现 {b24['renewables_share_elec']:.1f}% 可再生占比（碳强度仅 {b24['carbon_intensity_elec']:.1f} g）；"
                f"法国靠 {f24['nuclear_share_elec']:.1f}% 核电把碳强度压至 {f24['carbon_intensity_elec']:.1f} g；"
                f"德国风光占比达 {d24['solar_wind_share_elec']:.1f}%（可再生 {d24['renewables_share_elec']:.1f}%）；"
                f"美国以气电+核电+风光将碳强度降至 {u24['carbon_intensity_elec']:.1f} g。"
            ),
        },
        {
            "title": "体量与减排仍存在结构性张力：煤电降比与需求扩张赛跑",
            "detail": (
                f"2024 年全球前两大电网中国（{c24['electricity_generation']:,.0f} TWh）与印度（{i24['electricity_generation']:,.0f} TWh）"
                f"化石与煤电仍占较高份额（印度煤电 {i24['coal_share_elec']:.1f}%、碳强度 {i24['carbon_intensity_elec']:.1f} g；"
                f"中国煤电 {c24['coal_share_elec']:.1f}%、碳强度 {c24['carbon_intensity_elec']:.1f} g），绿电装机增速能否持续跑赢新增用电需求仍是脱碳关键。"
            ),
        },
    ]

    payload = {
        "meta": {
            "title": "全球电力转型可视化分析数据集 (2000–2024)",
            "sourceName": "Our World in Data — World Energy Data",
            "upstream": "Ember Yearly Electricity Data & Energy Institute Statistical Review of World Energy",
            "sourceUrl": OWID_CSV_URL,
            "yearMin": 2000,
            "yearMax": 2024,
            "panelRows": len(records),
            "sovereignCount2024": len(snap_2024),
            "fetchedAtUtc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        },
        "schema": schema_fields,
        "featuredIsos": FEATURED_ISOS,
        "entities": latest_entity_meta,
        "series": series,
        "byYear": by_year,
        "growth2324": growth_rows,
        "insights": insights,
    }
    return payload


def main() -> None:
    raw_text = fetch_sources()
    records = process_rows(raw_text)
    schema_fields = build_schema()
    snap_2024 = write_csvs_and_schema(records, schema_fields)

    # Sanity assertions
    world_2024 = [r for r in records if r["iso_code"] == "OWID_WRL" and r["year"] == 2024]
    if not world_2024 or world_2024[0]["electricity_generation"] <= 30000:
        raise AssertionError("World 2024 electricity_generation must exceed 30,000 TWh.")
    if len(snap_2024) < 190:
        raise AssertionError(f"Expected >= 190 sovereign countries in 2024, got {len(snap_2024)}")

    payload = build_dashboard_payload(records, snap_2024, schema_fields)
    APP_DATA_DIR.mkdir(parents=True, exist_ok=True)
    js_path = APP_DATA_DIR / "dashboard_data.js"
    js_content = (
        "window.ENERGY_DASHBOARD_DATA = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )
    js_path.write_text(js_content, encoding="utf-8")

    print(f"\n=== ETL SUMMARY ===")
    print(f"Panel rows (2000-2024): {len(records):,}")
    print(f"2024 sovereign countries: {len(snap_2024)}")
    print(f"World 2024 generation: {world_2024[0]['electricity_generation']:,.2f} TWh | Ren={world_2024[0]['renewables_share_elec']}% | CI={world_2024[0]['carbon_intensity_elec']} g")
    print("Top 5 producers (2024):")
    for i, r in enumerate(snap_2024[:5], 1):
        print(f"  {i}. {r['country_zh']} ({r['iso_code']}): {r['electricity_generation']:,.1f} TWh | Ren={r['renewables_share_elec']}% | {r['archetype']}")
    print("2023->2024 Growth Decomposition:")
    for g in payload["growth2324"]:
        print(f"  {g['label']}: World=+{g['world']} TWh, China=+{g['china']} TWh ({g['chinaSharePct']}%)")
    print(f"Dashboard payload: {js_path} ({js_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
