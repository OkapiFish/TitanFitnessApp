import { formatWeightValue, formatDateFriendly } from '../utils/calculators.js';

/**
 * Renders a crisp neon SVG progression chart for an exercise's session series.
 * metric: 'e1rm' | 'load' | 'volume'
 */
export function renderTrendChartHtml({ series = [], metric = 'e1rm', unit = 'kg', isAssisted = false }) {
  if (!series || series.length === 0) {
    return `
      <div class="chart-empty">
        Complete at least 1 working set on this lift to unlock your progression curve.
      </div>
    `;
  }

  const values = series.map((pt) => {
    const kgVal = metric === 'volume'
      ? pt.volumeKg
      : metric === 'load'
        ? pt.topLoadKg
        : pt.e1rmKg;
    return Number(formatWeightValue(kgVal, unit)) || 0;
  });

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(2, maxVal - minVal);
  const padMin = Math.max(0, minVal - span * 0.18);
  const padMax = maxVal + span * 0.18;
  const range = Math.max(1, padMax - padMin);

  const W = 360;
  const H = 165;
  const padL = 40;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const coords = series.map((pt, idx) => {
    const x = series.length === 1
      ? padL + plotW / 2
      : padL + (idx / (series.length - 1)) * plotW;
    const y = padT + plotH - ((values[idx] - padMin) / range) * plotH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), val: values[idx], pt };
  });

  const linePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const areaPoints = coords.length > 1
    ? `${coords[0].x},${padT + plotH} ${linePoints} ${coords[coords.length - 1].x},${padT + plotH}`
    : '';

  const firstVal = values[0];
  const latestVal = values[values.length - 1];
  const delta = Number((latestVal - firstVal).toFixed(1));
  const deltaSign = delta > 0 ? `+${delta}` : `${delta}`;

  const latestPt = series[series.length - 1];
  const firstDate = formatDateFriendly(series[0].timestamp).slice(5);
  const lastDate = formatDateFriendly(latestPt.timestamp).slice(5);

  return `
    <div class="trend-chart-wrap">
      <div class="trend-kpi-row">
        <div>
          <span class="trend-kpi-lbl">Latest ${metric === 'volume' ? 'Session Volume' : metric === 'load' ? (isAssisted ? 'Effective Load' : 'Top Load') : 'Est. 1RM'}</span>
          <strong class="trend-kpi-val">${latestVal} ${unit}</strong>
          ${
            isAssisted && metric !== 'volume'
              ? `<span style="font-size:11px;color:var(--text-secondary);margin-left:6px">(${formatWeightValue(latestPt.rawWeightKg, unit)} ${unit} assist × ${latestPt.bestSetReps})</span>`
              : ''
          }
        </div>
        ${
          series.length > 1
            ? `<span class="tag-badge ${delta >= 0 ? '' : 'amber'}">${deltaSign} ${unit} (${series.length} sessions)</span>`
            : `<span class="tag-badge">Baseline Set</span>`
        }
      </div>

      <svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Strength Progression Chart">
        <defs>
          <linearGradient id="trendAreaGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#00F0FF" stop-opacity="0.32" />
            <stop offset="100%" stop-color="#00F0FF" stop-opacity="0.0" />
          </linearGradient>
        </defs>

        <!-- Horizontal Grid Lines -->
        <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="#1E2638" stroke-dasharray="3,3" />
        <line x1="${padL}" y1="${padT + plotH / 2}" x2="${W - padR}" y2="${padT + plotH / 2}" stroke="#1E2638" stroke-dasharray="3,3" />
        <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#2C3752" />

        <!-- Y Axis Labels -->
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" fill="#64748B" font-size="9.5" font-weight="700">${Math.round(padMax)}</text>
        <text x="${padL - 6}" y="${padT + plotH + 3}" text-anchor="end" fill="#64748B" font-size="9.5" font-weight="700">${Math.round(padMin)}</text>

        <!-- X Axis Date Range -->
        <text x="${padL}" y="${H - 6}" text-anchor="start" fill="#64748B" font-size="9.5">${firstDate}</text>
        <text x="${W - padR}" y="${H - 6}" text-anchor="end" fill="#64748B" font-size="9.5">${lastDate}</text>

        <!-- Area & Line -->
        ${areaPoints ? `<polygon points="${areaPoints}" fill="url(#trendAreaGrad)" />` : ''}
        ${
          coords.length > 1
            ? `<polyline fill="none" stroke="#00F0FF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${linePoints}" />`
            : ''
        }

        <!-- Plotted Points -->
        ${coords.map((c, idx) => `
          <circle
            cx="${c.x}"
            cy="${c.y}"
            r="${c.pt.isPR ? 5 : 3.8}"
            fill="${c.pt.isPR ? '#FFB300' : '#07090E'}"
            stroke="${c.pt.isPR ? '#FFF3CD' : '#00F0FF'}"
            stroke-width="2"
            data-trend-idx="${idx}"
          >
            <title>${formatDateFriendly(c.pt.timestamp)}: ${c.val} ${unit} (${formatWeightValue(c.pt.rawWeightKg, unit)} ${unit} × ${c.pt.bestSetReps})</title>
          </circle>
        `).join('')}
      </svg>
    </div>
  `;
}
