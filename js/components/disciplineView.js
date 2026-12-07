import { BREATH_PROTOCOLS } from '../engine/discipline.js';
import { formatDurationClock } from '../utils/calculators.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Renders an SVG circular completion ring (0..100%).
 */
export function renderDisciplineRingSvg(pct = 0, sizePx = 62, strokeColor = '#00E676') {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = 24;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return `
    <svg width="${sizePx}" height="${sizePx}" viewBox="0 0 60 60" class="disc-ring-svg" aria-hidden="true">
      <circle cx="30" cy="30" r="${r}" fill="none" stroke="#182235" stroke-width="5.5" />
      <circle
        cx="30"
        cy="30"
        r="${r}"
        fill="none"
        stroke="${clamped >= 80 ? '#00E676' : strokeColor}"
        stroke-width="5.5"
        stroke-linecap="round"
        stroke-dasharray="${c.toFixed(1)}"
        stroke-dashoffset="${offset.toFixed(1)}"
        transform="rotate(-90 30 30)"
      />
      <text x="30" y="34" text-anchor="middle" fill="#F8FAFC" font-size="12.5" font-weight="900">${clamped}%</text>
    </svg>
  `;
}

/**
 * Unified Daily Discipline Summary Card shown on the Home Hub (6B).
 */
export function renderHomeDisciplineCardHtml(snap) {
  const completedSet = new Set(snap.todayLog.completedHabitIds || []);

  return `
    <div class="home-disc-card">
      <div class="home-disc-top">
        ${renderDisciplineRingSvg(snap.pctToday, 54, '#00F0FF')}
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;gap:6px">
            <span style="font-size:10.5px;font-weight:900;letter-spacing:0.1em;color:${snap.tier.color};text-transform:uppercase">
              ${snap.tier.emblem} ${escapeHtml(snap.tier.title)} · ${snap.streakDays}d Streak
            </span>
          </div>
          <strong style="display:block;font-size:14.5px;margin-top:2px">
            ${snap.doneToday}/${snap.habitCount} Daily Non-Negotiables
          </strong>
          <span style="font-size:11.5px;color:var(--text-secondary)">
            Focus today: ${snap.todayLog.focusMinutes || 0}m · Breathwork: ${snap.todayLog.breathSessions || 0}
          </span>
        </div>
        <button id="home-open-disc-btn" class="pill-btn" type="button" style="font-size:11px">
          Hub →
        </button>
      </div>

      ${
        snap.activeHabits.length > 0
          ? `<div class="home-habit-chips">
               ${snap.activeHabits.map((h) => {
                 const done = completedSet.has(h.id);
                 return `
                   <button
                     type="button"
                     class="home-habit-chip ${done ? 'done' : ''}"
                     data-quick-habit="${h.id}"
                   >
                     ${done ? '✓' : h.icon || '○'} ${escapeHtml(h.title)}
                   </button>
                 `;
               }).join('')}
             </div>`
          : ''
      }
    </div>
  `;
}

/**
 * Full Dedicated Discipline Tab View (Habits | Deep Focus Timer | Guided Breathing Pacer).
 */
export function renderDisciplineTabHtml({
  snap,
  subMode = 'habits', // 'habits' | 'focus' | 'breath'
  focusState,
  breathState
}) {
  const completedSet = new Set(snap.todayLog.completedHabitIds || []);

  let activeModuleHtml = '';

  if (subMode === 'habits') {
    activeModuleHtml = `
      <div class="section-head">
        <h2 class="section-title">Today's Non-Negotiables (${snap.doneToday}/${snap.habitCount})</h2>
        <button id="add-habit-btn" class="pill-btn" type="button">+ Add Habit</button>
      </div>
      <div class="card-list" style="margin-bottom:16px">
        ${snap.activeHabits.map((h) => {
          const isDone = completedSet.has(h.id);
          return `
            <div class="habit-row-card ${isDone ? 'done' : ''}">
              <button class="habit-toggle-main" data-toggle-habit="${h.id}" type="button">
                <span class="habit-check-circle ${isDone ? 'done' : ''}">${isDone ? '✓' : ''}</span>
                <span class="habit-icon">${escapeHtml(h.icon || '⚡')}</span>
                <strong class="habit-title-txt">${escapeHtml(h.title)}</strong>
              </button>
              <button class="habit-del-btn" data-delete-habit="${h.id}" type="button" title="Remove habit">✕</button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (subMode === 'focus') {
    const presets = [25, 45, 60, 90];
    const remSec = focusState.isRunning || focusState.isPaused
      ? focusState.remainingSec
      : focusState.selectedMinutes * 60;

    activeModuleHtml = `
      <div class="focus-stage-card">
        <span class="hero-kicker">🎯 DEEP WORK // MONK MODE</span>
        <div class="focus-preset-row">
          ${presets.map((m) => `
            <button
              type="button"
              class="filter-pill ${focusState.selectedMinutes === m && !focusState.isRunning ? 'active' : ''}"
              data-focus-preset="${m}"
              ${focusState.isRunning ? 'disabled style="opacity:0.45"' : ''}
            >
              ${m} min
            </button>
          `).join('')}
        </div>

        <div class="focus-clock-readout tabular" id="disc-focus-clock">
          ${formatDurationClock(remSec)}
        </div>
        <p style="margin:0 0 16px;font-size:12.5px;color:var(--text-secondary)">
          ${
            focusState.isRunning
              ? 'Zero distractions. Lock in until the bell rings.'
              : focusState.isPaused
                ? 'Focus timer paused — tap Resume to continue.'
                : 'Select block length and start deep study or work.'
          }
        </p>

        <div style="display:flex;gap:8px">
          <button id="focus-primary-btn" class="primary-cta" style="flex:1" type="button">
            ${focusState.isRunning ? '⏸ Pause Focus' : focusState.isPaused ? '▶ Resume Focus' : `Start ${focusState.selectedMinutes}m Focus ⚡`}
          </button>
          ${
            focusState.isRunning || focusState.isPaused
              ? `<button id="focus-reset-btn" class="secondary-cta" type="button">↺ Reset</button>`
              : ''
          }
        </div>
      </div>

      <div class="stat-strip">
        <div class="stat-tile">
          <span class="stat-val" style="color:var(--accent-cyan)">${snap.todayLog.focusMinutes || 0}m</span>
          <span class="stat-lbl">Today</span>
        </div>
        <div class="stat-tile">
          <span class="stat-val">${snap.lifetimeFocusMin}m</span>
          <span class="stat-lbl">Lifetime</span>
        </div>
        <div class="stat-tile">
          <span class="stat-val" style="color:var(--accent-amber)">+${Math.floor(snap.lifetimeFocusMin / 25) * 25}</span>
          <span class="stat-lbl">Focus XP</span>
        </div>
      </div>
    `;
  } else if (subMode === 'breath') {
    const activeProto = BREATH_PROTOCOLS.find((p) => p.id === breathState.protocolId) || BREATH_PROTOCOLS[0];

    activeModuleHtml = `
      <div class="focus-stage-card">
        <div class="filter-pills" style="justify-content:center;margin-bottom:8px">
          ${BREATH_PROTOCOLS.map((p) => `
            <button
              type="button"
              class="filter-pill ${p.id === activeProto.id ? 'active' : ''}"
              data-breath-proto="${p.id}"
            >
              ${escapeHtml(p.name.split(' (')[0])}
            </button>
          `).join('')}
        </div>
        <div style="font-size:12px;color:var(--text-secondary);margin-bottom:12px">
          <strong>${escapeHtml(activeProto.name)}</strong> · ${escapeHtml(activeProto.subtitle)}
        </div>

        <div class="breath-orb-wrap">
          <div
            id="breath-orb-circle"
            class="breath-orb"
            style="transform:scale(${breathState.currentScale || 0.75});border-color:${breathState.currentColor || '#00F0FF'}"
          >
            <strong id="breath-phase-label">${escapeHtml(breathState.phaseLabel || 'READY')}</strong>
            <span id="breath-phase-sec" class="tabular">${breathState.isRunning ? `${breathState.phaseSecLeft}s` : formatDurationClock(activeProto.totalSec)}</span>
          </div>
        </div>

        <button id="breath-toggle-btn" class="primary-cta" type="button">
          ${breathState.isRunning ? 'Stop Protocol' : 'Begin Guided Breathwork'}
        </button>
      </div>

      <div class="stat-strip" style="grid-template-columns:1fr 1fr">
        <div class="stat-tile">
          <span class="stat-val" style="color:var(--accent-volt)">${snap.todayLog.breathSessions || 0}</span>
          <span class="stat-lbl">Sessions Today</span>
        </div>
        <div class="stat-tile">
          <span class="stat-val">${snap.lifetimeBreathCount}</span>
          <span class="stat-lbl">Total Completed</span>
        </div>
      </div>
    `;
  }

  return `
    <!-- DISCIPLINE IDENTITY & EVOLUTION HERO -->
    <div class="disc-hero-card" style="border-color:${snap.tier.color}55">
      <div class="home-disc-top" style="margin-bottom:12px">
        ${renderDisciplineRingSvg(snap.pctToday, 66, '#00F0FF')}
        <div style="flex:1">
          <span style="font-size:10.5px;font-weight:900;letter-spacing:0.12em;color:${snap.tier.color};text-transform:uppercase">
            DISCIPLINE IDENTITY · ${snap.tier.emblem} ${escapeHtml(snap.tier.title)}
          </span>
          <h1 style="margin:3px 0 2px;font-size:21px;font-weight:900">
            🔥 ${snap.streakDays}-Day Standard
          </h1>
          <div style="font-size:12px;color:var(--text-secondary)">
            ${
              snap.nextTier
                ? `Hit 80%+ daily habits · ${snap.nextTier.minDays - snap.streakDays}d to unlock ${snap.nextTier.emblem} ${snap.nextTier.title}`
                : 'Maximum Sovereign Discipline Tier unlocked!'
            }
          </div>
        </div>
      </div>

      <!-- 7-Day Daily Adherence Strip -->
      <div class="disc-7d-strip">
        ${snap.last7Days.map((d) => `
          <div class="disc-day-cell ${d.qualified ? 'qualified' : ''} ${d.dayShort === 'Today' ? 'today' : ''}">
            <span class="disc-day-lbl">${d.dayShort}</span>
            <strong class="disc-day-pct">${d.pct}%</strong>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- SUB-MODULE SWITCHER -->
    <div class="segmented-bar" style="margin-bottom:14px">
      <button class="seg-btn ${subMode === 'habits' ? 'active' : ''}" data-disc-sub="habits" type="button">Non-Negotiables</button>
      <button class="seg-btn ${subMode === 'focus' ? 'active' : ''}" data-disc-sub="focus" type="button">Focus Timer</button>
      <button class="seg-btn ${subMode === 'breath' ? 'active' : ''}" data-disc-sub="breath" type="button">Breathwork</button>
    </div>

    ${activeModuleHtml}
  `;
}
