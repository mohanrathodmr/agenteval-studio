// Hand-rolled SVG/div charts — no CDN, no chart library.
// Charcoal + solid violet: dashed hairline grid, violet line, ringed points,
// axis labels on every figure.
import { esc, pct } from './utils.js';

const INK = '#8b5cf6';       // solid violet accent
const RED = '#f87171';
const OCHRE = '#fbbf24';
const PENCIL = '#6f6d78';
const RULE = '#33333f';
const PAPER = '#131318';
const TEXT = '#f4f2ec';

export function barRows(rows, emptyText = 'No data yet.') {
  if (!rows.length) return `<p class="hint">${esc(emptyText)}</p>`;
  return rows.map(r => {
    const v = Math.max(0, Math.min(100, Number(r.value) || 0));
    const cls = v >= 80 ? '' : v >= 50 ? 'mid' : 'low';
    return `<div class="bar-row"><span>${esc(r.label)}</span>
      <div class="bar-track" role="img" aria-label="${esc(r.label)}: ${pct(v)}"><div class="bar-fill ${cls}" style="width:${v}%"></div></div>
      <span class="bar-num">${pct(v)}</span></div>`;
  }).join('') + '<p class="axis-note" aria-hidden="true"><span>0%</span><span>25</span><span>50</span><span>75</span><span>100%</span></p>';
}

/** Line trend of pass rates. points: [{label, value}] */
export function trendSVG(points, emptyText = 'Run an evaluation to see the trend.') {
  if (!points.length) return `<p class="hint">${esc(emptyText)}</p>`;
  const W = 640, H = 205, pad = 38, bottom = 30;
  const x = i => points.length === 1 ? W / 2 : pad + (i * (W - pad * 2)) / (points.length - 1);
  const y = v => H - bottom - (Math.max(0, Math.min(100, v)) / 100) * (H - bottom - pad + 14);
  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ');
  const grid = [0, 50, 100].map(v => `
    <line x1="${pad}" y1="${y(v)}" x2="${W - pad}" y2="${y(v)}" stroke="${RULE}" stroke-dasharray="2 4"/>
    <text x="2" y="${y(v) + 4}" fill="${PENCIL}" font-size="11">${v}%</text>`).join('');
  const dots = points.map((p, i) => `
    <circle cx="${x(i)}" cy="${y(p.value)}" r="5.5" fill="${PAPER}" stroke="${p.value >= 80 ? INK : p.value >= 50 ? OCHRE : RED}" stroke-width="2">
      <title>${esc(p.label)}: ${pct(p.value)}</title></circle>
    <text x="${x(i)}" y="${y(p.value) - 12}" fill="${TEXT}" font-size="11" font-weight="700" text-anchor="middle">${pct(p.value)}</text>`).join('');
  return `<svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pass rate trend: ${esc(points.map(p => pct(p.value)).join(', '))}">
    ${grid}
    <line x1="${pad}" y1="${y(0)}" x2="${W - pad}" y2="${y(0)}" stroke="${PENCIL}"/>
    ${points.length > 1 ? `<polyline points="${line}" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
    ${dots}
    <text x="${pad}" y="${H - 8}" fill="${PENCIL}" font-size="11">oldest run</text>
    <text x="${W - pad}" y="${H - 8}" fill="${PENCIL}" font-size="11" text-anchor="end">newest run →</text>
    <text x="${W - pad}" y="14" fill="${PENCIL}" font-size="11" text-anchor="end">pass rate</text>
  </svg>`;
}

/**
 * Replay figure: same axes, but only the first `upto + 1` runs are inked in.
 * The line carries pathLength=100 so CSS can draw it like a pencil stroke.
 */
export function replaySVG(points, upto) {
  if (!points.length) return '<p class="hint">No runs recorded yet. Run an evaluation, then replay it here.</p>';
  const shown = points.slice(0, upto + 1);
  const W = 760, H = 240, pad = 44, bottom = 34;
  const x = i => points.length === 1 ? W / 2 : pad + (i * (W - pad * 2)) / (points.length - 1);
  const y = v => H - bottom - (Math.max(0, Math.min(100, v)) / 100) * (H - bottom - 30);
  const grid = [0, 25, 50, 75, 100].map(v => `
    <line class="replay-grid" x1="${pad}" y1="${y(v)}" x2="${W - pad}" y2="${y(v)}"/>
    <text class="replay-axis" x="4" y="${y(v) + 4}">${v}%</text>`).join('');
  // Faint pencil ghosts of the runs not reached yet.
  const ghosts = points.slice(upto + 1).map((p, k) => {
    const i = upto + 1 + k;
    return `<circle cx="${x(i)}" cy="${y(p.value)}" r="4" fill="none" stroke="${RULE}" stroke-dasharray="2 2"/>`;
  }).join('');
  const line = shown.map((p, i) => `${x(i)},${y(p.value)}`).join(' ');
  const dots = shown.map((p, i) => {
    const cls = p.value >= 80 ? '' : p.value >= 50 ? 'mid' : 'bad';
    const now = i === upto ? ' now' : '';
    return `<circle class="replay-dot ${cls}${now}" cx="${x(i)}" cy="${y(p.value)}" r="${i === upto ? 7 : 5}">
        <title>${esc(p.label)}: ${pct(p.value)}</title></circle>
      <text class="replay-value" x="${x(i)}" y="${y(p.value) - 13}" text-anchor="middle">${pct(p.value)}</text>
      <text class="replay-axis" x="${x(i)}" y="${H - 12}" text-anchor="middle">${i + 1}</text>`;
  }).join('');
  return `<svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img"
      aria-label="Run replay, showing run ${upto + 1} of ${points.length}: ${esc(shown[upto].label)}, pass rate ${pct(shown[upto].value)}">
    ${grid}
    <line x1="${pad}" y1="${y(0)}" x2="${W - pad}" y2="${y(0)}" stroke="${PENCIL}"/>
    <line x1="${pad}" y1="${y(100)}" x2="${pad}" y2="${y(0)}" stroke="${PENCIL}"/>
    ${ghosts}
    ${shown.length > 1 ? `<polygon class="replay-area" points="${x(0)},${y(0)} ${line} ${x(shown.length - 1)},${y(0)}"/><polyline class="replay-line draw" pathLength="100" points="${line}"/>` : ''}
    ${dots}
    <text class="replay-axis" x="${pad}" y="16">pass rate, per run</text>
    <text class="replay-axis" x="${W - pad}" y="${H - 12}" text-anchor="end">run no. →</text>
  </svg>`;
}
