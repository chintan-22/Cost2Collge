// main.js — loads the data, builds controls and wires the views together.

import { DATA_FILES, METRICS, SECTORS, SIZE_BUCKETS, MAX_PINNED, PAIR_PRESETS, buildScales } from "./config.js";
import { state, on, isVisible, setFilters, setHovered, togglePin, clearPins, setActivePair, setBrushed } from "./state.js";
import { createSplom } from "./splom.js";
import { createFocused } from "./focused.js";
import { createCompare } from "./compare.js";
import { createFields, buildProgramScales } from "./fields.js";
import { createTour } from "./tour.js";
import { createStory } from "./story.js";
import { LEGEND, renderLegend } from "./legend.js";

const num = (v) => (v === "" || v == null ? null : +v);

function parseInstitution(d) {
  return {
    UNITID: d.UNITID, // kept as a string so it matches the programs file
    name: d.institution_name,
    city: d.city,
    state: d.state,
    sector: d.sector,
    enrollment: num(d.undergrad_enrollment),
    net_price: num(d.net_price),
    median_debt: num(d.median_debt),
    completion_rate: num(d.completion_rate),
    median_earnings_5yr: num(d.median_earnings_5yr),
  };
}

// Programs: sector/city come from the institution file via UNITID, because the
// sector column in programs_bachelors_*.csv is "Other/Unknown" for every row.
function parseProgram(instLookup) {
  return (d) => {
    const debt = num(d.program_median_debt);
    const earnings = num(d.program_median_earnings_5yr);
    if (debt == null || earnings == null) return null; // d3.csv drops nulls
    const inst = instLookup.get(d.UNITID);
    return {
      UNITID: d.UNITID,
      cip: d.CIPCODE,
      field: d.field_of_study.replace(/\.$/, ""),
      debt,
      earnings,
      completers: num(d.completer_count_1),
      name: d.institution_name || inst?.name,
      city: inst?.city || "",
      state: inst?.state || d.state,
      sector: inst?.sector || d.sector,
      enrollment: inst?.enrollment ?? null, // lets the size filter apply to programs
    };
  };
}

// ------------------------------------------------------------------ tooltip
function createTooltip(el) {
  const tip = d3.select(el);
  return {
    show(event, d, extra = "") {
      this.showHtml(event, `
        <div class="tt-name">${d.name}</div>
        <div class="tt-sub">${d.city}, ${d.state} · ${d.sector}</div>
        <dl>${METRICS.map((m) => `<dt>${m.label}</dt><dd>${m.fmt(d[m.key])}</dd>`).join("")}</dl>
        ${extra ? `<div class="tt-extra">${extra}</div>` : ""}
        <div class="tt-hint">${state.pinned.includes(d.UNITID) ? "Click to unpin" : "Click to pin"}</div>`);
    },
    showHtml(event, html) {
      tip.html(html);
      const box = el.getBoundingClientRect();
      let x = event.clientX + 14;
      let y = event.clientY + 14;
      if (x + box.width > window.innerWidth - 8) x = event.clientX - box.width - 14;
      if (y + box.height > window.innerHeight - 8) y = event.clientY - box.height - 14;
      tip.style("left", `${x}px`).style("top", `${y}px`).classed("visible", true);
    },
    hide() {
      tip.classed("visible", false);
    },
  };
}

// --------------------------------------------------------------- controls
// Header dropdowns: State, Sector, Institution size (+ Field of study, owned by Viz 4)
function buildControls(data, resetAll) {
  const allSectors = () => new Set(SECTORS.map((s) => s.key));

  const states = Array.from(new Set(data.map((d) => d.state))).sort();
  d3.select("#state-filter").selectAll("option").data(["All", ...states]).join("option")
    .attr("value", (s) => s).text((s) => (s === "All" ? "All states" : s));
  d3.select("#state-filter").on("change", (e) => setFilters({ state: e.target.value }));

  d3.select("#sector-filter").selectAll("option")
    .data([{ key: "All", label: "All sectors" }, ...SECTORS]).join("option")
    .attr("value", (s) => s.key).text((s) => s.label);
  d3.select("#sector-filter").on("change", (e) => {
    const v = e.target.value;
    setFilters({ sectors: v === "All" ? allSectors() : new Set([v]) });
  });

  d3.select("#size-filter").selectAll("option")
    .data([{ key: "All", label: "All sizes" }, ...SIZE_BUCKETS]).join("option")
    .attr("value", (b) => b.key).text((b) => b.label);
  d3.select("#size-filter").on("change", (e) => setFilters({ size: e.target.value }));

  d3.select("#reset").on("click", resetAll);

  // keep the dropdowns in step when filters change from code (Reset, the example)
  on("filters", () => {
    const f = state.filters;
    d3.select("#state-filter").property("value", f.state);
    d3.select("#size-filter").property("value", f.size);
    d3.select("#sector-filter").property("value", f.sectors.size === SECTORS.length ? "All" : [...f.sectors][0]);
  });
}

/**
 * One-line legends above plots 1 and 2. They show only what is on screen:
 * the college types the filters allow, grey dots only while a selection
 * exists, and the best-deals line only when it is switched on.
 */
function updateLegends() {
  const sectors = LEGEND.sectors().filter((it, i) => state.filters.sectors.has(SECTORS[i].key));
  const selection = state.brushed ? [LEGEND.notSelected] : [];
  const frontierOn = d3.select("#pareto-toggle").property("checked");
  renderLegend(document.getElementById("legend-1"), [[...sectors, ...selection], [LEGEND.pinned], [LEGEND.histBars]]);
  renderLegend(document.getElementById("legend-2"), [[...sectors, ...selection], [LEGEND.pinned], frontierOn ? [LEGEND.frontier] : []]);
}

// ------------------------------------------- Viz 2 controls (metric pair)
function buildPairControls(focused) {
  const samePair = (a, b) => a[0] === b[0] && a[1] === b[1];

  const presets = d3.select("#pair-presets").selectAll("button").data(PAIR_PRESETS).join("button")
    .attr("type", "button")
    .attr("class", "seg")
    .text((p) => p.label)
    .on("click", (e, p) => setActivePair(p.pair));

  const fill = (sel) => sel.selectAll("option").data(METRICS).join("option")
    .attr("value", (m) => m.key).text((m) => m.label);
  const xSel = d3.select("#x-select").call(fill);
  const ySel = d3.select("#y-select").call(fill);

  // picking the same metric on both axes swaps them instead
  xSel.on("change", (e) => {
    const [x, y] = state.activePair;
    const nx = e.target.value;
    setActivePair([nx, nx === y ? x : y]);
  });
  ySel.on("change", (e) => {
    const [x, y] = state.activePair;
    const ny = e.target.value;
    setActivePair([ny === x ? y : x, ny]);
  });

  d3.select("#pareto-toggle").on("change", (e) => {
    focused.setShowFrontier(e.target.checked);
    updateLegends();
  });

  const sync = () => {
    presets.attr("aria-pressed", (p) => samePair(p.pair, state.activePair));
    xSel.property("value", state.activePair[0]);
    ySel.property("value", state.activePair[1]);
  };
  on("pair", sync);
  sync();
}

function updateFrontierNote(frontier) {
  const note = d3.select("#frontier-note");
  if (!frontier) return note.text("");
  note.html(`<b>${frontier.length}</b> colleges are on the best-deals line: no other college shown beats them on both. ` +
    `It shows trade-offs, not a ranking.`);
}

// ---------------------------------------------------------- status + panels
function updateStatus(data) {
  const shown = data.filter(isVisible).length;
  const br = state.brushed;
  const brushedCount = br ? data.filter((d) => isVisible(d) && br.has(d.UNITID)).length : 0;
  d3.select("#status").html(
    `Showing <strong>${shown.toLocaleString()}</strong> of ${data.length.toLocaleString()} colleges` +
    (br ? ` · <strong>${brushedCount.toLocaleString()}</strong> selected` : ""));
}

/** Pinned bar under the header: one chip per pinned college (× unpins). */
function updatePinnedPanel(byId) {
  const rows = state.pinned.map((id) => byId.get(id)).filter(Boolean);
  d3.select("#pinned-count").text(`${rows.length}/${MAX_PINNED}`);
  d3.select("#pinned-empty").style("display", rows.length ? "none" : null);
  const sectorVar = Object.fromEntries(SECTORS.map((s) => [s.key, s.cssVar]));

  d3.select("#pinned-list").selectAll("li").data(rows, (d) => d.UNITID).join("li")
    .attr("class", "pin-chip")
    .attr("title", (d) => `${d.name} — ${d.city}, ${d.state}`)
    .html((d, i) => `
      <span class="pin-badge sm">${i + 1}</span>
      <span class="swatch" style="background:var(${sectorVar[d.sector]})"></span>
      <span class="pin-name">${d.name}</span>
      <button type="button" class="unpin" aria-label="Unpin ${d.name}">×</button>`)
    .on("mouseenter", (e, d) => setHovered(d.UNITID))
    .on("mouseleave", () => setHovered(null))
    .call((li) => li.select("button.unpin").on("click", (e, d) => togglePin(d.UNITID)));
}

const TABLE_LIMIT = 100;
function updateBrushTable(data) {
  const br = state.brushed;
  const rows = br
    ? data.filter((d) => isVisible(d) && br.has(d.UNITID))
      .sort((a, b) => d3.descending(a.median_earnings_5yr, b.median_earnings_5yr))
    : [];
  d3.select("#table-empty").style("display", br ? "none" : null)
    .text("Drag a box on plot 1 or 2 to list those colleges here.");
  d3.select("#brush-table").style("display", br ? null : "none");
  d3.select("#table-note").text(
    !br ? "" : rows.length > TABLE_LIMIT
      ? `Top ${TABLE_LIMIT} of ${rows.length}, highest pay first. Click a row to pin it.`
      : `${rows.length} colleges, highest pay first. Click a row to pin it.`);

  d3.select("#brush-table tbody").selectAll("tr").data(rows.slice(0, TABLE_LIMIT), (d) => d.UNITID).join("tr")
    .classed("is-pinned", (d) => state.pinned.includes(d.UNITID))
    .html((d) => `<td>${d.name}<span class="td-sub">${d.state} · ${d.sector}</span></td>` +
      METRICS.map((m) => `<td class="num">${m.fmt(d[m.key])}</td>`).join(""))
    .on("mouseenter", (e, d) => setHovered(d.UNITID))
    .on("mouseleave", () => setHovered(null))
    .on("click", (e, d) => {
      if (!togglePin(d.UNITID)) flash("You can pin up to 4 colleges. Unpin one first.");
    });
}

let flashTimer;
function flash(msg) {
  const el = d3.select("#message").text(msg).classed("visible", true);
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => el.classed("visible", false), 2600);
}

// ------------------------------------------------------------------- init
let programsPromise;
let resolveFields;
const fieldsReady = new Promise((r) => { resolveFields = r; });

async function initFields(data, tooltip) {
  const card = d3.select("#fields");
  card.html('<p class="empty">Loading field-of-study data…</p>');
  let instAll, text;
  try {
    [instAll, text] = await programsPromise;
  } catch (err) {
    card.html(`<p class="error">Could not load <code>${DATA_FILES.programs}</code>.</p>`);
    console.error(err);
    return;
  }
  card.html("");
  // lookup over ALL cleaned institutions (some metrics may be missing)
  const instById = new Map(instAll.map((d) => [d.UNITID, d]));
  const programs = d3.csvParse(text, parseProgram(instById));
  const scales = buildProgramScales(programs, data); // inst squares are drawn only for pinnable colleges

  const fields = createFields(document.getElementById("fields"), programs, scales, {
    mode: "#field-mode",
    fieldSelect: "#field-select",
    fieldWrap: null, // the field dropdown lives in the header and is always shown
    collegeSelect: "#college-select",
    collegeWrap: "#college-select-wrap",
    instToggle: "#inst-toggle",
    legend: "#legend-4",
    note: "#fields-note",
  }, {
    tooltip,
    onMessage: flash,
    instById,
    pinnableIds: new Set(data.map((d) => d.UNITID)),
  });
  resolveFields(fields);
}

async function init() {
  let raw;
  try {
    raw = await d3.csv(DATA_FILES.institutions, parseInstitution);
    // program data loads in the background; Viz 4 renders when it arrives
    programsPromise = Promise.all([
      d3.csv(DATA_FILES.institutionsAll, parseInstitution),
      d3.text(DATA_FILES.programs),
    ]);
  } catch (err) {
    d3.select("#splom").html(`<p class="error">Could not load <code>${DATA_FILES.institutions}</code>. Start a local server in this folder (see README) instead of opening the HTML file directly.</p>`);
    console.error(err);
    return;
  }
  // defensive: only colleges with all four metrics can be placed in every cell
  const data = raw.filter((d) => METRICS.every((m) => Number.isFinite(d[m.key])));
  const byId = new Map(data.map((d) => [d.UNITID, d]));
  const { scales } = buildScales(data);

  const tooltip = createTooltip(document.getElementById("tooltip"));
  const splom = createSplom(document.getElementById("splom"), data, scales, { tooltip, onMessage: flash });

  const focused = createFocused(document.getElementById("focused"), data, scales, {
    tooltip, onMessage: flash, onFrontier: updateFrontierNote,
  });

  createCompare(document.getElementById("compare"), data, scales, { tooltip });

  const DEFAULT_PAIR = ["net_price", "median_earnings_5yr"];
  const setFrontier = (on) => {
    d3.select("#pareto-toggle").property("checked", on);
    focused.setShowFrontier(on);
    updateLegends();
  };
  // Reset: back to the starting view (used by the Reset button and the example)
  const resetAll = () => {
    splom.clearBrush();
    focused.clearBrush();
    setBrushed(null);
    clearPins();
    setFilters({ sectors: new Set(SECTORS.map((s) => s.key)), state: "All", size: "All" });
    setActivePair(DEFAULT_PAIR);
    setFrontier(false);
  };

  buildControls(data, resetAll);
  buildPairControls(focused);

  const refresh = () => { updateStatus(data); updateBrushTable(data); updateLegends(); };
  on("filters", refresh);
  on("brushed", refresh);
  on("pinned", () => { updatePinnedPanel(byId); updateBrushTable(data); });

  refresh();
  updatePinnedPanel(byId);

  initFields(data, tooltip);

  // first-time help: guided tour + interactive example
  const app = { data, resetAll, setFrontier, fieldsReady, flash };
  const story = createStory(app);
  createTour({ onTryExample: () => story.open() });
}

init();
