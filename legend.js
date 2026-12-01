// legend.js — the one-line legend shown above every chart.
//
// Icons are drawn with the same CSS classes and color variables as the marks
// in the charts, so the legend always matches what people see.

import { SECTORS } from "./config.js";

const svg = (w, body) => `<svg class="lg-icon" width="${w}" height="16" viewBox="0 0 ${w} 16" aria-hidden="true">${body}</svg>`;

const ICONS = {
  sector: (cssVar) => svg(12, `<circle cx="6" cy="8" r="5" style="fill:var(${cssVar})"/>`),
  dim: svg(12, `<circle cx="6" cy="8" r="5" class="lg-dim"/>`),
  // ring + number, like a pinned college in plots 1, 2 and 4
  pinned: svg(24, `<circle cx="8" cy="9" r="5.5" class="lg-ring"/><text x="16" y="7" class="lg-num">1</text>`),
  // filled numbered dot, like a pinned college in plot 3
  pinnedDot: svg(18, `<circle cx="9" cy="8" r="7.5" class="lg-pin-dot"/><text x="9" y="11.2" class="lg-pin-dot-num">1</text>`),
  bars: svg(18, `<rect x="1" y="7" width="4" height="8" class="lg-bar"/><rect x="7" y="2" width="4" height="13" class="lg-bar"/><rect x="13" y="9" width="4" height="6" class="lg-bar"/>`),
  frontier: svg(26, `<path d="M2 14 H9 V8 H17 V2 H24" class="lg-frontier"/>`),
  band: svg(26, `<rect x="1" y="4" width="24" height="8" rx="2" class="lg-band"/>`),
  median: svg(10, `<line x1="5" y1="1" x2="5" y2="15" class="lg-median"/>`),
  dot: svg(12, `<circle cx="6" cy="8" r="5" class="lg-plain-dot"/>`),
  square: svg(14, `<rect x="2.5" y="3.5" width="9" height="9" class="lg-square"/>`),
  // college overall (square) → arrow → this major (ringed dot)
  arrow: svg(46, `<rect x="1.5" y="8.5" width="7" height="7" class="lg-square"/>
    <line x1="10" y1="11" x2="32" y2="5" class="lg-arrow"/>
    <path d="M28.5 2.6 L34 4.5 L30.2 8.9 Z" class="lg-arrowhead"/>
    <circle cx="40" cy="4.5" r="3.5" class="lg-major"/>`),
};

// short type names so each legend fits on one line (the filter keeps the full names)
const SHORT = { "Public": "Public", "Private nonprofit": "Nonprofit", "Private for-profit": "For-profit" };

/** Items people can combine into a legend line. */
export const LEGEND = {
  sectors: () => SECTORS.map((s) => ({ icon: ICONS.sector(s.cssVar), text: SHORT[s.key] || s.label })),
  notSelected: { icon: ICONS.dim, text: "Not in your selection" },
  pinned: { icon: ICONS.pinned, text: "A college you pinned" },
  pinnedDot: { icon: ICONS.pinnedDot, text: "A college you pinned" },
  histBars: { icon: ICONS.bars, text: "Grey bars = number of colleges at each value" },
  frontier: { icon: ICONS.frontier, text: "Best-deals line" },
  band: { icon: ICONS.band, text: "Middle half of colleges" },
  median: { icon: ICONS.median, text: "Typical college" },
  arrow: { icon: ICONS.arrow, text: "College overall → this major (up = pays more)" },
  major: { icon: ICONS.dot, text: "Each dot = one major at this college" },
  collegeOverall: { icon: ICONS.square, text: "College overall" },
};

/**
 * Renders groups of legend items into one line (it wraps only on narrow
 * screens). `groups` is an array of arrays; a thin divider separates groups.
 */
export function renderLegend(el, groups) {
  if (!el) return;
  const html = groups
    .filter((g) => g.length)
    .map((g) => g.map((it) => `<span class="lg-item">${it.icon}<span>${it.text}</span></span>`).join(""))
    .join('<span class="lg-sep" aria-hidden="true"></span>');
  el.innerHTML = html;
}
