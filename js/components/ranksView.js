import { formatWeightValue } from '../utils/calculators.js';
import { TIER_DEFS } from '../engine/ranks.js';

/**
 * Renders a faceted competitive hexagonal shield emblem SVG scaled to `sizePx`.
 */
export function renderTierEmblemSvg(tier, division = '', sizePx = 56) {
  const t = tier || TIER_DEFS[0];
  const uidGrad = `grad_${t.id}_${sizePx}_${division || '0'}`;
  const isHighTier = ['platinum', 'diamond', 'obsidian', 'titan'].includes(t.id);

  let innerMotif = `<circle cx="32" cy="30" r="6" fill="${t.color}" opacity="0.45" />`;
  if (t.id === 'bronze' || t.id === 'silver') {
    innerMotif = `<path d="M21 34 L32 23 L43 34" fill="none" stroke="${t.color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />`;
  } else if (t.id === 'gold' || t.id === 'platinum') {
    innerMotif = `
      <path d="M20 36 L32 24 L44 36" fill="none" stroke="${t.color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M24 27 L32 19 L40 27" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
    `;
  } else if (t.id === 'diamond' || t.id === 'obsidian') {
    innerMotif = `
      <polygon points="32,16 43,29 32,42 21,29" fill="${t.color}" opacity="0.32" />
      <polygon points="32,19 40,29 32,39 24,29" fill="none" stroke="#FFFFFF" stroke-width="2" />
    `;
  } else if (t.id === 'titan') {
    innerMotif = `
      <polygon points="19,36 22,22 29,28 32,17 35,28 42,22 45,36" fill="${t.accentSecondary}" stroke="#FFFFFF" stroke-width="1.6" stroke-linejoin="round" />
    `;
  }

  return `
    <svg width="${sizePx}" height="${sizePx}" viewBox="0 0 64 64" class="tier-emblem-svg" aria-hidden="true">
      <defs>
        <linearGradient id="${uidGrad}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${t.color}" />
          <stop offset="100%" stop-color="${t.accentSecondary}" />
        </linearGradient>
      </defs>
      <!-- Outer Shield -->
      <polygon
        points="32,4 56,17 56,45 32,60 8,45 8,17"
        fill="#0B101C"
        stroke="url(#${uidGrad})"
        stroke-width="${isHighTier ? '3.2' : '2.4'}"
      />
      <!-- Inner Facet Ring -->
      <polygon
        points="32,10 50,20 50,42 32,53 14,42 14,20"
        fill="${t.bgGlow}"
        stroke="${t.color}"
        stroke-opacity="0.35"
        stroke-width="1"
      />
      ${innerMotif}
      ${
        division
          ? `<text x="32" y="49" text-anchor="middle" fill="#F8FAFC" font-size="9.5" font-weight="900" letter-spacing="0.06em">${division}</text>`
          : ''
      }
    </svg>
  `;
}

/**
 * Renders the full Competitive Solo RPG Ranks & Weekly Quests screen.
 */
export function renderRanksArenaHtml({ profile, unit = 'kg', bodyweightKg = 75, filterMode = 'all' }) {
  const completedQuests = profile.quests.filter((q) => q.completed).length;

  const displayedLifts = filterMode === 'ranked'
    ? profile.liftRanks.filter((r) => r.rankIndex > 0)
    : profile.liftRanks;

  return `
    <!-- 1. OVERALL ATHLETE RANK & RPG LEVEL HERO -->
    <div class="rank-hero-card" style="border-color:${profile.overallTier.border};box-shadow:0 0 28px ${profile.overallTier.bgGlow}">
      <div class="rank-hero-top">
        ${renderTierEmblemSvg(profile.overallTier, profile.overallLabel.split(' ')[1] || '', 72)}
        <div class="rank-hero-meta">
          <span class="rank-kicker" style="color:${profile.overallTier.color}">SOLO STRENGTH RATING</span>
          <h1 class="rank-overall-title" style="color:${profile.overallTier.id === 'unranked' ? 'var(--text-primary)' : profile.overallTier.color}">
            ${profile.overallLabel}
          </h1>
          <div style="font-size:12px;color:var(--text-secondary)">
            Strength Score: <strong style="color:var(--text-primary)">${profile.strengthScore} SP</strong> · ${profile.rankedCount}/${profile.liftRanks.length} Lifts Ranked
          </div>
        </div>
      </div>

      <!-- Athlete Level & XP Bar -->
      <div class="xp-bar-box">
        <div class="xp-bar-labels">
          <strong>⚡ LVL ${profile.level} ATHLETE</strong>
          <span>${profile.totalXp} Total XP (${profile.levelProgressPct}% to LVL ${profile.level + 1})</span>
        </div>
        <div class="xp-track">
          <div class="xp-fill" style="width:${profile.levelProgressPct}%"></div>
        </div>
      </div>
    </div>

    <!-- 2. WEEKLY SOLO QUESTS -->
    <div class="section-head">
      <h2 class="section-title">Weekly Solo Quests (${completedQuests}/${profile.quests.length})</h2>
      <span style="font-size:11px;color:var(--accent-amber);font-weight:800">Resets Mon</span>
    </div>
    <div class="card-list" style="margin-bottom:18px">
      ${profile.quests.map((q) => {
        const pct = Math.min(100, Math.round((q.current / q.target) * 100));
        return `
          <div class="quest-card ${q.completed ? 'completed' : ''}">
            <div class="quest-top">
              <div>
                <strong class="quest-title">${q.completed ? '✓ ' : ''}${q.title}</strong>
                <span class="quest-desc">${q.desc}</span>
              </div>
              <span class="tag-badge ${q.completed ? '' : 'amber'}" style="${q.completed ? 'color:var(--accent-volt);border-color:var(--accent-volt)' : ''}">
                ${q.completed ? 'CLAIMED' : `+${q.xp} XP`}
              </span>
            </div>
            <div class="quest-progress-row">
              <div class="quest-track">
                <div class="quest-fill" style="width:${pct}%"></div>
              </div>
              <span class="quest-nums tabular">${q.current}/${q.target}</span>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    <!-- 3. BENCHMARK LIFT RANKS -->
    <div class="section-head">
      <h2 class="section-title">Signature Lift Ranks</h2>
      <div style="display:flex;gap:4px">
        <button class="filter-pill ${filterMode === 'all' ? 'active' : ''}" data-rank-filter="all" style="padding:4px 9px;font-size:11px" type="button">All (${profile.liftRanks.length})</button>
        <button class="filter-pill ${filterMode === 'ranked' ? 'active' : ''}" data-rank-filter="ranked" style="padding:4px 9px;font-size:11px" type="button">Ranked (${profile.rankedCount})</button>
      </div>
    </div>
    <p style="margin:-4px 0 10px;font-size:11.5px;color:var(--text-secondary)">
      Relative to ${formatWeightValue(bodyweightKg, unit)} ${unit} bodyweight · Tap any lift to view Bronze → Titan standards.
    </p>

    <div class="card-list">
      ${
        displayedLifts.length === 0
          ? `<div class="routine-card" style="text-align:center;color:var(--text-secondary)">
              Log a working set on any signature split exercise to unlock your first Lift Rank!
            </div>`
          : displayedLifts.map((lr) => {
              const e1rmDisp = lr.bestE1rmKg > 0 ? `${formatWeightValue(lr.bestE1rmKg, unit)} ${unit}` : '—';
              const nextDisp = formatWeightValue(lr.nextTargetE1rmKg, unit);
              const gapKg = Math.max(0, lr.nextTargetE1rmKg - lr.bestE1rmKg);
              const gapDisp = formatWeightValue(gapKg, unit);

              return `
                <button
                  type="button"
                  class="lift-rank-card"
                  data-open-ladder="${lr.exerciseId}"
                  style="border-color:${lr.rankIndex > 0 ? lr.tier.border : 'var(--border-subtle)'}"
                >
                  <div class="lift-rank-row">
                    ${renderTierEmblemSvg(lr.tier, lr.division, 48)}
                    <div class="lift-rank-info">
                      <div class="lift-rank-head">
                        <strong>${lr.exerciseName}</strong>
                        <span class="lift-tier-pill" style="color:${lr.tier.color};background:${lr.tier.bgGlow};border-color:${lr.tier.border}">
                          ${lr.fullLabel}
                        </span>
                      </div>
                      <div class="lift-rank-sub">
                        Best Est. 1RM: <strong>${e1rmDisp}</strong>
                        ${lr.ratio > 0 ? `(${lr.ratio.toFixed(2)}× BW)` : ''}
                      </div>
                      <div class="lift-rank-bar-track">
                        <div class="lift-rank-bar-fill" style="width:${lr.progressPct}%;background:${lr.tier.color}"></div>
                      </div>
                      <div class="lift-rank-next">
                        ${
                          lr.rankIndex === 19
                            ? `<span style="color:var(--accent-amber)">👑 Maximum TITAN Tier Achieved!</span>`
                            : lr.rankIndex === 0
                              ? `<span>Log 1 set · ${lr.nextLabel} starts at ${nextDisp} ${unit} e1RM</span>`
                              : `<span>Next: <strong>${lr.nextLabel}</strong> at ${nextDisp} ${unit} (+${gapDisp} ${unit})</span>`
                        }
                      </div>
                    </div>
                  </div>
                </button>
              `;
            }).join('')
      }
    </div>
  `;
}

/**
 * Renders a Lift's full 7-Tier Standards Table modal for the user's current bodyweight.
 */
export function renderLiftTierStandardsModalHtml({ liftRank, bodyweightKg = 75, unit = 'kg' }) {
  const bw = Math.max(35, Number(bodyweightKg) || 75);
  const tierNames = ['Bronze I', 'Silver I', 'Gold I', 'Platinum I', 'Diamond I', 'Obsidian I', 'TITAN'];

  return `
    <div class="modal-header">
      <div>
        <h3 class="modal-title">${liftRank.exerciseName}</h3>
        <span style="font-size:12px;color:var(--text-secondary)">
          Strength Standards at ${formatWeightValue(bw, unit)} ${unit} Bodyweight ${liftRank.isAssisted ? '(Effective Load: BW − Assist)' : ''}
        </span>
      </div>
      <button class="ghost-btn" id="close-modal-btn" type="button">Close</button>
    </div>

    <div style="display:flex;align-items:center;gap:12px;padding:12px;border-radius:var(--radius-md);background:var(--bg-input);border:1px solid ${liftRank.tier.border};margin-bottom:14px">
      ${renderTierEmblemSvg(liftRank.tier, liftRank.division, 54)}
      <div>
        <div style="font-size:11px;font-weight:800;color:${liftRank.tier.color};text-transform:uppercase">Current Rank</div>
        <strong style="font-size:18px">${liftRank.fullLabel}</strong>
        <div style="font-size:12px;color:var(--text-secondary)">
          Best Est. 1RM: <strong>${liftRank.bestE1rmKg > 0 ? `${formatWeightValue(liftRank.bestE1rmKg, unit)} ${unit}` : 'Unranked'}</strong>
        </div>
      </div>
    </div>

    <div class="card-list" style="margin-bottom:12px">
      ${liftRank.ratios.map((mult, idx) => {
        const tierObj = TIER_DEFS[idx + 1];
        const reqKg = bw * mult;
        const unlocked = liftRank.bestE1rmKg >= reqKg - 0.05;
        return `
          <div class="routine-card" style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center;${unlocked ? `border-color:${tierObj.border};background:${tierObj.bgGlow}` : ''}">
            <div style="display:flex;align-items:center;gap:10px">
              ${renderTierEmblemSvg(tierObj, '', 32)}
              <div>
                <strong style="color:${tierObj.color}">${tierNames[idx]}</strong>
                <span style="display:block;font-size:11px;color:var(--text-secondary)">${mult.toFixed(2)}× Bodyweight</span>
              </div>
            </div>
            <div style="text-align:right">
              <strong class="tabular">${formatWeightValue(reqKg, unit)} ${unit}</strong>
              <span style="display:block;font-size:10.5px;color:${unlocked ? 'var(--accent-volt)' : 'var(--text-muted)'}">
                ${unlocked ? '✓ Unlocked' : 'Est. 1RM'}
              </span>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}
