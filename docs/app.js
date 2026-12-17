(function () {
  "use strict";

  const DATA = window.ENERGY_DASHBOARD_DATA;
  if (!DATA) {
    document.body.innerHTML =
      '<div style="padding:32px;font-family:sans-serif;color:#b91c1c;">未能加载离线数据文件 data/dashboard_data.js，请先运行 python scripts/build_dataset.py。</div>';
    return;
  }

  const QUICK_ISOS = [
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
  ];

  const ARCHETYPE_COLORS = {
    "绿电主导型": "#16794c",
    "核电低碳型": "#5b4b8a",
    "风光转型型": "#0d7480",
    "多元过渡型": "#b45309",
    "化石主力型": "#344a54",
  };

  const ARCHETYPE_BG = {
    "绿电主导型": "#e4f4ec",
    "核电低碳型": "#eeebf7",
    "风光转型型": "#e5f3f5",
    "多元过渡型": "#fef3c7",
    "化石主力型": "#e9f0f3",
  };

  const POWER_SOURCES = [
    { label: "煤电", pctKey: "coalPct", twhKey: "coalTwh", color: "#26343b" },
    { label: "气电", pctKey: "gasPct", twhKey: "gasTwh", color: "#c26d4e" },
    { label: "油电", pctKey: "oilPct", twhKey: "oilTwh", color: "#8a7e72" },
    { label: "核电", pctKey: "nucPct", twhKey: "nucTwh", color: "#5b4b8a" },
    { label: "水电", pctKey: "hydroPct", twhKey: "hydroTwh", color: "#2563eb" },
    { label: "风电", pctKey: "windPct", twhKey: "windTwh", color: "#0d7480" },
    { label: "光伏", pctKey: "solarPct", twhKey: "solarTwh", color: "#f0a500" },
    { label: "其他可再生", pctKey: "otherRenPct", twhKey: "otherRenTwh", color: "#168053" },
  ];

  // Explicit label placement around clusters so zero labels collide
  const BUBBLE_LABEL_PLACEMENT = {
    CHN: "top",
    IND: "top",
    USA: "bottom",
    RUS: "bottom",
    KOR: "left",
    JPN: "right",
    DEU: "top",
    GBR: "bottom",
    FRA: "right",
    BRA: "top",
    NOR: "left",
  };

  const INSIGHT_TAGS = ["结构拐点", "增量引擎", "脱碳分化", "转型张力"];

  const state = {
    entity: "OWID_WRL",
    year: 2024,
    mixMode: "pct",
    rankMetric: "gen",
    searchQuery: "",
    archetypeFilter: "ALL",
    sortCol: "gen",
    sortDir: "desc",
    playing: false,
    playTimer: null,
  };

  const el = {
    heroSpanTag: document.getElementById("heroSpanTag"),
    ribbonEntityLabel: document.getElementById("ribbonEntityLabel"),
    ribbonCleanTotal: document.getElementById("ribbonCleanTotal"),
    segRen: document.getElementById("segRen"),
    segNuc: document.getElementById("segNuc"),
    segFos: document.getElementById("segFos"),
    ribRenVal: document.getElementById("ribRenVal"),
    ribNucVal: document.getElementById("ribNucVal"),
    ribFosVal: document.getElementById("ribFosVal"),
    quickChips: document.getElementById("quickChips"),
    entitySelect: document.getElementById("entitySelect"),
    yearSlider: document.getElementById("yearSlider"),
    yearValue: document.getElementById("yearValue"),
    playBtn: document.getElementById("playBtn"),
    playIcon: document.getElementById("playIcon"),
    playLabel: document.getElementById("playLabel"),
    kpiGen: document.getElementById("kpiGen"),
    kpiGenDelta: document.getElementById("kpiGenDelta"),
    kpiRen: document.getElementById("kpiRen"),
    kpiRenDelta: document.getElementById("kpiRenDelta"),
    kpiSw: document.getElementById("kpiSw"),
    kpiSwDelta: document.getElementById("kpiSwDelta"),
    kpiCi: document.getElementById("kpiCi"),
    kpiCiDelta: document.getElementById("kpiCiDelta"),
    mixChartTitle: document.getElementById("mixChartTitle"),
    mixChartSub: document.getElementById("mixChartSub"),
    growthCallouts: document.getElementById("growthCallouts"),
    quadChartTitle: document.getElementById("quadChartTitle"),
    dossierTitle: document.getElementById("dossierTitle"),
    dossierMeta: document.getElementById("dossierMeta"),
    dossierBadge: document.getElementById("dossierBadge"),
    dossierBars: document.getElementById("dossierBars"),
    dossierScorecard: document.getElementById("dossierScorecard"),
    rankChartTitle: document.getElementById("rankChartTitle"),
    rankChartSub: document.getElementById("rankChartSub"),
    archetypeLegend: document.getElementById("archetypeLegend"),
    insightsGrid: document.getElementById("insightsGrid"),
    tableCountBadge: document.getElementById("tableCountBadge"),
    tableSearch: document.getElementById("tableSearch"),
    archetypeFilter: document.getElementById("archetypeFilter"),
    exportCsvBtn: document.getElementById("exportCsvBtn"),
    countryTableBody: document.getElementById("countryTableBody"),
    tableFooterInfo: document.getElementById("tableFooterInfo"),
    tabDataBtn: document.getElementById("tabDataBtn"),
    tabSchemaBtn: document.getElementById("tabSchemaBtn"),
    tabDataPane: document.getElementById("tabDataPane"),
    tabSchemaPane: document.getElementById("tabSchemaPane"),
    tableControls: document.getElementById("tableControls"),
    provenanceBox: document.getElementById("provenanceBox"),
    schemaTableBody: document.getElementById("schemaTableBody"),
  };

  const charts = {
    mix: echarts.init(document.getElementById("mixChart")),
    quad: echarts.init(document.getElementById("quadChart")),
    rank: echarts.init(document.getElementById("rankChart")),
    growth: echarts.init(document.getElementById("growthChart")),
  };

  function entityLabel(iso) {
    const info = DATA.entities[iso];
    return info ? info.country_zh : iso;
  }

  function fmtNum(val, digits = 1) {
    if (val === null || val === undefined || Number.isNaN(val)) return "--";
    return Number(val).toLocaleString("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }

  function fmtInt(val) {
    if (val === null || val === undefined || Number.isNaN(val)) return "--";
    return Math.round(Number(val)).toLocaleString("en-US");
  }

  function getPointAtYear(iso, yr) {
    const s = DATA.series[iso];
    if (!s) return null;
    const idx = s.years.indexOf(yr);
    if (idx === -1) return null;
    return {
      idx,
      gen: s.gen[idx],
      renPct: s.renPct[idx],
      lowCarbonPct: s.lowCarbonPct[idx],
      swPct: s.swPct[idx],
      ci: s.ci[idx],
      perCap: s.perCap[idx],
      nucPct: s.nucPct[idx],
      fossilPct: s.fossilPct[idx],
    };
  }

  function deriveArchetype(pt) {
    if (!pt) return "多元过渡型";
    if ((pt.renPct || 0) >= 60) return "绿电主导型";
    if ((pt.nucPct || 0) >= 30 && (pt.ci ?? 999) < 250) return "核电低碳型";
    if ((pt.swPct || 0) >= 20) return "风光转型型";
    if ((pt.fossilPct || 0) >= 60) return "化石主力型";
    return "多元过渡型";
  }

  function initStaticUI() {
    const m = DATA.meta;
    el.heroSpanTag.textContent = `${m.yearMin}–${m.yearMax} · ${m.sovereignCount2024} 国/地区`;

    el.quickChips.innerHTML = QUICK_ISOS.map(
      (iso) =>
        `<button type="button" class="entity-chip" data-iso="${iso}">${entityLabel(iso)}</button>`
    ).join("");

    const sortedIsos = Object.keys(DATA.entities).sort((a, b) => {
      if (a === "OWID_WRL") return -1;
      if (b === "OWID_WRL") return 1;
      return (DATA.entities[b].gen2024 || 0) - (DATA.entities[a].gen2024 || 0);
    });
    el.entitySelect.innerHTML = sortedIsos
      .map((iso) => {
        const e = DATA.entities[iso];
        const label =
          e.country_zh !== e.country ? `${e.country_zh} (${e.country})` : e.country;
        return `<option value="${iso}">${label}</option>`;
      })
      .join("");

    el.archetypeLegend.innerHTML = Object.entries(ARCHETYPE_COLORS)
      .map(
        ([name, color]) =>
          `<span class="arch-item"><i class="arch-dot" style="background:${color}"></i>${name}</span>`
      )
      .join("");

    // Growth headline callouts
    const gRen = DATA.growth2324.find((r) => r.key === "renewables");
    const gSol = DATA.growth2324.find((r) => r.key === "solar");
    if (gRen && gSol) {
      el.growthCallouts.innerHTML = `
        <div class="g-callout">
          <div class="g-callout-label">2024 全球可再生能源净增量</div>
          <div class="g-callout-val">+${fmtNum(gRen.world, 1)} TWh</div>
        </div>
        <div class="g-callout">
          <div class="g-callout-label">中国占全球绿电 / 光伏增量比</div>
          <div class="g-callout-val">${gRen.chinaSharePct}% / ${gSol.chinaSharePct}%</div>
        </div>
      `;
    }

    // Editorial insights list
    el.insightsGrid.innerHTML = DATA.insights
      .map(
        (ins, i) => `
      <div class="insight-row">
        <div class="insight-head">
          <span class="insight-tag">${INSIGHT_TAGS[i] || "关键洞察"}</span>
          <h3>${ins.title}</h3>
        </div>
        <p>${ins.detail}</p>
      </div>`
      )
      .join("");

    el.provenanceBox.innerHTML = `
      <div><strong>公开数据源：</strong>${m.sourceName}（上游整合自 ${m.upstream}）</div>
      <div><strong>原始地址：</strong><code>${m.sourceUrl}</code></div>
      <div><strong>数据处理口径：</strong>保留全球（<code>OWID_WRL</code>）及 2000–2024 年有有效发电记录的主权国家/地区（2024 年共 ${m.sovereignCount2024} 个，面板共 ${fmtInt(m.panelRows)} 条记录）；按规则派生风光合计占比与五类脱碳路径标签；抓取时间（UTC）：${m.fetchedAtUtc}。</div>
    `;

    el.schemaTableBody.innerHTML = DATA.schema
      .map(
        (f) => `
      <tr>
        <td class="col-name"><code>${f.name}</code></td>
        <td>${f.type}</td>
        <td>${f.unit}</td>
        <td>${f.description}</td>
      </tr>`
      )
      .join("");

    renderGrowthChart();
  }

  function renderHeroAndKPIs() {
    const iso = state.entity;
    const yr = state.year;
    const name = entityLabel(iso);
    document.querySelectorAll("[data-active-entity]").forEach((node) => {
      node.textContent = `${name} · ${yr}`;
    });
    el.ribbonEntityLabel.textContent = `${name} · ${yr}`;

    const cur = getPointAtYear(iso, yr);
    const prev = getPointAtYear(iso, yr - 1);
    const base2000 = getPointAtYear(iso, 2000);

    if (!cur) {
      el.kpiGen.textContent = "--";
      el.kpiGenDelta.textContent = "该年份暂无记录";
      el.kpiRen.textContent = "--";
      el.kpiSw.textContent = "--";
      el.kpiCi.textContent = "--";
      el.ribbonCleanTotal.textContent = "低碳电力占比 --";
      return;
    }

    // Update Hero Live Composition Ribbon
    const ren = cur.renPct ?? 0;
    const nuc = cur.nucPct ?? 0;
    const fos = cur.fossilPct ?? Math.max(0, 100 - ren - nuc);
    const sum = ren + nuc + fos || 100;
    el.segRen.style.width = `${(ren / sum) * 100}%`;
    el.segNuc.style.width = `${(nuc / sum) * 100}%`;
    el.segFos.style.width = `${(fos / sum) * 100}%`;
    el.segNuc.style.display = nuc > 0.2 ? "block" : "none";

    const cleanTot = cur.lowCarbonPct ?? ren + nuc;
    el.ribbonCleanTotal.textContent = `低碳电力合计 ${fmtNum(cleanTot, 1)}%`;
    el.ribRenVal.textContent = `${fmtNum(ren, 1)}%`;
    el.ribNucVal.textContent = `${fmtNum(nuc, 1)}%`;
    el.ribFosVal.textContent = `${fmtNum(fos, 1)}%`;

    // Telemetry headline & rows
    el.kpiGen.textContent = fmtNum(cur.gen, cur.gen >= 100 ? 1 : 2);
    if (prev && prev.gen > 0) {
      const yoy = ((cur.gen - prev.gen) / prev.gen) * 100;
      const sign = yoy >= 0 ? "+" : "";
      el.kpiGenDelta.textContent = `同比 ${yr - 1} 年 ${sign}${yoy.toFixed(1)}%`;
      el.kpiGenDelta.className = `tel-delta ${yoy >= 0 ? "is-positive" : "is-warn"}`;
    } else {
      el.kpiGenDelta.textContent = `基准年 ${yr}`;
      el.kpiGenDelta.className = "tel-delta";
    }

    el.kpiRen.textContent = `${fmtNum(cur.renPct, 1)}%`;
    if (base2000 && base2000.renPct !== null && cur.renPct !== null && yr > 2000) {
      const diff = cur.renPct - base2000.renPct;
      const sign = diff >= 0 ? "+" : "";
      el.kpiRenDelta.textContent = `较 2000 年 ${sign}${diff.toFixed(1)} 个百分点`;
      el.kpiRenDelta.className = `tel-row-sub ${diff >= 0 ? "is-positive" : "is-warn"}`;
    } else {
      el.kpiRenDelta.textContent = "水电、风电、光伏及其他";
      el.kpiRenDelta.className = "tel-row-sub";
    }

    el.kpiSw.textContent = `${fmtNum(cur.swPct, 1)}%`;
    if (prev && prev.swPct !== null && cur.swPct !== null) {
      const diff = cur.swPct - prev.swPct;
      const sign = diff >= 0 ? "+" : "";
      el.kpiSwDelta.textContent = `较上年 ${sign}${diff.toFixed(2)} 个百分点`;
      el.kpiSwDelta.className = `tel-row-sub ${diff >= 0 ? "is-positive" : ""}`;
    } else {
      el.kpiSwDelta.textContent = "光伏与风电合计占比";
      el.kpiSwDelta.className = "tel-row-sub";
    }

    el.kpiCi.textContent = cur.ci !== null ? `${fmtNum(cur.ci, 1)} g` : "--";
    if (base2000 && base2000.ci && cur.ci !== null && yr > 2000) {
      const pct = ((cur.ci - base2000.ci) / base2000.ci) * 100;
      const sign = pct >= 0 ? "+" : "";
      el.kpiCiDelta.textContent = `较 2000 年 ${sign}${pct.toFixed(1)}% (gCO₂/kWh)`;
      el.kpiCiDelta.className = `tel-row-sub ${pct <= 0 ? "is-positive" : "is-warn"}`;
    } else {
      el.kpiCiDelta.textContent = "gCO₂/kWh";
      el.kpiCiDelta.className = "tel-row-sub";
    }
  }

  function renderDossier() {
    const iso = state.entity;
    const yr = state.year;
    const s = DATA.series[iso];
    const name = entityLabel(iso);
    const idx = s ? s.years.indexOf(yr) : -1;

    if (!s || idx === -1) {
      el.dossierTitle.textContent = `${name} · 暂无该年记录`;
      el.dossierBars.innerHTML = "";
      return;
    }

    const pt = getPointAtYear(iso, yr);
    const arch = deriveArchetype(pt);
    el.dossierTitle.textContent = `${name} (${iso})`;
    el.dossierMeta.textContent = `${yr} 年八类电源精细构成 · 人均 ${pt.perCap !== null ? fmtInt(pt.perCap) + " kWh" : "--"}`;
    el.dossierBadge.textContent = arch;
    el.dossierBadge.style.color = ARCHETYPE_COLORS[arch];
    el.dossierBadge.style.background = ARCHETYPE_BG[arch];

    el.dossierBars.innerHTML = POWER_SOURCES.map((src) => {
      const pct = s[src.pctKey][idx] ?? 0;
      const twh = s[src.twhKey][idx];
      const barW = Math.min(100, Math.max(0, pct));
      return `
        <div class="d-bar-row">
          <span class="d-bar-name">${src.label}</span>
          <div class="d-bar-track">
            <div class="dossier-bar-fill" style="width:${barW}%;background:${src.color};"></div>
          </div>
          <span class="d-bar-num">${fmtNum(pct, 1)}% · ${twh !== null ? fmtNum(twh, 1) : "--"}</span>
        </div>`;
    }).join("");

    const base2000 = getPointAtYear(iso, 2000);
    const genMult =
      base2000 && base2000.gen > 0 ? `${(pt.gen / base2000.gen).toFixed(2)}×` : "--";
    const renShift =
      base2000 && base2000.renPct !== null && pt.renPct !== null
        ? `${pt.renPct - base2000.renPct >= 0 ? "+" : ""}${(pt.renPct - base2000.renPct).toFixed(1)} pp`
        : "--";
    const ciShift =
      base2000 && base2000.ci && pt.ci !== null
        ? `${pt.ci - base2000.ci <= 0 ? "" : "+"}${(((pt.ci - base2000.ci) / base2000.ci) * 100).toFixed(1)}%`
        : "--";

    el.dossierScorecard.innerHTML = `
      <div>
        <div class="sc-item-label">发电规模较 2000</div>
        <div class="sc-item-val">${genMult}</div>
      </div>
      <div>
        <div class="sc-item-label">可再生份额变化</div>
        <div class="sc-item-val">${renShift}</div>
      </div>
      <div>
        <div class="sc-item-label">碳强度变化</div>
        <div class="sc-item-val">${ciShift}</div>
      </div>
    `;
  }

  function renderMixChart() {
    const iso = state.entity;
    const s = DATA.series[iso];
    const name = entityLabel(iso);
    const isPct = state.mixMode === "pct";

    el.mixChartTitle.textContent = `电源结构 25 年演变轨迹 (${s.years[0]}–${s.years[s.years.length - 1]})`;
    el.mixChartSub.textContent = `当前对象：${name} · ${isPct ? "百分比结构 (%)" : "绝对发电量 (TWh)"} · 虚线标示 ${state.year} 年`;

    const seriesList = POWER_SOURCES.map((src, idx) => {
      const arr = s[isPct ? src.pctKey : src.twhKey];
      const baseSeries = {
        name: src.label,
        type: "line",
        stack: "total",
        smooth: 0.22,
        symbol: "none",
        lineStyle: { width: 1.3, color: src.color },
        itemStyle: { color: src.color },
        areaStyle: { opacity: 0.88, color: src.color },
        emphasis: { focus: "series" },
        data: arr.map((v) => (v === null ? 0 : v)),
      };
      if (idx === 0) {
        baseSeries.markLine = {
          symbol: "none",
          silent: true,
          lineStyle: { color: "#0f222a", width: 1.6, type: "dashed" },
          label: {
            formatter: `${state.year}`,
            position: "insideEndTop",
            color: "#0f222a",
            fontWeight: 700,
            fontSize: 11,
          },
          data: [{ xAxis: String(state.year) }],
        };
      }
      return baseSeries;
    });

    charts.mix.setOption(
      {
        animationDuration: 350,
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "line" },
          backgroundColor: "rgba(255,255,255,0.98)",
          borderColor: "#b6c8d0",
          textStyle: { color: "#0f222a", fontSize: 12 },
          valueFormatter: (v) =>
            isPct ? `${Number(v).toFixed(1)}%` : `${fmtNum(v, 1)} TWh`,
        },
        legend: {
          top: 0,
          left: 0,
          itemWidth: 11,
          itemHeight: 8,
          textStyle: { fontSize: 11.5, color: "#344a54" },
        },
        grid: { left: 48, right: 18, top: 40, bottom: 26 },
        xAxis: {
          type: "category",
          boundaryGap: false,
          data: s.years.map(String),
          axisLine: { lineStyle: { color: "#b6c8d0" } },
          axisLabel: { color: "#49616c", fontSize: 11 },
        },
        yAxis: {
          type: "value",
          max: isPct ? 100 : null,
          splitLine: { lineStyle: { color: "#e5eef2", type: "dashed" } },
          axisLabel: {
            color: "#49616c",
            fontSize: 11,
            formatter: isPct ? "{value}%" : "{value}",
          },
        },
        series: seriesList,
      },
      true
    );
  }

  function renderQuadChart() {
    const yrStr = String(state.year);
    const rows = DATA.byYear[yrStr] || [];
    el.quadChartTitle.textContent = `全球脱碳路径四象限气泡图 (${state.year} 年)`;

    const grouped = {};
    Object.keys(ARCHETYPE_COLORS).forEach((k) => (grouped[k] = []));

    let maxGen = 1;
    rows.forEach((r) => {
      if (r[1] > maxGen) maxGen = r[1];
    });

    rows.forEach((r) => {
      const [iso, gen, renPct, swPct, ci, perCap, nucPct, fossilPct, arch] = r;
      if (renPct === null || ci === null) return;
      const isFocused = iso === state.entity;
      const hasCustomLabel = Object.prototype.hasOwnProperty.call(
        BUBBLE_LABEL_PLACEMENT,
        iso
      );
      const showLabel = isFocused || (hasCustomLabel && gen >= 120);
      const size = Math.max(6, Math.min(50, Math.sqrt(gen / maxGen) * 50));
      const labelPos = BUBBLE_LABEL_PLACEMENT[iso] || "top";

      grouped[arch].push({
        value: [renPct, ci, gen, swPct, nucPct, perCap],
        iso,
        name: entityLabel(iso),
        archetype: arch,
        symbolSize: isFocused ? Math.max(size, 18) : size,
        itemStyle: {
          color: ARCHETYPE_COLORS[arch],
          opacity: isFocused ? 0.96 : 0.74,
          borderColor: isFocused ? "#0f222a" : "#ffffff",
          borderWidth: isFocused ? 2.5 : 1.0,
        },
        label: {
          show: showLabel,
          position: labelPos,
          distance: 5,
          formatter: () => entityLabel(iso),
          fontSize: isFocused ? 12 : 11,
          fontWeight: isFocused ? 700 : 600,
          color: "#0f222a",
        },
      });
    });

    const series = Object.entries(grouped).map(([arch, pts], idx) => {
      const s = {
        name: arch,
        type: "scatter",
        data: pts,
        emphasis: {
          scale: 1.15,
          itemStyle: { borderColor: "#0f222a", borderWidth: 2.2, opacity: 1 },
        },
      };
      if (idx === 0) {
        s.markLine = {
          symbol: "none",
          silent: true,
          lineStyle: { color: "#8da2ac", type: "dashed", width: 1.2 },
          label: { show: false },
          data: [{ xAxis: 40 }, { yAxis: 350 }],
        };
        s.markArea = {
          silent: true,
          data: [
            [
              {
                xAxis: 40,
                yAxis: 0,
                itemStyle: { color: "rgba(22, 121, 76, 0.045)" },
              },
              { xAxis: 100, yAxis: 350 },
            ],
            [
              {
                xAxis: 0,
                yAxis: 0,
                itemStyle: { color: "rgba(91, 75, 138, 0.04)" },
              },
              { xAxis: 40, yAxis: 350 },
            ],
          ],
        };
      }
      return s;
    });

    charts.quad.setOption(
      {
        animationDuration: 300,
        tooltip: {
          trigger: "item",
          backgroundColor: "rgba(255,255,255,0.98)",
          borderColor: "#b6c8d0",
          textStyle: { color: "#0f222a", fontSize: 12 },
          formatter: (p) => {
            const d = p.data;
            const [ren, ci, gen, sw, nuc] = d.value;
            return `
              <div style="font-weight:700;margin-bottom:4px;">${d.name} (${d.iso}) · ${d.archetype}</div>
              <div>总发电量：<b>${fmtNum(gen, 1)} TWh</b></div>
              <div>可再生占比：<b>${fmtNum(ren, 1)}%</b>（风光 ${fmtNum(sw, 1)}%）</div>
              <div>核电占比：<b>${fmtNum(nuc, 1)}%</b></div>
              <div>碳强度：<b>${fmtNum(ci, 1)} gCO₂/kWh</b></div>
            `;
          },
        },
        grid: { left: 54, right: 24, top: 38, bottom: 42 },
        xAxis: {
          name: "可再生能源占比 (%)",
          nameLocation: "middle",
          nameGap: 26,
          nameTextStyle: { color: "#344a54", fontSize: 12 },
          min: 0,
          max: 100,
          splitLine: { lineStyle: { color: "#e5eef2", type: "dashed" } },
          axisLabel: { color: "#49616c", fontSize: 11, formatter: "{value}%" },
        },
        yAxis: {
          name: "碳强度 (gCO₂/kWh)",
          nameGap: 12,
          nameTextStyle: { color: "#344a54", fontSize: 12, padding: [0, 0, 0, 16] },
          min: 0,
          max: 950,
          splitLine: { lineStyle: { color: "#e5eef2", type: "dashed" } },
          axisLabel: { color: "#49616c", fontSize: 11 },
        },
        graphic: [
          {
            type: "text",
            right: 32,
            top: 265,
            style: {
              text: "绿电低碳区",
              fill: "#16794c",
              font: "600 11.5px 'Microsoft YaHei', sans-serif",
            },
          },
          {
            type: "text",
            left: 62,
            bottom: 50,
            style: {
              text: "核电低碳区",
              fill: "#5b4b8a",
              font: "600 11.5px 'Microsoft YaHei', sans-serif",
            },
          },
          {
            type: "text",
            left: 62,
            top: 44,
            style: {
              text: "化石高碳区",
              fill: "#49616c",
              font: "600 11.5px 'Microsoft YaHei', sans-serif",
            },
          },
        ],
        series,
      },
      true
    );
  }

  function renderRankChart() {
    const yrStr = String(state.year);
    const raw = DATA.byYear[yrStr] || [];
    const metric = state.rankMetric;

    const metaMap = {
      gen: { idx: 1, title: "总发电量", unit: "TWh", minGen: 0, digits: 0 },
      renPct: { idx: 2, title: "可再生能源占比", unit: "%", minGen: 50, digits: 1 },
      swPct: { idx: 3, title: "风光合计占比", unit: "%", minGen: 50, digits: 1 },
      ci: { idx: 4, title: "度电碳强度", unit: "g", minGen: 50, digits: 1 },
      perCap: { idx: 5, title: "人均年发电量", unit: "kWh", minGen: 50, digits: 0 },
    }[metric];

    el.rankChartTitle.textContent = `全球主要经济体 ${metaMap.title} Top 15 (${state.year} 年)`;
    el.rankChartSub.textContent =
      metaMap.minGen > 0
        ? `仅纳入年发电量 ≥ ${metaMap.minGen} TWh 经济体以排除微型电网干扰 · 点击柱条聚焦国家`
        : "覆盖全部主权国家/地区 · 点击柱条切换焦点国家";

    const filtered = raw
      .filter((r) => r[1] >= metaMap.minGen && r[metaMap.idx] !== null)
      .sort((a, b) => b[metaMap.idx] - a[metaMap.idx])
      .slice(0, 15)
      .reverse();

    const labels = filtered.map((r) => entityLabel(r[0]));
    const values = filtered.map((r) => ({
      value: r[metaMap.idx],
      iso: r[0],
      archetype: r[8],
      itemStyle: {
        color: r[0] === state.entity ? "#0d7480" : ARCHETYPE_COLORS[r[8]] || "#49616c",
        borderColor: r[0] === state.entity ? "#0f222a" : "transparent",
        borderWidth: r[0] === state.entity ? 1.5 : 0,
        borderRadius: [0, 4, 4, 0],
      },
    }));

    charts.rank.setOption(
      {
        animationDuration: 300,
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          backgroundColor: "rgba(255,255,255,0.98)",
          borderColor: "#b6c8d0",
          textStyle: { color: "#0f222a", fontSize: 12 },
          formatter: (params) => {
            const p = params[0];
            const valStr =
              metaMap.digits === 0 ? fmtInt(p.value) : fmtNum(p.value, metaMap.digits);
            return `<b>${p.name}</b> (${p.data.archetype})<br/>${metaMap.title}：<b>${valStr} ${metaMap.unit}</b>`;
          },
        },
        grid: { left: 94, right: 66, top: 8, bottom: 24 },
        xAxis: {
          type: "value",
          splitLine: { lineStyle: { color: "#e5eef2", type: "dashed" } },
          axisLabel: { color: "#49616c", fontSize: 11 },
        },
        yAxis: {
          type: "category",
          data: labels,
          axisLine: { lineStyle: { color: "#b6c8d0" } },
          axisTick: { show: false },
          axisLabel: { color: "#0f222a", fontSize: 11.8, fontWeight: 500 },
        },
        series: [
          {
            type: "bar",
            barWidth: "62%",
            data: values,
            label: {
              show: true,
              position: "right",
              fontSize: 11,
              color: "#344a54",
              formatter: (p) => {
                const v =
                  metaMap.digits === 0 ? fmtInt(p.value) : fmtNum(p.value, metaMap.digits);
                return `${v}${metaMap.unit === "%" ? "%" : ""}`;
              },
            },
          },
        ],
      },
      true
    );
  }

  function renderGrowthChart() {
    const g = DATA.growth2324.slice().reverse();
    const cats = g.map((r) => r.label);

    const seriesDefs = [
      { name: "中国", key: "china", color: "#0d7480" },
      { name: "美国", key: "usa", color: "#2563eb" },
      { name: "印度", key: "india", color: "#f0a500" },
      { name: "世界其他地区", key: "row", color: "#8da2ac" },
    ];

    charts.growth.setOption({
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: "rgba(255,255,255,0.98)",
        borderColor: "#b6c8d0",
        textStyle: { color: "#0f222a", fontSize: 12 },
        formatter: (params) => {
          const idx = params[0].dataIndex;
          const row = g[idx];
          const lines = params
            .map(
              (p) =>
                `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color};margin-right:6px;"></span>${p.seriesName}：<b>${p.value >= 0 ? "+" : ""}${fmtNum(p.value, 1)} TWh</b>`
            )
            .join("<br/>");
          return `<div style="font-weight:700;margin-bottom:4px;">${row.label}（全球合计 +${fmtNum(row.world, 1)} TWh）</div>${lines}<div style="margin-top:4px;color:#0d7480;font-weight:700;">中国占全球增量：${row.chinaSharePct}%</div>`;
        },
      },
      legend: {
        top: 0,
        left: 0,
        itemWidth: 11,
        itemHeight: 8,
        textStyle: { fontSize: 11.5, color: "#344a54" },
      },
      grid: { left: 106, right: 64, top: 32, bottom: 26 },
      xAxis: {
        type: "value",
        name: "TWh",
        nameTextStyle: { color: "#49616c", fontSize: 11 },
        splitLine: { lineStyle: { color: "#e5eef2", type: "dashed" } },
        axisLabel: { color: "#49616c", fontSize: 11 },
      },
      yAxis: {
        type: "category",
        data: cats,
        axisLine: { lineStyle: { color: "#b6c8d0" } },
        axisTick: { show: false },
        axisLabel: { color: "#0f222a", fontSize: 11.8, fontWeight: 600 },
      },
      series: seriesDefs.map((sd, idx) => ({
        name: sd.name,
        type: "bar",
        stack: "growth",
        barWidth: "54%",
        itemStyle: { color: sd.color },
        data: g.map((r) => r[sd.key]),
        label:
          idx === 0
            ? {
                show: true,
                position: "inside",
                color: "#ffffff",
                fontSize: 10.5,
                fontWeight: 700,
                formatter: (p) =>
                  g[p.dataIndex].china >= 160 ? `${g[p.dataIndex].chinaSharePct}%` : "",
              }
            : idx === seriesDefs.length - 1
            ? {
                show: true,
                position: "right",
                color: "#0f222a",
                fontSize: 11,
                fontWeight: 600,
                formatter: (p) =>
                  `+${fmtNum(g[p.dataIndex].world, 0)} (${g[p.dataIndex].chinaSharePct}%中)`,
              }
            : undefined,
      })),
    });
  }

  function getFilteredSortedTableRows() {
    const raw = DATA.byYear[String(state.year)] || [];
    const q = state.searchQuery.trim().toLowerCase();
    const archFilter = state.archetypeFilter;

    const mapped = raw.map((r) => {
      const ent = DATA.entities[r[0]] || { country: r[0], country_zh: r[0] };
      return {
        iso: r[0],
        country: ent.country,
        country_zh: ent.country_zh,
        gen: r[1],
        renPct: r[2],
        swPct: r[3],
        ci: r[4],
        perCap: r[5],
        nucPct: r[6],
        fossilPct: r[7],
        archetype: r[8],
      };
    });

    const filtered = mapped.filter((row) => {
      if (archFilter !== "ALL" && row.archetype !== archFilter) return false;
      if (q) {
        const hit =
          row.country_zh.toLowerCase().includes(q) ||
          row.country.toLowerCase().includes(q) ||
          row.iso.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    const col = state.sortCol;
    const dir = state.sortDir === "asc" ? 1 : -1;
    filtered.sort((a, b) => {
      const va = a[col];
      const vb = b[col];
      if (va === null && vb === null) return 0;
      if (va === null) return 1;
      if (vb === null) return -1;
      if (typeof va === "string") return va.localeCompare(vb, "zh-CN") * dir;
      return (va - vb) * dir;
    });

    return { total: mapped.length, rows: filtered };
  }

  function renderTable() {
    const { total, rows } = getFilteredSortedTableRows();
    el.tableCountBadge.textContent = `${rows.length}`;

    if (rows.length === 0) {
      el.countryTableBody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:24px;color:#49616c;">没有匹配的记录，请调整搜索关键词或脱碳路径筛选条件。</td></tr>`;
    } else {
      el.countryTableBody.innerHTML = rows
        .map((r) => {
          const isFocused = r.iso === state.entity;
          const subEn =
            r.country_zh !== r.country
              ? `<span class="sub-en">${r.country}</span>`
              : "";
          const badgeColor = ARCHETYPE_COLORS[r.archetype] || "#344a54";
          const badgeBg = ARCHETYPE_BG[r.archetype] || "#e9f0f3";
          return `
            <tr data-iso="${r.iso}" class="${isFocused ? "is-focused" : ""}">
              <td class="col-name">${r.country_zh}${subEn}</td>
              <td><span class="iso-code">${r.iso}</span></td>
              <td class="num">${fmtNum(r.gen, r.gen >= 100 ? 1 : 2)}</td>
              <td class="num">${fmtNum(r.renPct, 1)}%</td>
              <td class="num">${fmtNum(r.swPct, 1)}%</td>
              <td class="num">${fmtNum(r.nucPct, 1)}%</td>
              <td class="num">${fmtNum(r.fossilPct, 1)}%</td>
              <td class="num">${r.ci !== null ? fmtNum(r.ci, 1) : "--"}</td>
              <td class="num">${r.perCap !== null ? fmtInt(r.perCap) : "--"}</td>
              <td><span class="arch-badge" style="color:${badgeColor};background:${badgeBg};">${r.archetype}</span></td>
            </tr>
          `;
        })
        .join("");
    }

    el.tableFooterInfo.innerHTML = `
      <span>当前年份：<b>${state.year} 年</b> · 显示 <b>${rows.length}</b> / ${total} 个主权国家或地区</span>
      <span>提示：点击任意表格行可在上方图表中联动聚焦该国</span>
    `;
  }

  function exportFilteredCsv() {
    const { rows } = getFilteredSortedTableRows();
    const headers = [
      "year",
      "iso_code",
      "country_zh",
      "country",
      "electricity_generation_twh",
      "renewables_share_pct",
      "solar_wind_share_pct",
      "nuclear_share_pct",
      "fossil_share_pct",
      "carbon_intensity_gco2_kwh",
      "per_capita_kwh",
      "archetype",
    ];
    const csvLines = [headers.join(",")];
    rows.forEach((r) => {
      const vals = [
        state.year,
        r.iso,
        `"${String(r.country_zh).replace(/"/g, '""')}"`,
        `"${String(r.country).replace(/"/g, '""')}"`,
        r.gen ?? "",
        r.renPct ?? "",
        r.swPct ?? "",
        r.nucPct ?? "",
        r.fossilPct ?? "",
        r.ci ?? "",
        r.perCap ?? "",
        r.archetype,
      ];
      csvLines.push(vals.join(","));
    });
    const blob = new Blob(["\uFEFF" + csvLines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `global_electricity_${state.year}_filtered.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function syncEntityControls() {
    el.entitySelect.value = state.entity;
    el.quickChips.querySelectorAll(".entity-chip").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.iso === state.entity);
    });
  }

  function syncYearControls() {
    el.yearSlider.value = String(state.year);
    el.yearValue.textContent = String(state.year);
  }

  function setEntity(iso) {
    if (!DATA.series[iso]) return;
    state.entity = iso;
    syncEntityControls();
    renderHeroAndKPIs();
    renderDossier();
    renderMixChart();
    renderQuadChart();
    renderRankChart();
    renderTable();
  }

  function setYear(yr) {
    state.year = Math.max(2000, Math.min(2024, Number(yr)));
    syncYearControls();
    renderHeroAndKPIs();
    renderDossier();
    renderMixChart();
    renderQuadChart();
    renderRankChart();
    renderTable();
  }

  function stopPlayback() {
    state.playing = false;
    if (state.playTimer) {
      clearInterval(state.playTimer);
      state.playTimer = null;
    }
    el.playBtn.classList.remove("is-playing");
    el.playLabel.textContent = "播放演变";
    el.playIcon.innerHTML = '<path d="M4 3.2L13 8L4 12.8V3.2Z" fill="currentColor" />';
  }

  function togglePlayback() {
    if (state.playing) {
      stopPlayback();
      return;
    }
    state.playing = true;
    el.playBtn.classList.add("is-playing");
    el.playLabel.textContent = "暂停";
    el.playIcon.innerHTML =
      '<rect x="3.5" y="3" width="3" height="10" rx="0.6" fill="currentColor"/><rect x="9.5" y="3" width="3" height="10" rx="0.6" fill="currentColor"/>';

    if (state.year >= 2024) {
      setYear(2000);
    }
    state.playTimer = setInterval(() => {
      if (state.year >= 2024) {
        stopPlayback();
        return;
      }
      setYear(state.year + 1);
    }, 450);
  }

  function bindEvents() {
    el.quickChips.addEventListener("click", (e) => {
      const btn = e.target.closest(".entity-chip");
      if (btn) setEntity(btn.dataset.iso);
    });

    el.entitySelect.addEventListener("change", (e) => {
      setEntity(e.target.value);
    });

    el.yearSlider.addEventListener("input", (e) => {
      if (state.playing) stopPlayback();
      setYear(e.target.value);
    });

    el.playBtn.addEventListener("click", togglePlayback);

    document.getElementById("mixModeToggle").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.mixMode = btn.dataset.mode;
      e.currentTarget
        .querySelectorAll(".seg-btn")
        .forEach((b) => b.classList.toggle("is-active", b === btn));
      renderMixChart();
    });

    document.getElementById("rankMetricToggle").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      state.rankMetric = btn.dataset.metric;
      e.currentTarget
        .querySelectorAll(".seg-btn")
        .forEach((b) => b.classList.toggle("is-active", b === btn));
      renderRankChart();
    });

    charts.quad.on("click", (params) => {
      if (params.data && params.data.iso) {
        setEntity(params.data.iso);
      }
    });

    charts.rank.on("click", (params) => {
      if (params.data && params.data.iso) {
        setEntity(params.data.iso);
      }
    });

    el.tableSearch.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderTable();
    });

    el.archetypeFilter.addEventListener("change", (e) => {
      state.archetypeFilter = e.target.value;
      renderTable();
    });

    el.exportCsvBtn.addEventListener("click", exportFilteredCsv);

    document.querySelectorAll("#countryTable thead th.sortable").forEach((th) => {
      th.addEventListener("click", () => {
        const col = th.dataset.sort;
        if (state.sortCol === col) {
          state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
        } else {
          state.sortCol = col;
          state.sortDir =
            col === "country_zh" || col === "iso" || col === "archetype"
              ? "asc"
              : "desc";
        }
        document.querySelectorAll("#countryTable thead th .sort-ind").forEach((s) => {
          s.textContent = "";
        });
        th.querySelector(".sort-ind").textContent =
          state.sortDir === "desc" ? "▼" : "▲";
        renderTable();
      });
    });

    el.countryTableBody.addEventListener("click", (e) => {
      const tr = e.target.closest("tr[data-iso]");
      if (tr) {
        setEntity(tr.dataset.iso);
      }
    });

    el.tabDataBtn.addEventListener("click", () => {
      el.tabDataBtn.classList.add("is-active");
      el.tabSchemaBtn.classList.remove("is-active");
      el.tabDataBtn.setAttribute("aria-selected", "true");
      el.tabSchemaBtn.setAttribute("aria-selected", "false");
      el.tabDataPane.hidden = false;
      el.tabSchemaPane.hidden = true;
      el.tableControls.style.display = "flex";
    });

    el.tabSchemaBtn.addEventListener("click", () => {
      el.tabSchemaBtn.classList.add("is-active");
      el.tabDataBtn.classList.remove("is-active");
      el.tabSchemaBtn.setAttribute("aria-selected", "true");
      el.tabDataBtn.setAttribute("aria-selected", "false");
      el.tabSchemaPane.hidden = false;
      el.tabDataPane.hidden = true;
      el.tableControls.style.display = "none";
    });

    window.addEventListener("resize", () => {
      Object.values(charts).forEach((c) => c.resize());
    });
  }

  initStaticUI();
  bindEvents();
  syncEntityControls();
  syncYearControls();
  renderHeroAndKPIs();
  renderDossier();
  renderMixChart();
  renderQuadChart();
  renderRankChart();
  renderTable();
})();
