import {
  initStore,
  getAll,
  putRecord,
  deleteRecord,
  getSettings,
  updateSettings,
  getActiveGymProfile,
  getDraftWorkout,
  saveDraftWorkout,
  clearDraftWorkout,
  saveFinishedWorkout,
  deleteWorkoutCascade,
  getWorkoutsSorted,
  getSetsByWorkout,
  getSetsByExercise,
  getLastSessionSets,
  getExerciseHistoricalBests,
  dumpAllStores,
  restoreAllStores
} from './db/store.js';

import { WEEKLY_SCHEDULE } from './data/seed.js';

import {
  formatWeightValue,
  parseInputToKg,
  computeE1rmKg,
  calculatePlateLoadout,
  generateWarmupRamp,
  formatDurationClock,
  formatDateFriendly
} from './utils/calculators.js';

import {
  exportWorkoutsCsv,
  exportVaultBackupJson,
  parseVaultBackupJson
} from './utils/portability.js';

import {
  computeExerciseProgression,
  getMesocycleContext
} from './engine/progression.js';

import {
  computeMuscleVolumeMap,
  computeRestAwareStreak,
  buildExerciseTrendSeries
} from './engine/analytics.js';

import { renderBodyHeatmapSectionHtml } from './components/bodyHeatmap.js';
import { renderTrendChartHtml } from './components/trendChart.js';
import { computeAthleteRankProfile, diffRankUps } from './engine/ranks.js';
import {
  renderTierEmblemSvg,
  renderRanksArenaHtml,
  renderLiftTierStandardsModalHtml
} from './components/ranksView.js';
import {
  BREATH_PROTOCOLS,
  computeDisciplineSnapshot,
  getTodayDateKey,
  createEmptyDayLog
} from './engine/discipline.js';
import {
  renderHomeDisciplineCardHtml,
  renderDisciplineTabHtml
} from './components/disciplineView.js';

import { RestTimerController } from './components/restTimer.js';

const state = {
  currentTab: 'home',
  settings: null,
  gymProfile: null,
  gymProfiles: [],
  exercises: [],
  exercisesById: {},
  routines: [],
  workouts: [],
  workoutsById: {},
  allSets: [],
  habits: [],
  habitLogs: [],
  activeWorkout: null, // persisted in IndexedDB 'draft'
  isWorkoutMinimized: false,
  previousSetsCache: {}, // exerciseId -> array of previous session sets
  exerciseFilterCat: 'All',
  exerciseSearchQuery: '',
  heatmapMode: null, // 'this_week' | 'last_7d' | 'blueprint'
  selectedMuscle: null,
  trendExerciseId: 'ex_bb_bench',
  trendMetric: 'e1rm',
  trainSubView: 'splits', // 'splits' | 'arsenal'
  statsSubView: 'analytics', // 'analytics' | 'logs'
  rankFilterMode: 'all', // 'all' | 'ranked'
  discSubMode: 'habits', // 'habits' | 'focus' | 'breath'
  focusState: {
    selectedMinutes: 45,
    isRunning: false,
    isPaused: false,
    endAtMs: 0,
    remainingSec: 45 * 60
  },
  breathState: {
    protocolId: 'box_4444',
    isRunning: false,
    startedAtMs: 0,
    phaseLabel: 'READY',
    phaseSecLeft: 0,
    currentScale: 0.75,
    currentColor: '#00F0FF'
  }
};

// DOM References
const els = {
  mainView: document.getElementById('main-view'),
  headerSubtitle: document.getElementById('header-subtitle'),
  gymProfileBtn: document.getElementById('gym-profile-btn'),
  gymProfileShort: document.getElementById('gym-profile-short'),
  unitToggleBtn: document.getElementById('unit-toggle-btn'),
  unitLabel: document.getElementById('unit-label'),
  plateQuickBtn: document.getElementById('plate-calc-quick-btn'),
  navTabs: document.querySelectorAll('.nav-tab'),
  miniBar: document.getElementById('minimized-workout-bar'),
  miniName: document.getElementById('mini-workout-name'),
  miniTimer: document.getElementById('mini-workout-timer'),
  workoutSheet: document.getElementById('active-workout-sheet'),
  workoutBody: document.getElementById('active-workout-body'),
  workoutClock: document.getElementById('active-workout-clock'),
  workoutLiveDot: document.getElementById('workout-live-dot'),
  pauseWorkoutBtn: document.getElementById('pause-workout-btn'),
  pauseIconLabel: document.getElementById('pause-icon-label'),
  pausedBanner: document.getElementById('workout-paused-banner'),
  resumeBannerBtn: document.getElementById('resume-banner-btn'),
  minimizeWorkoutBtn: document.getElementById('minimize-workout-btn'),
  cancelWorkoutTopBtn: document.getElementById('cancel-workout-top-btn'),
  finishWorkoutBtn: document.getElementById('finish-workout-btn'),
  modalBackdrop: document.getElementById('modal-backdrop'),
  modalSheet: document.getElementById('modal-sheet'),
  toastContainer: document.getElementById('toast-container')
};

const restTimer = new RestTimerController({
  barEl: document.getElementById('rest-timer-bar'),
  countdownEl: document.getElementById('rest-countdown'),
  progressFillEl: document.getElementById('rest-progress-fill'),
  minusBtn: document.getElementById('rest-minus-btn'),
  plusBtn: document.getElementById('rest-plus-btn'),
  skipBtn: document.getElementById('rest-skip-btn'),
  onComplete: () => showToast('⚡ Rest complete — Ready for next set!')
});

let workoutClockInterval = null;
let focusIntervalId = null;
let breathIntervalId = null;

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(message, variant = 'default') {
  const div = document.createElement('div');
  div.className = `toast ${variant === 'pr' ? 'pr' : ''}`;
  div.textContent = message;
  els.toastContainer.appendChild(div);
  setTimeout(() => div.remove(), 3000);
}

/* =========================================================
   BOOT & DATA REFRESH
   ========================================================= */
async function boot() {
  await initStore();
  await reloadCoreData();

  const savedDraft = await getDraftWorkout();
  if (savedDraft && savedDraft.startedAt) {
    state.activeWorkout = savedDraft;
    state.isWorkoutMinimized = true;
    await warmPreviousSetsCache(savedDraft.blocks.map((b) => b.exerciseId));
    startWorkoutClockLoop();
  }

  bindGlobalEvents();
  renderAll();
  registerServiceWorker();
}

async function reloadCoreData() {
  state.settings = await getSettings();
  state.gymProfiles = await getAll('gymProfiles');
  state.gymProfile = await getActiveGymProfile(state.settings);
  state.exercises = (await getAll('exercises')).sort((a, b) => a.name.localeCompare(b.name));
  state.exercisesById = Object.fromEntries(state.exercises.map((e) => [e.id, e]));
  state.routines = (await getAll('routines')).sort(
    (a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)
  );
  state.workouts = await getWorkoutsSorted();
  state.workoutsById = Object.fromEntries(state.workouts.map((w) => [w.id, w]));
  state.allSets = await getAll('sets');
  state.habits = await getAll('habits');
  state.habitLogs = await getAll('habitLogs');

  if (!state.heatmapMode) {
    state.heatmapMode = state.allSets.length > 0 ? 'this_week' : 'blueprint';
  } else if (state.heatmapMode === 'blueprint' && state.allSets.length > 0 && state._autoSelectedBlueprint) {
    state.heatmapMode = 'this_week';
    state._autoSelectedBlueprint = false;
  }
  if (state.allSets.length === 0 && state.heatmapMode === 'blueprint') {
    state._autoSelectedBlueprint = true;
  }

  els.unitLabel.textContent = state.settings.unit.toUpperCase();
  if (els.gymProfileShort) {
    const shortName = (state.gymProfile?.name || 'Gym').split(' ')[0];
    els.gymProfileShort.textContent = shortName;
  }
}

async function warmPreviousSetsCache(exerciseIds) {
  for (const exId of exerciseIds) {
    if (!state.previousSetsCache[exId]) {
      state.previousSetsCache[exId] = await getLastSessionSets(exId);
    }
  }
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

/* =========================================================
   NAVIGATION & GLOBAL EVENTS
   ========================================================= */
function bindGlobalEvents() {
  els.navTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.currentTab = btn.dataset.tab;
      renderMainTab();
    });
  });

  els.gymProfileBtn?.addEventListener('click', () => openGymProfilesModal());

  els.unitToggleBtn.addEventListener('click', async () => {
    const nextUnit = state.settings.unit === 'kg' ? 'lb' : 'kg';
    state.settings = await updateSettings({ unit: nextUnit });
    els.unitLabel.textContent = nextUnit.toUpperCase();
    renderAll();
    showToast(`Switched display units to ${nextUnit.toUpperCase()}`);
  });

  els.plateQuickBtn.addEventListener('click', () => {
    const defaultTarget = state.settings.unit === 'lb' ? 135 : 60;
    openPlateCalculatorModal(defaultTarget);
  });

  els.minimizeWorkoutBtn.addEventListener('click', () => {
    state.isWorkoutMinimized = true;
    syncWorkoutSheetVisibility();
  });

  els.cancelWorkoutTopBtn?.addEventListener('click', () => openCancelWorkoutModal());
  els.pauseWorkoutBtn?.addEventListener('click', () => togglePauseActiveWorkout());
  els.resumeBannerBtn?.addEventListener('click', () => togglePauseActiveWorkout());

  els.miniBar.addEventListener('click', () => {
    state.isWorkoutMinimized = false;
    syncWorkoutSheetVisibility();
    renderActiveWorkoutBody();
  });

  els.finishWorkoutBtn.addEventListener('click', () => handleFinishWorkout());

  els.modalBackdrop.addEventListener('click', (e) => {
    if (e.target === els.modalBackdrop) closeModal();
  });
}

function renderAll() {
  renderMainTab();
  syncWorkoutSheetVisibility();
  syncPauseUiState();
  if (state.activeWorkout && !state.isWorkoutMinimized) {
    renderActiveWorkoutBody();
  }
}

function renderMainTab() {
  els.navTabs.forEach((b) => b.classList.toggle('active', b.dataset.tab === state.currentTab));
  const subtitles = {
    home: 'COMMAND DECK',
    train: 'TRAINING FLOOR',
    ranks: 'SOLO ARENA // RANKS',
    stats: 'BIOMETRICS // LOGS',
    discipline: 'DAILY DISCIPLINE'
  };
  els.headerSubtitle.textContent = subtitles[state.currentTab] || 'COMMAND DECK';

  if (state.currentTab === 'home') renderHomeView();
  else if (state.currentTab === 'train') renderTrainView();
  else if (state.currentTab === 'ranks') renderRanksView();
  else if (state.currentTab === 'stats') renderStatsView();
  else if (state.currentTab === 'discipline') renderDisciplineView();
}

/* =========================================================
   MESOCYCLE TRAINING BLOCK COMPONENT (MODULE 2)
   ========================================================= */
function renderMesocycleCardHtml() {
  const meso = getMesocycleContext(state.settings.activeMesocycle);
  const totalWeeks = Number(meso.totalWeeks) || 6;
  const weekButtons = [];
  for (let w = 1; w <= totalWeeks - 1; w++) {
    const isAct = !meso.isDeload && Number(meso.week) === w;
    weekButtons.push(`
      <button class="meso-pill ${isAct ? 'active' : ''}" data-meso-week="${w}" type="button">
        W${w}
      </button>
    `);
  }
  weekButtons.push(`
    <button class="meso-pill deload ${meso.isDeload ? 'active' : ''}" data-meso-deload="1" type="button">
      🧘 Deload
    </button>
  `);

  return `
    <div class="meso-card">
      <div class="meso-top">
        <div>
          <span style="font-size:10.5px;font-weight:800;letter-spacing:0.09em;text-transform:uppercase;color:var(--accent-cyan)">
            ${escapeHtml(meso.phaseLabel)}
          </span>
          <div style="font-size:12.5px;color:var(--text-secondary);margin-top:1px">
            Target Intensity: <strong>${meso.effectiveTargetRir} RIR</strong> ${meso.isDeload ? '(85% Load · Recovery)' : '(0–1 shy of failure)'}
          </div>
        </div>
        <span class="tag-badge">${escapeHtml(state.gymProfile?.name || 'Commercial Gym')}</span>
      </div>
      <div class="meso-week-pills">
        ${weekButtons.join('')}
      </div>
    </div>
  `;
}

function bindMesocycleEvents(container) {
  container.querySelectorAll('[data-meso-week]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const w = Number(btn.dataset.mesoWeek);
      const nextMeso = {
        ...(state.settings.activeMesocycle || {}),
        week: w,
        isDeload: false
      };
      state.settings = await updateSettings({ activeMesocycle: nextMeso });
      renderMainTab();
      showToast(`Mesocycle set to Week ${w}`);
    });
  });

  container.querySelectorAll('[data-meso-deload]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const currentDeload = Boolean(state.settings.activeMesocycle?.isDeload);
      const nextMeso = {
        ...(state.settings.activeMesocycle || {}),
        isDeload: !currentDeload
      };
      state.settings = await updateSettings({ activeMesocycle: nextMeso });
      renderMainTab();
      showToast(!currentDeload ? '🧘 Deload Week activated (85% load targets)' : 'Back to Progressive Overload');
    });
  });
}

/* =========================================================
   TAB 1: HOME HUB
   ========================================================= */
function getWorkoutsThisWeekCount() {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = (day === 0 ? -6 : 1) - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMon);
  monday.setHours(0, 0, 0, 0);
  return state.workouts.filter((w) => w.finishedAt >= monday.getTime()).length;
}

function renderHomeView() {
  const unit = state.settings.unit;
  const weekCount = getWorkoutsThisWeekCount();
  const goal = state.settings.weeklyWorkoutGoal || 5;
  const streak = computeRestAwareStreak({
    workouts: state.workouts,
    weeklyGoal: goal,
    shieldedWeeks: state.settings.shieldedWeeks || []
  });
  const rankProfile = getCurrentRankProfile(streak.streakWeeks);
  const questsDone = rankProfile.quests.filter((q) => q.completed).length;
  const discSnap = computeDisciplineSnapshot({ habits: state.habits, habitLogs: state.habitLogs });
  const totalPRs = state.workouts.reduce((sum, w) => sum + (w.prsHit?.length || 0), 0);

  const todayDow = new Date().getDay();
  const todaySlot = WEEKLY_SCHEDULE.find((d) => d.dayIndex === todayDow) || WEEKLY_SCHEDULE[0];
  const todayRoutine = todaySlot.routineId
    ? state.routines.find((r) => r.id === todaySlot.routineId)
    : null;

  const recentWorkouts = state.workouts.slice(0, 3);
  const isPaused = Boolean(state.activeWorkout?.pausedAt);

  const heroTitle = state.activeWorkout
    ? `${isPaused ? 'Paused' : 'In Progress'}: ${escapeHtml(state.activeWorkout.name)}`
    : todaySlot.isRest
      ? `${todaySlot.short} · Rest & Active Recovery`
      : `Today: ${escapeHtml(todayRoutine?.name || todaySlot.label)}`;

  const heroSub = todaySlot.isRest && !state.activeWorkout
    ? escapeHtml(todaySlot.recoveryNote)
    : `${escapeHtml(todayRoutine?.focus || '5-Day Strength & Growth')} · Auto-progression suggests weight once all sets hit top reps.`;

  let heroCtaHtml = `<button class="primary-cta" id="home-empty-start-btn" type="button">+ Start Empty Workout</button>`;
  if (state.activeWorkout) {
    heroCtaHtml = `
      <div style="display:flex;gap:8px">
        <button class="primary-cta" id="home-resume-btn" style="flex:1" type="button">
          ${isPaused ? '▶ Resume' : 'Open'} "${escapeHtml(state.activeWorkout.name)}"
        </button>
        <button class="cancel-workout-btn" id="home-cancel-wk-btn" type="button" style="padding:0 14px">
          ✕ Cancel
        </button>
      </div>
    `;
  } else if (todayRoutine) {
    heroCtaHtml = `<button class="primary-cta" data-start-routine="${todayRoutine.id}" type="button">Start ${escapeHtml(todayRoutine.name)} ⚡</button>`;
  }

  els.mainView.innerHTML = `
    <div class="week-strip" aria-label="Weekly 5-Day Split Schedule">
      ${WEEKLY_SCHEDULE.map((slot) => `
        <button
          type="button"
          class="day-pill ${slot.dayIndex === todayDow ? 'today' : ''} ${slot.isRest ? 'rest' : ''}"
          ${slot.routineId ? `data-start-routine="${slot.routineId}"` : `data-rest-info="${escapeHtml(slot.recoveryNote || '')}"`}
          title="${slot.short}: ${slot.label}"
        >
          <span class="day-pill-name">${slot.short}</span>
          <span class="day-pill-tag">${slot.label}</span>
        </button>
      `).join('')}
    </div>

    <div class="hero-card">
      <span class="hero-kicker">⚡ 5-DAY STRENGTH &amp; GROWTH</span>
      <h1 class="hero-title">${heroTitle}</h1>
      <p class="hero-sub">${heroSub}</p>
      <div class="stat-strip">
        <div class="stat-tile">
          <span class="stat-val">${weekCount}/${goal}</span>
          <span class="stat-lbl">This Week</span>
        </div>
        <div class="stat-tile">
          <span class="stat-val" style="color: var(--accent-volt)">🔥 ${streak.streakWeeks}w</span>
          <span class="stat-lbl">Protected Streak</span>
        </div>
        <div class="stat-tile">
          <span class="stat-val" style="color: var(--accent-amber)">${totalPRs}</span>
          <span class="stat-lbl">PRs Crushed</span>
        </div>
      </div>
      ${heroCtaHtml}
    </div>

    ${renderHomeDisciplineCardHtml(discSnap)}

    <button
      id="home-open-ranks-btn"
      class="home-rank-banner"
      type="button"
      style="border-color:${rankProfile.overallTier.border}"
    >
      ${renderTierEmblemSvg(rankProfile.overallTier, rankProfile.overallLabel.split(' ')[1] || '', 46)}
      <div style="flex:1;min-width:0">
        <div style="font-size:10.5px;font-weight:900;letter-spacing:0.1em;color:${rankProfile.overallTier.color};text-transform:uppercase">
          LVL ${rankProfile.level} · ${rankProfile.overallLabel}
        </div>
        <div style="font-size:12.5px;color:var(--text-primary);font-weight:700;margin-top:1px">
          ${rankProfile.strengthScore} SP · ${questsDone}/${rankProfile.quests.length} Weekly Quests Done
        </div>
      </div>
      <span style="font-size:12px;font-weight:800;color:var(--accent-cyan)">Ranks →</span>
    </button>

    ${renderMesocycleCardHtml()}

    <div class="section-head">
      <h2 class="section-title">5-Day Split Program</h2>
      <button class="ghost-btn" id="home-see-routines-btn" type="button" style="padding:2px 6px;color:var(--accent-cyan)">Manage →</button>
    </div>
    <div class="card-list">
      ${state.routines.map((rt) => renderRoutineCardHtml(rt, true)).join('')}
    </div>

    <div class="section-head">
      <h2 class="section-title">Recent Sessions</h2>
    </div>
    ${
      recentWorkouts.length === 0
        ? `<div class="routine-card" style="text-align:center;color:var(--text-secondary)">
            No logged sessions yet. Tap any day of your 5-Day Split above to set your baseline!
          </div>`
        : `<div class="card-list">
            ${recentWorkouts.map((w) => `
              <div class="history-card" data-open-workout="${w.id}" style="cursor:pointer">
                <div class="routine-top">
                  <h3 class="routine-name">${escapeHtml(w.name)}</h3>
                  ${w.prsHit?.length ? `<span class="tag-badge amber">🏆 ${w.prsHit.length} PR${w.prsHit.length > 1 ? 's' : ''}</span>` : `<span class="tag-badge">${formatDateFriendly(w.finishedAt)}</span>`}
                </div>
                <div class="routine-exercises-preview" style="margin-bottom:0">
                  ${formatDateFriendly(w.finishedAt)} · ${formatDurationClock(w.durationSec)} · ${w.workingSetCount || 0} sets · ${formatWeightValue(w.totalVolumeKg || 0, unit)} ${unit} vol
                </div>
              </div>
            `).join('')}
          </div>`
    }
  `;

  bindMesocycleEvents(els.mainView);

  document.getElementById('home-resume-btn')?.addEventListener('click', () => {
    state.isWorkoutMinimized = false;
    syncWorkoutSheetVisibility();
    renderActiveWorkoutBody();
  });
  document.getElementById('home-cancel-wk-btn')?.addEventListener('click', () => openCancelWorkoutModal());
  document.getElementById('home-empty-start-btn')?.addEventListener('click', () => startNewWorkout(null));
  document.getElementById('home-see-routines-btn')?.addEventListener('click', () => {
    state.currentTab = 'train';
    state.trainSubView = 'splits';
    renderMainTab();
  });
  document.getElementById('home-open-ranks-btn')?.addEventListener('click', () => {
    state.currentTab = 'ranks';
    renderMainTab();
  });
  document.getElementById('home-open-disc-btn')?.addEventListener('click', () => {
    state.currentTab = 'discipline';
    renderMainTab();
  });
  els.mainView.querySelectorAll('[data-quick-habit]').forEach((chip) => {
    chip.addEventListener('click', async () => {
      await toggleHabitForToday(chip.dataset.quickHabit);
      renderHomeView();
    });
  });

  els.mainView.querySelectorAll('[data-start-routine]').forEach((btn) => {
    btn.addEventListener('click', () => startNewWorkout(btn.dataset.startRoutine));
  });
  els.mainView.querySelectorAll('[data-rest-info]').forEach((btn) => {
    btn.addEventListener('click', () => showToast(`🛡️ ${btn.dataset.restInfo}`));
  });
  els.mainView.querySelectorAll('[data-open-workout]').forEach((card) => {
    card.addEventListener('click', () => openWorkoutDetailModal(card.dataset.openWorkout));
  });
}

/* =========================================================
   TAB 2: TRAIN (ROUTINES, MESOCYCLE & GYM PROFILES)
   ========================================================= */
function renderRoutineCardHtml(rt, compact = false) {
  const names = (rt.exercises || [])
    .map((item) => state.exercisesById[item.exerciseId]?.name || 'Exercise')
    .join(' · ');

  return `
    <div class="routine-card">
      <div class="routine-top">
        <div>
          <h3 class="routine-name">${escapeHtml(rt.name)}</h3>
          ${rt.focus ? `<div style="font-size:11.5px;color:var(--accent-cyan);margin-top:2px">${escapeHtml(rt.focus)}</div>` : ''}
        </div>
        <span class="tag-badge">${escapeHtml(rt.tag || 'Routine')}</span>
      </div>
      <p class="routine-exercises-preview">${escapeHtml(names || 'No exercises added yet')}</p>
      <div class="routine-actions">
        <button class="start-routine-btn" data-start-routine="${rt.id}" type="button">Start Workout ⚡</button>
        ${
          compact
            ? ''
            : `<button class="secondary-cta" data-delete-routine="${rt.id}" type="button" title="Delete template">✕</button>`
        }
      </div>
    </div>
  `;
}

function renderTrainView() {
  const subToggleHtml = `
    <div class="segmented-bar" style="grid-template-columns:1fr 1fr;margin-bottom:14px">
      <button class="seg-btn ${state.trainSubView === 'splits' ? 'active' : ''}" data-train-sub="splits" type="button">
        5-Day Split &amp; Templates
      </button>
      <button class="seg-btn ${state.trainSubView === 'arsenal' ? 'active' : ''}" data-train-sub="arsenal" type="button">
        Exercise Arsenal (${state.exercises.length})
      </button>
    </div>
  `;

  if (state.trainSubView === 'arsenal') {
    renderExercisesView(subToggleHtml);
    return;
  }

  els.mainView.innerHTML = `
    ${subToggleHtml}
    <div style="display:flex;gap:8px;margin-bottom:14px">
      <button class="primary-cta" id="train-empty-btn" style="flex:1" type="button">
        + Start Empty Workout
      </button>
      <button class="secondary-cta" id="train-gym-btn" type="button">
        🏋️ Gym Setup
      </button>
    </div>

    ${renderMesocycleCardHtml()}

    <div class="section-head">
      <h2 class="section-title">Saved Routine Templates (${state.routines.length})</h2>
      <button class="pill-btn" id="new-routine-btn" type="button">+ New Split</button>
    </div>

    <div class="card-list">
      ${state.routines.map((rt) => renderRoutineCardHtml(rt, false)).join('')}
    </div>
  `;

  els.mainView.querySelectorAll('[data-train-sub]').forEach((b) => {
    b.addEventListener('click', () => {
      state.trainSubView = b.dataset.trainSub;
      renderTrainView();
    });
  });

  bindMesocycleEvents(els.mainView);

  document.getElementById('train-empty-btn')?.addEventListener('click', () => startNewWorkout(null));
  document.getElementById('train-gym-btn')?.addEventListener('click', () => openGymProfilesModal());
  document.getElementById('new-routine-btn')?.addEventListener('click', () => openNewRoutineModal());

  els.mainView.querySelectorAll('[data-start-routine]').forEach((btn) => {
    btn.addEventListener('click', () => startNewWorkout(btn.dataset.startRoutine));
  });
  els.mainView.querySelectorAll('[data-delete-routine]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rt = state.routines.find((r) => r.id === btn.dataset.deleteRoutine);
      if (!rt) return;
      openConfirmModal({
        title: `Delete "${rt.name}"?`,
        message: 'This removes the routine template. Your past logged workouts remain untouched.',
        confirmLabel: 'Delete Template',
        onConfirm: async () => {
          await deleteRecord('routines', rt.id);
          await reloadCoreData();
          renderTrainView();
          showToast('Routine deleted');
        }
      });
    });
  });
}

/* =========================================================
   SOLO RPG RANKS & WEEKLY QUESTS TAB (MODULE 4)
   ========================================================= */
function getCurrentRankProfile(streakWeeksOverride = null) {
  const goal = state.settings.weeklyWorkoutGoal || 5;
  const sw = streakWeeksOverride !== null
    ? streakWeeksOverride
    : computeRestAwareStreak({
        workouts: state.workouts,
        weeklyGoal: goal,
        shieldedWeeks: state.settings.shieldedWeeks || []
      }).streakWeeks;

  const discSnap = computeDisciplineSnapshot({ habits: state.habits, habitLogs: state.habitLogs });

  return computeAthleteRankProfile({
    allSets: state.allSets,
    workouts: state.workouts,
    routines: state.routines,
    exercisesById: state.exercisesById,
    bodyweightKg: state.settings.bodyweightKg || 75,
    weeklyGoal: goal,
    streakWeeks: sw,
    extraXp: discSnap.disciplineBonusXp
  });
}

function renderRanksView() {
  const unit = state.settings.unit;
  const bwKg = state.settings.bodyweightKg || 75;
  const profile = getCurrentRankProfile();

  els.mainView.innerHTML = renderRanksArenaHtml({
    profile,
    unit,
    bodyweightKg: bwKg,
    filterMode: state.rankFilterMode
  });

  els.mainView.querySelectorAll('[data-rank-filter]').forEach((b) => {
    b.addEventListener('click', () => {
      state.rankFilterMode = b.dataset.rankFilter;
      renderRanksView();
    });
  });

  els.mainView.querySelectorAll('[data-open-ladder]').forEach((card) => {
    card.addEventListener('click', () => {
      const lr = profile.liftRanks.find((r) => r.exerciseId === card.dataset.openLadder);
      if (!lr) return;
      openModal(renderLiftTierStandardsModalHtml({ liftRank: lr, bodyweightKg: bwKg, unit }));
      document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
    });
  });
}

/* =========================================================
   TAB 4: STATS (HEATMAP, STREAKS, TRENDS & DATA VAULT)
   ========================================================= */
function renderStatsView() {
  const statsSubToggleHtml = `
    <div class="segmented-bar" style="grid-template-columns:1fr 1fr;margin-bottom:14px">
      <button class="seg-btn ${state.statsSubView === 'analytics' ? 'active' : ''}" data-stats-sub="analytics" type="button">
        Volume &amp; Trends
      </button>
      <button class="seg-btn ${state.statsSubView === 'logs' ? 'active' : ''}" data-stats-sub="logs" type="button">
        Combat Logs (${state.workouts.length})
      </button>
    </div>
  `;

  if (state.statsSubView === 'logs') {
    renderHistoryView(statsSubToggleHtml);
    return;
  }

  const unit = state.settings.unit;
  const goal = state.settings.weeklyWorkoutGoal || 5;
  const streak = computeRestAwareStreak({
    workouts: state.workouts,
    weeklyGoal: goal,
    shieldedWeeks: state.settings.shieldedWeeks || []
  });

  const mode = state.heatmapMode || 'this_week';
  const { totals, contributors } = computeMuscleVolumeMap({
    mode,
    allSets: state.allSets,
    workouts: state.workouts,
    routines: state.routines,
    exercisesById: state.exercisesById
  });

  // Inspector detail for tapped muscle
  let inspectorHtml = '';
  if (state.selectedMuscle && contributors[state.selectedMuscle]) {
    const entries = Object.entries(contributors[state.selectedMuscle]).sort((a, b) => b[1] - a[1]);
    const totalVal = Number((totals[state.selectedMuscle] || 0).toFixed(1));
    inspectorHtml = `
      <div class="muscle-inspector-box">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
          <strong style="color:var(--accent-cyan)">${escapeHtml(state.selectedMuscle)} · ${totalVal} fractional sets</strong>
          <button id="clear-muscle-sel-btn" class="ghost-btn" style="padding:2px 6px;font-size:11px" type="button">✕</button>
        </div>
        ${
          entries.length === 0
            ? `<span style="color:var(--text-secondary)">No sets logged in this window yet (1.0× direct, 0.5× secondary).</span>`
            : entries.map(([exName, cnt]) => `<span class="tag-badge" style="margin:2px 4px 2px 0;display:inline-block">${escapeHtml(exName)}: ${Number(cnt.toFixed(1))}</span>`).join('')
        }
      </div>
    `;
  }

  // Exercise options for Trend Chart (put lifts with logged sets first)
  const setCountByEx = {};
  for (const s of state.allSets) {
    if (s.type !== 'warmup') setCountByEx[s.exerciseId] = (setCountByEx[s.exerciseId] || 0) + 1;
  }
  const sortedForChart = state.exercises.slice().sort((a, b) => {
    const diff = (setCountByEx[b.id] || 0) - (setCountByEx[a.id] || 0);
    return diff !== 0 ? diff : a.name.localeCompare(b.name);
  });
  if (!state.exercisesById[state.trendExerciseId] && sortedForChart[0]) {
    state.trendExerciseId = sortedForChart[0].id;
  }
  const activeTrendEx = state.exercisesById[state.trendExerciseId];
  const exSets = state.allSets
    .filter((s) => s.exerciseId === state.trendExerciseId)
    .sort((a, b) => (a.completedAt || 0) - (b.completedAt || 0));

  const trendSeries = buildExerciseTrendSeries({
    exercise: activeTrendEx,
    sets: exSets,
    workoutsById: state.workoutsById,
    bodyweightKg: state.settings.bodyweightKg || 75
  });

  const bwDisplay = formatWeightValue(state.settings.bodyweightKg || 75, unit);

  els.mainView.innerHTML = `
    ${statsSubToggleHtml}
    <!-- 1. REST-DAY-AWARE WEEKLY STREAK -->
    <div class="section-head">
      <h2 class="section-title">Rest-Aware Consistency</h2>
      <button id="toggle-week-shield-btn" class="pill-btn" type="button" style="font-size:11px">
        ${streak.isCurrentShielded ? '🛡️ Shield ON' : '🛡️ Exam/Sick Shield'}
      </button>
    </div>
    <div class="streak-card">
      <div class="routine-top">
        <div>
          <div style="font-size:13.5px;font-weight:900;color:var(--text-primary)">${escapeHtml(streak.statusHeadline)}</div>
          <div style="font-size:12px;color:var(--text-secondary);margin-top:2px">${escapeHtml(streak.statusDetail)}</div>
        </div>
        <div style="text-align:right">
          <strong style="font-size:22px;font-weight:900;color:var(--accent-volt)">🔥 ${streak.streakWeeks}</strong>
          <span style="display:block;font-size:10px;color:var(--text-secondary);text-transform:uppercase">Week Streak</span>
        </div>
      </div>

      <div class="week-history-grid">
        ${streak.recentWeeks.map((w) => `
          <div class="week-hist-pill ${w.met ? 'met' : ''} ${w.shielded ? 'shielded' : ''} ${w.isCurrent ? 'current' : ''}">
            <strong style="display:block;font-size:12px">${w.shielded ? '🛡️' : `${w.count}/${w.goal}`}</strong>
            <span style="color:var(--text-secondary)">${w.isCurrent ? 'Now' : w.shortLabel}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- 2. ANATOMICAL MUSCLE VOLUME HEATMAP -->
    <div class="section-head">
      <h2 class="section-title">Muscle Volume Heatmap</h2>
      <span style="font-size:11px;color:var(--text-secondary)">Tap muscle to inspect</span>
    </div>

    <div class="segmented-bar">
      <button class="seg-btn ${mode === 'this_week' ? 'active' : ''}" data-hm-mode="this_week" type="button">This Week</button>
      <button class="seg-btn ${mode === 'last_7d' ? 'active' : ''}" data-hm-mode="last_7d" type="button">Last 7 Days</button>
      <button class="seg-btn ${mode === 'blueprint' ? 'active' : ''}" data-hm-mode="blueprint" type="button">5-Day Blueprint</button>
    </div>

    ${inspectorHtml}
    ${renderBodyHeatmapSectionHtml({ totals, selectedMuscle: state.selectedMuscle })}

    <!-- 3. STRENGTH & e1RM PROGRESSION CHART -->
    <div class="section-head">
      <h2 class="section-title">Lift Progression Curve</h2>
    </div>
    <div class="trend-card">
      <select id="trend-ex-select" class="select-field" style="margin-bottom:8px">
        ${sortedForChart.map((ex) => {
          const cnt = setCountByEx[ex.id] || 0;
          return `
            <option value="${ex.id}" ${ex.id === state.trendExerciseId ? 'selected' : ''}>
              ${escapeHtml(ex.name)}${cnt > 0 ? ` (${cnt} sets)` : ''}
            </option>
          `;
        }).join('')}
      </select>

      <div class="segmented-bar" style="margin-bottom:10px">
        <button class="seg-btn ${state.trendMetric === 'e1rm' ? 'active' : ''}" data-trend-metric="e1rm" type="button">Est. 1RM</button>
        <button class="seg-btn ${state.trendMetric === 'load' ? 'active' : ''}" data-trend-metric="load" type="button">Top Load</button>
        <button class="seg-btn ${state.trendMetric === 'volume' ? 'active' : ''}" data-trend-metric="volume" type="button">Session Vol</button>
      </div>

      ${renderTrendChartHtml({
        series: trendSeries,
        metric: state.trendMetric,
        unit,
        isAssisted: Boolean(activeTrendEx?.isAssisted)
      })}
    </div>

    <!-- 4. ATHLETE SETTINGS & LOCAL DATA VAULT (8A) -->
    <div class="section-head">
      <h2 class="section-title">Athlete &amp; Local Data Vault</h2>
    </div>
    <div class="routine-card" style="margin-bottom:18px">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">
        <div>
          <label style="font-size:11px;color:var(--text-secondary);font-weight:700">Bodyweight (${unit.toUpperCase()})</label>
          <input id="vault-bw-input" class="text-field" style="margin:4px 0 0" type="number" inputmode="decimal" step="any" value="${bwDisplay}" />
        </div>
        <div>
          <label style="font-size:11px;color:var(--text-secondary);font-weight:700">Weekly Session Goal</label>
          <input id="vault-goal-input" class="text-field" style="margin:4px 0 0" type="number" inputmode="numeric" min="1" max="7" value="${goal}" />
        </div>
      </div>
      <button id="save-athlete-settings-btn" class="secondary-cta" style="width:100%;margin-bottom:12px" type="button">
        Save Athlete Profile
      </button>

      <div style="border-top:1px solid var(--border-subtle);padding-top:12px">
        <div style="font-size:11.5px;color:var(--text-secondary);margin-bottom:8px">
          <strong>100% Offline Ownership:</strong> ${state.workouts.length} workouts · ${state.allSets.length} sets stored locally on device.
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
          <button id="export-csv-btn" class="start-routine-btn" type="button">⬇ Export CSV</button>
          <button id="export-json-btn" class="start-routine-btn" type="button">⬇ Backup JSON</button>
        </div>
        <label class="secondary-cta" style="display:block;text-align:center;cursor:pointer">
          ⬆ Restore Vault from JSON Backup
          <input id="import-json-input" type="file" accept=".json,application/json" class="hidden" />
        </label>
      </div>
    </div>
  `;

  // Bind Stats Sub-View Toggle
  els.mainView.querySelectorAll('[data-stats-sub]').forEach((b) => {
    b.addEventListener('click', () => {
      state.statsSubView = b.dataset.statsSub;
      renderStatsView();
    });
  });

  // Bind Streak Shield Toggle
  document.getElementById('toggle-week-shield-btn')?.addEventListener('click', async () => {
    const shields = new Set(state.settings.shieldedWeeks || []);
    if (shields.has(streak.currentWeekKey)) {
      shields.delete(streak.currentWeekKey);
      showToast('Removed Recovery Shield for this week');
    } else {
      shields.add(streak.currentWeekKey);
      showToast('🛡️ Recovery Shield activated — Streak protected this week!');
    }
    state.settings = await updateSettings({ shieldedWeeks: Array.from(shields) });
    renderStatsView();
  });

  // Bind Heatmap Mode Switcher
  els.mainView.querySelectorAll('[data-hm-mode]').forEach((b) => {
    b.addEventListener('click', () => {
      state.heatmapMode = b.dataset.hmMode;
      state._autoSelectedBlueprint = false;
      renderStatsView();
    });
  });

  // Bind Interactive SVG Regions & Muscle Bars
  const selectMuscle = (m) => {
    state.selectedMuscle = state.selectedMuscle === m ? null : m;
    renderStatsView();
  };
  els.mainView.querySelectorAll('[data-muscle]').forEach((el) => {
    el.addEventListener('click', () => selectMuscle(el.dataset.muscle));
  });
  els.mainView.querySelectorAll('[data-muscle-row]').forEach((el) => {
    el.addEventListener('click', () => selectMuscle(el.dataset.muscleRow));
  });
  document.getElementById('clear-muscle-sel-btn')?.addEventListener('click', () => {
    state.selectedMuscle = null;
    renderStatsView();
  });

  // Bind Trend Chart Controls
  document.getElementById('trend-ex-select')?.addEventListener('change', (e) => {
    state.trendExerciseId = e.target.value;
    renderStatsView();
  });
  els.mainView.querySelectorAll('[data-trend-metric]').forEach((b) => {
    b.addEventListener('click', () => {
      state.trendMetric = b.dataset.trendMetric;
      renderStatsView();
    });
  });

  // Bind Athlete Settings Save
  document.getElementById('save-athlete-settings-btn')?.addEventListener('click', async () => {
    const bwInput = Number(document.getElementById('vault-bw-input')?.value);
    const goalInput = Math.min(7, Math.max(1, Math.round(Number(document.getElementById('vault-goal-input')?.value) || 5)));
    const bwKg = bwInput > 0 ? parseInputToKg(bwInput, unit) : (state.settings.bodyweightKg || 75);
    state.settings = await updateSettings({ bodyweightKg: bwKg, weeklyWorkoutGoal: goalInput });
    renderStatsView();
    showToast('Saved athlete profile');
  });

  // Bind Data Portability (CSV Export, JSON Backup, JSON Restore)
  document.getElementById('export-csv-btn')?.addEventListener('click', () => {
    exportWorkoutsCsv({
      workouts: state.workouts,
      allSets: state.allSets,
      exercisesById: state.exercisesById,
      unit
    });
    showToast('⬇ Downloaded workout CSV');
  });

  document.getElementById('export-json-btn')?.addEventListener('click', async () => {
    const dump = await dumpAllStores();
    exportVaultBackupJson(dump);
    showToast('⬇ Downloaded full JSON backup');
  });

  document.getElementById('import-json-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rawText = await file.text();
      const { stores, summary } = parseVaultBackupJson(rawText);
      openConfirmModal({
        title: 'Restore Vault Backup?',
        message: `Found ${summary.workouts} workouts, ${summary.sets} sets, ${summary.routines} routines, and ${summary.exercises} exercises. This replaces current on-device data.`,
        confirmLabel: 'Restore Backup',
        keepLabel: 'Cancel',
        onConfirm: async () => {
          await restoreAllStores(stores);
          await initStore();
          await reloadCoreData();
          renderAll();
          showToast('⚡ Vault backup restored!');
        }
      });
    } catch (err) {
      showToast(`Import error: ${err.message}`);
    }
  });
}

/* =========================================================
   TAB 4: EXERCISES LIBRARY & LIFT HISTORY
   ========================================================= */
function renderExercisesView(prefixHtml = '') {
  const categories = ['All', 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'];
  const q = state.exerciseSearchQuery.trim().toLowerCase();
  const filtered = state.exercises.filter((ex) => {
    const matchCat = state.exerciseFilterCat === 'All' || ex.category === state.exerciseFilterCat;
    const matchQ = !q
      || ex.name.toLowerCase().includes(q)
      || ex.primaryMuscles.some((m) => m.toLowerCase().includes(q))
      || ex.equipment.toLowerCase().includes(q)
      || (ex.station || '').toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  els.mainView.innerHTML = `
    ${prefixHtml}
    <div class="section-head">
      <h2 class="section-title">Exercise Arsenal (${filtered.length})</h2>
      <button class="pill-btn" id="create-ex-btn" type="button">+ Custom Lift</button>
    </div>

    <input
      id="ex-search-input"
      class="search-input"
      type="search"
      placeholder="Search exercise, muscle, station, or barbell/cable..."
      value="${escapeHtml(state.exerciseSearchQuery)}"
    />

    <div class="filter-pills">
      ${categories.map((cat) => `
        <button class="filter-pill ${state.exerciseFilterCat === cat ? 'active' : ''}" data-cat="${cat}" type="button">
          ${cat}
        </button>
      `).join('')}
    </div>

    <div class="card-list" id="ex-library-list">
      ${filtered.map((ex) => `
        <div class="exercise-list-item" data-inspect-ex="${ex.id}" style="cursor:pointer">
          <div class="routine-top">
            <h3 class="routine-name" style="font-size:15px">${escapeHtml(ex.name)}</h3>
            <span class="tag-badge">${escapeHtml(ex.equipment)}</span>
          </div>
          <div class="routine-exercises-preview" style="margin:4px 0 0">
            Primary: <strong>${escapeHtml(ex.primaryMuscles.join(', '))}</strong>
            ${ex.station ? ` · ${escapeHtml(ex.station)}` : ''}
          </div>
        </div>
      `).join('')}
    </div>
  `;

  const searchEl = document.getElementById('ex-search-input');
  els.mainView.querySelectorAll('[data-train-sub]').forEach((b) => {
    b.addEventListener('click', () => {
      state.trainSubView = b.dataset.trainSub;
      renderTrainView();
    });
  });

  const refreshArsenal = () => {
    if (state.currentTab === 'train') renderTrainView();
    else renderExercisesView();
  };

  searchEl?.addEventListener('input', (e) => {
    state.exerciseSearchQuery = e.target.value;
    const pos = e.target.selectionStart;
    refreshArsenal();
    const nextInput = document.getElementById('ex-search-input');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(pos, pos);
    }
  });

  document.getElementById('create-ex-btn')?.addEventListener('click', () => openCreateExerciseModal());

  els.mainView.querySelectorAll('[data-cat]').forEach((pill) => {
    pill.addEventListener('click', () => {
      state.exerciseFilterCat = pill.dataset.cat;
      refreshArsenal();
    });
  });

  els.mainView.querySelectorAll('[data-inspect-ex]').forEach((row) => {
    row.addEventListener('click', () => openExerciseHistoryModal(row.dataset.inspectEx));
  });
}

/* =========================================================
   TAB 4: WORKOUT HISTORY
   ========================================================= */
function renderHistoryView(prefixHtml = '') {
  const unit = state.settings.unit;

  els.mainView.innerHTML = `
    ${prefixHtml}
    <div class="section-head">
      <h2 class="section-title">Completed Workouts (${state.workouts.length})</h2>
    </div>
    ${
      state.workouts.length === 0
        ? `<div class="routine-card" style="text-align:center;color:var(--text-secondary)">
            Your completed workouts and PR badges will appear here.
          </div>`
        : `<div class="card-list">
            ${state.workouts.map((w) => `
              <div class="history-card" data-open-workout="${w.id}" style="cursor:pointer">
                <div class="routine-top">
                  <h3 class="routine-name">${escapeHtml(w.name)}</h3>
                  ${
                    w.prsHit?.length
                      ? `<span class="tag-badge amber">🏆 ${w.prsHit.length} PR${w.prsHit.length > 1 ? 's' : ''}</span>`
                      : `<span class="tag-badge">${formatDateFriendly(w.finishedAt)}</span>`
                  }
                </div>
                <div class="routine-exercises-preview" style="margin:6px 0 0">
                  <strong>${formatDateFriendly(w.finishedAt)}</strong> · ⏱ ${formatDurationClock(w.durationSec)} · ${w.workingSetCount || 0} working sets · ${formatWeightValue(w.totalVolumeKg || 0, unit)} ${unit}
                </div>
              </div>
            `).join('')}
          </div>`
    }
  `;

  els.mainView.querySelectorAll('[data-stats-sub]').forEach((b) => {
    b.addEventListener('click', () => {
      state.statsSubView = b.dataset.statsSub;
      renderStatsView();
    });
  });

  els.mainView.querySelectorAll('[data-open-workout]').forEach((card) => {
    card.addEventListener('click', () => openWorkoutDetailModal(card.dataset.openWorkout));
  });
}

/* =========================================================
   TAB 5: DAILY DISCIPLINE LAYER (MODULE 5 — HABITS, FOCUS, BREATH)
   ========================================================= */
async function getOrCreateTodayHabitLog() {
  const todayKey = getTodayDateKey();
  const found = state.habitLogs.find((l) => l.id === todayKey);
  if (found) return { ...found, completedHabitIds: [...(found.completedHabitIds || [])] };
  return createEmptyDayLog(todayKey);
}

async function toggleHabitForToday(habitId) {
  const log = await getOrCreateTodayHabitLog();
  const set = new Set(log.completedHabitIds);
  const adding = !set.has(habitId);
  if (adding) set.add(habitId);
  else set.delete(habitId);
  log.completedHabitIds = Array.from(set);

  await putRecord('habitLogs', log);
  state.habitLogs = await getAll('habitLogs');

  if (adding) {
    const snap = computeDisciplineSnapshot({ habits: state.habits, habitLogs: state.habitLogs });
    if (snap.pctToday === 100) {
      showToast('🔥 100% Daily Non-Negotiables Complete!', 'pr');
    }
  }
}

function renderDisciplineView() {
  const snap = computeDisciplineSnapshot({ habits: state.habits, habitLogs: state.habitLogs });

  els.mainView.innerHTML = renderDisciplineTabHtml({
    snap,
    subMode: state.discSubMode,
    focusState: state.focusState,
    breathState: state.breathState
  });

  els.mainView.querySelectorAll('[data-disc-sub]').forEach((b) => {
    b.addEventListener('click', () => {
      state.discSubMode = b.dataset.discSub;
      renderDisciplineView();
    });
  });

  // Habits Mode Events
  els.mainView.querySelectorAll('[data-toggle-habit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await toggleHabitForToday(btn.dataset.toggleHabit);
      renderDisciplineView();
    });
  });

  els.mainView.querySelectorAll('[data-delete-habit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hab = state.habits.find((h) => h.id === btn.dataset.deleteHabit);
      if (!hab) return;
      openConfirmModal({
        title: `Remove "${hab.title}"?`,
        message: 'Removes this habit from your daily checklist.',
        confirmLabel: 'Remove',
        onConfirm: async () => {
          await deleteRecord('habits', hab.id);
          state.habits = await getAll('habits');
          renderDisciplineView();
          showToast('Habit removed');
        }
      });
    });
  });

  document.getElementById('add-habit-btn')?.addEventListener('click', () => openCreateHabitModal());

  // Deep Focus Timer Events
  els.mainView.querySelectorAll('[data-focus-preset]').forEach((b) => {
    b.addEventListener('click', () => {
      const mins = Number(b.dataset.focusPreset);
      state.focusState.selectedMinutes = mins;
      state.focusState.remainingSec = mins * 60;
      state.focusState.isPaused = false;
      renderDisciplineView();
    });
  });

  document.getElementById('focus-primary-btn')?.addEventListener('click', () => toggleFocusTimer());
  document.getElementById('focus-reset-btn')?.addEventListener('click', () => resetFocusTimer());

  // Guided Breathwork Events
  els.mainView.querySelectorAll('[data-breath-proto]').forEach((b) => {
    b.addEventListener('click', () => {
      stopBreathProtocol(false);
      state.breathState.protocolId = b.dataset.breathProto;
      renderDisciplineView();
    });
  });

  document.getElementById('breath-toggle-btn')?.addEventListener('click', () => {
    if (state.breathState.isRunning) stopBreathProtocol(false);
    else startBreathProtocol();
  });
}

function openCreateHabitModal() {
  const icons = ['⚡', '📖', '🧘', '🥗', '🚫', '☀️', '🧠', '🥊'];
  let pickedIcon = '⚡';

  const renderForm = (draftTitle = '') => {
    openModal(`
      <div class="modal-header">
        <h3 class="modal-title">+ New Daily Non-Negotiable</h3>
        <button class="ghost-btn" id="close-modal-btn" type="button">Cancel</button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap">
        ${icons.map((ic) => `
          <button
            type="button"
            class="filter-pill ${pickedIcon === ic ? 'active' : ''}"
            data-pick-hab-icon="${ic}"
          >
            ${ic}
          </button>
        `).join('')}
      </div>
      <input id="new-habit-title" class="text-field" type="text" placeholder="e.g., 45m IB Past Paper Practice" value="${escapeHtml(draftTitle)}" />
      <button id="save-new-habit-btn" class="primary-cta" type="button">Add Daily Habit</button>
    `);

    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
    els.modalSheet.querySelectorAll('[data-pick-hab-icon]').forEach((b) => {
      b.addEventListener('click', () => {
        const cur = document.getElementById('new-habit-title')?.value || '';
        pickedIcon = b.dataset.pickHabIcon;
        renderForm(cur);
      });
    });

    document.getElementById('save-new-habit-btn')?.addEventListener('click', async () => {
      const title = document.getElementById('new-habit-title')?.value.trim();
      if (!title) {
        showToast('Enter a habit title');
        return;
      }
      const newHab = {
        id: uid('hab'),
        icon: pickedIcon,
        title,
        sortOrder: state.habits.length + 1
      };
      await putRecord('habits', newHab);
      state.habits = await getAll('habits');
      closeModal();
      renderDisciplineView();
      showToast(`Added "${title}"`);
    });
  };

  renderForm('');
}

/* Deep Focus Timer Controller */
function toggleFocusTimer() {
  restTimer.unlockAudio();
  const fs = state.focusState;

  if (fs.isRunning) {
    fs.remainingSec = Math.max(1, Math.ceil((fs.endAtMs - Date.now()) / 1000));
    fs.isRunning = false;
    fs.isPaused = true;
    if (focusIntervalId) { clearInterval(focusIntervalId); focusIntervalId = null; }
  } else {
    const secs = fs.isPaused ? fs.remainingSec : fs.selectedMinutes * 60;
    fs.remainingSec = secs;
    fs.endAtMs = Date.now() + secs * 1000;
    fs.isRunning = true;
    fs.isPaused = false;
    if (focusIntervalId) clearInterval(focusIntervalId);
    focusIntervalId = setInterval(tickFocusTimer, 300);
  }

  if (state.currentTab === 'discipline') renderDisciplineView();
}

function resetFocusTimer() {
  if (focusIntervalId) { clearInterval(focusIntervalId); focusIntervalId = null; }
  state.focusState.isRunning = false;
  state.focusState.isPaused = false;
  state.focusState.remainingSec = state.focusState.selectedMinutes * 60;
  if (state.currentTab === 'discipline') renderDisciplineView();
}

async function tickFocusTimer() {
  const fs = state.focusState;
  if (!fs.isRunning) return;
  const remMs = fs.endAtMs - Date.now();

  if (remMs <= 0) {
    const minsEarned = fs.selectedMinutes;
    resetFocusTimer();
    if (state.settings.soundEnabled) restTimer.playChime();

    const log = await getOrCreateTodayHabitLog();
    log.focusMinutes = (Number(log.focusMinutes) || 0) + minsEarned;
    await putRecord('habitLogs', log);
    state.habitLogs = await getAll('habitLogs');

    showToast(`🎯 ${minsEarned}m Deep Focus Block Complete!`, 'pr');
    if (state.currentTab === 'discipline' || state.currentTab === 'home') renderMainTab();
    return;
  }

  fs.remainingSec = Math.ceil(remMs / 1000);
  const clockEl = document.getElementById('disc-focus-clock');
  if (clockEl) clockEl.textContent = formatDurationClock(fs.remainingSec);
}

/* Guided Breathing Pacer Controller */
function startBreathProtocol() {
  const bs = state.breathState;
  bs.isRunning = true;
  bs.startedAtMs = Date.now();
  tickBreathProtocol();
  if (breathIntervalId) clearInterval(breathIntervalId);
  breathIntervalId = setInterval(tickBreathProtocol, 250);
  if (state.currentTab === 'discipline') renderDisciplineView();
}

async function stopBreathProtocol(completedFull = false) {
  if (breathIntervalId) { clearInterval(breathIntervalId); breathIntervalId = null; }
  state.breathState.isRunning = false;
  state.breathState.phaseLabel = 'READY';
  state.breathState.currentScale = 0.75;
  state.breathState.currentColor = '#00F0FF';

  if (completedFull) {
    if (state.settings.soundEnabled) restTimer.playChime();
    const log = await getOrCreateTodayHabitLog();
    log.breathSessions = (Number(log.breathSessions) || 0) + 1;
    await putRecord('habitLogs', log);
    state.habitLogs = await getAll('habitLogs');
    showToast('🧘 Breathwork Protocol Complete! (+20 XP)', 'pr');
  }

  if (state.currentTab === 'discipline' || state.currentTab === 'home') renderMainTab();
}

function tickBreathProtocol() {
  const bs = state.breathState;
  if (!bs.isRunning) return;
  const proto = BREATH_PROTOCOLS.find((p) => p.id === bs.protocolId) || BREATH_PROTOCOLS[0];
  const elapsedSec = (Date.now() - bs.startedAtMs) / 1000;

  if (elapsedSec >= proto.totalSec) {
    stopBreathProtocol(true);
    return;
  }

  const cycleLen = proto.phases.reduce((sum, p) => sum + p.seconds, 0);
  const posInCycle = elapsedSec % cycleLen;

  let acc = 0;
  let activePhase = proto.phases[0];
  let secIntoPhase = 0;

  for (const ph of proto.phases) {
    if (posInCycle < acc + ph.seconds) {
      activePhase = ph;
      secIntoPhase = posInCycle - acc;
      break;
    }
    acc += ph.seconds;
  }

  bs.phaseLabel = activePhase.label;
  bs.phaseSecLeft = Math.max(1, Math.ceil(activePhase.seconds - secIntoPhase));
  bs.currentScale = activePhase.scale;
  bs.currentColor = activePhase.color;

  const orbEl = document.getElementById('breath-orb-circle');
  const lblEl = document.getElementById('breath-phase-label');
  const secEl = document.getElementById('breath-phase-sec');
  if (orbEl) {
    orbEl.style.transform = `scale(${bs.currentScale})`;
    orbEl.style.borderColor = bs.currentColor;
  }
  if (lblEl) lblEl.textContent = bs.phaseLabel;
  if (secEl) secEl.textContent = `${bs.phaseSecLeft}s`;
}

/* =========================================================
   ACTIVE WORKOUT ENGINE + PAUSE/CANCEL + MODULE 2 COACH
   ========================================================= */
function getActiveWorkoutElapsedSec(wk = state.activeWorkout) {
  if (!wk || !wk.startedAt) return 0;
  const endRef = wk.pausedAt || Date.now();
  const netMs = Math.max(0, endRef - wk.startedAt - (wk.accumulatedPausedMs || 0));
  return Math.floor(netMs / 1000);
}

async function togglePauseActiveWorkout() {
  const wk = state.activeWorkout;
  if (!wk) return;

  if (!wk.pausedAt) {
    wk.pausedAt = Date.now();
    restTimer.pause();
    showToast('⏸ Workout paused');
  } else {
    const deltaPaused = Math.max(0, Date.now() - wk.pausedAt);
    wk.accumulatedPausedMs = (wk.accumulatedPausedMs || 0) + deltaPaused;
    wk.pausedAt = null;
    restTimer.resume();
    showToast('▶ Workout resumed');
  }

  await persistActiveDraft();
  syncPauseUiState();
  renderMainTab();
}

function syncPauseUiState() {
  const wk = state.activeWorkout;
  const isPaused = Boolean(wk?.pausedAt);

  els.pauseWorkoutBtn?.classList.toggle('paused', isPaused);
  els.workoutLiveDot?.classList.toggle('paused', isPaused);
  els.miniBar?.classList.toggle('paused', isPaused);
  if (els.pauseIconLabel) {
    els.pauseIconLabel.textContent = isPaused ? '▶' : '⏸';
  }
  if (els.pausedBanner) {
    els.pausedBanner.classList.toggle('hidden', !isPaused);
  }
  updateClockLabels();
}

function updateClockLabels() {
  if (!state.activeWorkout) return;
  const elapsedSec = getActiveWorkoutElapsedSec(state.activeWorkout);
  const formatted = formatDurationClock(elapsedSec);
  const isPaused = Boolean(state.activeWorkout.pausedAt);
  els.workoutClock.textContent = isPaused ? `PAUSED · ${formatted}` : formatted;
  els.miniTimer.textContent = isPaused ? `PAUSED · ${formatted}` : formatted;
  els.miniName.textContent = state.activeWorkout.name || 'Active Workout';
}

function openCancelWorkoutModal() {
  const wk = state.activeWorkout;
  if (!wk) return;
  const completedCount = wk.blocks.reduce(
    (sum, b) => sum + b.sets.filter((s) => s.completed).length,
    0
  );

  openConfirmModal({
    title: 'Cancel Active Workout?',
    message: completedCount > 0
      ? `You have ${completedCount} checked-off set${completedCount > 1 ? 's' : ''} in "${wk.name}". Canceling discards this active session (your past workout history stays safe).`
      : `Discard "${wk.name}" and return to the dashboard?`,
    confirmLabel: '✕ Cancel Workout',
    keepLabel: 'Keep Lifting',
    onConfirm: async () => {
      restTimer.stop();
      if (workoutClockInterval) clearInterval(workoutClockInterval);
      state.activeWorkout = null;
      state.isWorkoutMinimized = false;
      await clearDraftWorkout();
      renderAll();
      showToast('Active workout canceled');
    }
  });
}

function buildSmartBlockForExercise(ex, itemSpec = null) {
  const prevSets = state.previousSetsCache[ex.id] || [];
  const targetSetCount = itemSpec?.targetSets || 3;
  const repRange = itemSpec?.repRange || ex.repRangeDefault || [8, 12];
  const restSeconds = itemSpec?.restSeconds || ex.restDefaultSec || 90;

  const prog = computeExerciseProgression({
    previousWorkingSets: prevSets,
    targetSetCount,
    repRange,
    equipment: ex.equipment,
    isAssisted: Boolean(ex.isAssisted),
    unit: state.settings.unit,
    gymProfile: state.gymProfile,
    mesocycle: state.settings.activeMesocycle
  });

  const sets = prog.recommendedSets.map((rec) => ({
    id: uid('set'),
    type: 'working',
    weightKg: rec.weightKg,
    reps: rec.reps,
    rir: null,
    completed: false,
    completedAt: null
  }));

  return {
    id: uid('blk'),
    exerciseId: ex.id,
    restSeconds,
    repRange,
    cue: itemSpec?.cue || ex.station || '',
    note: '',
    sets
  };
}

async function startNewWorkout(routineId = null) {
  if (state.activeWorkout) {
    const nextRt = routineId ? state.routines.find((r) => r.id === routineId) : null;
    openConfirmModal({
      title: 'Session Already Active',
      message: `You have "${state.activeWorkout.name}" in progress. Replace it with "${nextRt?.name || 'Quick Session'}"?`,
      confirmLabel: 'Replace Workout',
      keepLabel: 'Resume Current',
      onKeep: () => {
        state.isWorkoutMinimized = false;
        syncWorkoutSheetVisibility();
        renderActiveWorkoutBody();
      },
      onConfirm: async () => {
        state.activeWorkout = null;
        await clearDraftWorkout();
        await startNewWorkout(routineId);
      }
    });
    return;
  }

  // Strict Pillar 4 Isolation: pause off-floor breathwork when entering Active Workout
  if (state.breathState.isRunning) stopBreathProtocol(false);

  let name = 'Quick Session';
  const blocks = [];

  if (routineId) {
    const rt = state.routines.find((r) => r.id === routineId);
    if (rt) {
      name = rt.name;
      await warmPreviousSetsCache(rt.exercises.map((e) => e.exerciseId));
      for (const item of rt.exercises) {
        const ex = state.exercisesById[item.exerciseId];
        if (!ex) continue;
        blocks.push(buildSmartBlockForExercise(ex, item));
      }
    }
  }

  state.activeWorkout = {
    workoutId: uid('wk'),
    routineId,
    name,
    note: '',
    startedAt: Date.now(),
    pausedAt: null,
    accumulatedPausedMs: 0,
    mesocycleWeek: state.settings.activeMesocycle?.isDeload
      ? 'Deload'
      : (state.settings.activeMesocycle?.week || 1),
    blocks
  };
  state.isWorkoutMinimized = false;
  await saveDraftWorkout(state.activeWorkout);

  startWorkoutClockLoop();
  syncWorkoutSheetVisibility();
  syncPauseUiState();
  renderActiveWorkoutBody();
}

function startWorkoutClockLoop() {
  if (workoutClockInterval) clearInterval(workoutClockInterval);
  updateClockLabels();
  workoutClockInterval = setInterval(updateClockLabels, 1000);
}

function syncWorkoutSheetVisibility() {
  if (!state.activeWorkout) {
    els.workoutSheet.classList.add('hidden');
    els.miniBar.classList.add('hidden');
    return;
  }
  if (state.isWorkoutMinimized) {
    els.workoutSheet.classList.add('hidden');
    els.miniBar.classList.remove('hidden');
    els.miniName.textContent = state.activeWorkout.name || 'Active Workout';
  } else {
    els.workoutSheet.classList.remove('hidden');
    els.miniBar.classList.add('hidden');
  }
}

async function persistActiveDraft() {
  if (state.activeWorkout) {
    await saveDraftWorkout(state.activeWorkout);
  }
}

function formatSetBadgeLabel(set, workingIdx) {
  if (set.type === 'warmup') return { text: 'W', cls: 'type-warmup' };
  if (set.type === 'drop') return { text: 'D', cls: 'type-drop' };
  if (set.type === 'failure') return { text: 'F', cls: 'type-failure' };
  return { text: String(workingIdx), cls: '' };
}

function renderActiveWorkoutBody() {
  if (!state.activeWorkout) return;
  const wk = state.activeWorkout;
  const unit = state.settings.unit;

  els.workoutBody.innerHTML = `
    <div class="workout-title-row">
      <input
        id="wk-title-input"
        class="workout-title-input"
        type="text"
        value="${escapeHtml(wk.name)}"
        placeholder="Workout Name"
      />
      <input
        id="wk-note-input"
        class="workout-note-input"
        type="text"
        value="${escapeHtml(wk.note || '')}"
        placeholder="Session notes (sleep, energy, gym focus)..."
      />
    </div>

    ${
      wk.blocks.length === 0
        ? `<div class="routine-card" style="text-align:center;padding:24px 16px;margin-bottom:14px">
            <p style="margin:0 0 12px;color:var(--text-secondary)">Tap below to add your first exercise.</p>
          </div>`
        : wk.blocks.map((block, bIdx) => renderActiveBlockHtml(block, bIdx, unit)).join('')
    }

    <div class="workout-bottom-actions">
      <button id="wk-add-ex-btn" class="primary-cta" type="button">+ Add Exercise</button>
      <div style="display:flex;gap:8px">
        <button id="wk-pause-bottom-btn" class="secondary-cta" style="flex:1" type="button">
          ${wk.pausedAt ? '▶ Resume Workout' : '⏸ Pause Workout'}
        </button>
        <button id="wk-save-template-btn" class="secondary-cta" style="flex:1" type="button">
          Save as Split
        </button>
      </div>
      <button id="wk-discard-btn" class="cancel-workout-btn" type="button">✕ Cancel Workout</button>
    </div>
  `;

  bindActiveWorkoutEvents();
}

function renderActiveBlockHtml(block, bIdx, unit) {
  const ex = state.exercisesById[block.exerciseId] || {
    name: 'Unknown Exercise',
    equipment: 'barbell',
    primaryMuscles: []
  };
  const prevSets = state.previousSetsCache[block.exerciseId] || [];

  // Compute live Assisted Coach recommendation for this lift
  const workingCount = Math.max(1, block.sets.filter((s) => s.type !== 'warmup').length);
  const coach = computeExerciseProgression({
    previousWorkingSets: prevSets,
    targetSetCount: workingCount,
    repRange: block.repRange || ex.repRangeDefault || [8, 12],
    equipment: ex.equipment,
    isAssisted: Boolean(ex.isAssisted),
    unit,
    gymProfile: state.gymProfile,
    mesocycle: state.settings.activeMesocycle
  });

  let workingIndexCounter = 0;

  const rowsHtml = block.sets.map((set, sIdx) => {
    const isWarmup = set.type === 'warmup';
    if (!isWarmup) workingIndexCounter += 1;
    const badge = formatSetBadgeLabel(set, workingIndexCounter);

    const prevMatch = !isWarmup
      ? (prevSets[workingIndexCounter - 1] || prevSets[prevSets.length - 1] || null)
      : null;

    const rirSuffix = prevMatch && prevMatch.rir !== null && prevMatch.rir !== undefined
      ? ` @${prevMatch.rir}`
      : '';

    const prevText = isWarmup
      ? 'Warm-up'
      : prevMatch
        ? `${formatWeightValue(prevMatch.weightKg, unit)}×${prevMatch.reps}${rirSuffix}`
        : '— Baseline';

    const wDisplay = formatWeightValue(set.weightKg, unit);
    const rDisplay = set.reps ?? '';

    const hasRir = set.rir !== null && set.rir !== undefined;
    const rirLabel = isWarmup
      ? '—'
      : hasRir
        ? `@${set.rir === 4 ? '4+' : set.rir}`
        : 'RIR';
    const rirClass = hasRir ? (Number(set.rir) === 0 ? 'rir-zero' : 'has-rir') : '';

    return `
      <div class="set-row ${set.completed ? 'completed' : ''}" data-block="${bIdx}" data-set="${sIdx}">
        <button class="set-type-btn ${badge.cls}" data-action="cycle-type" type="button" title="Tap to cycle Normal / Warm-up / Drop / Failure">
          ${badge.text}
        </button>
        <button
          class="prev-set-btn"
          data-action="copy-prev"
          data-prev-kg="${prevMatch?.weightKg ?? ''}"
          data-prev-reps="${prevMatch?.reps ?? ''}"
          type="button"
          title="Tap to copy previous session numbers"
        >
          ${escapeHtml(prevText)}
        </button>
        <input
          class="set-input"
          data-field="weight"
          type="number"
          inputmode="decimal"
          step="any"
          placeholder="${prevMatch ? formatWeightValue(prevMatch.weightKg, unit) : '0'}"
          value="${escapeHtml(wDisplay)}"
          aria-label="Weight in ${unit}"
        />
        <input
          class="set-input"
          data-field="reps"
          type="number"
          inputmode="numeric"
          step="1"
          placeholder="${prevMatch ? prevMatch.reps : block.repRange?.[0] || '8'}"
          value="${escapeHtml(rDisplay)}"
          aria-label="Reps"
        />
        <button
          class="rir-pill-btn ${rirClass}"
          data-action="pick-rir"
          type="button"
          ${isWarmup ? 'disabled style="opacity:0.35"' : ''}
          title="Optional Reps in Reserve (0 = failure)"
        >
          ${rirLabel}
        </button>
        <button
          class="set-check-btn ${set.completed ? 'done' : ''}"
          data-action="toggle-complete"
          type="button"
          aria-label="Complete set"
        >
          ✓
        </button>
      </div>
    `;
  }).join('');

  return `
    <article class="active-ex-card" data-block-card="${bIdx}">
      <div class="active-ex-header">
        <div>
          <h3 class="active-ex-title" data-action="inspect-ex" data-ex-id="${ex.id}" style="cursor:pointer">
            ${escapeHtml(ex.name)} ↗
          </h3>
          <div class="active-ex-meta">
            ${escapeHtml(ex.primaryMuscles.join(', '))} · Target ${block.repRange?.[0] || 8}–${block.repRange?.[1] || 12} reps
          </div>
          ${block.cue ? `<span class="ex-cue-pill">${escapeHtml(block.cue)}</span>` : ''}
        </div>
      </div>

      <div class="coach-banner ${coach.badgeType}">
        <div>
          <span class="coach-banner-title">${escapeHtml(coach.headline)}</span>
          <span class="coach-banner-sub">${escapeHtml(coach.detail)}</span>
        </div>
        ${
          coach.mode !== 'baseline'
            ? `<button class="coach-apply-btn" data-action="apply-coach" data-block="${bIdx}" type="button">Apply</button>`
            : ''
        }
      </div>

      <div class="ex-tool-strip">
        <button class="tool-chip" data-action="rest-preset" data-block="${bIdx}" type="button">
          ⏱ ${formatDurationClock(block.restSeconds || 90)}
        </button>
        <button class="tool-chip" data-action="warmup-gen" data-block="${bIdx}" type="button">
          🔥 Warm-ups
        </button>
        ${
          ex.equipment === 'barbell'
            ? `<button class="tool-chip" data-action="plate-calc" data-block="${bIdx}" type="button">🏋️ Plates</button>`
            : ''
        }
        <button class="tool-chip danger" data-action="remove-block" data-block="${bIdx}" type="button">
          ✕ Remove
        </button>
      </div>

      <div class="sets-grid-head">
        <span>Set</span>
        <span>Prev</span>
        <span style="text-align:center">${ex.isAssisted ? `ASSIST` : unit.toUpperCase()}</span>
        <span style="text-align:center">Reps</span>
        <span style="text-align:center">RIR</span>
        <span style="text-align:center">✓</span>
      </div>

      <div class="sets-list">
        ${rowsHtml}
      </div>

      <div class="ex-card-footer">
        <button class="add-set-btn" data-action="add-set" data-block="${bIdx}" type="button">+ Add Set</button>
        ${
          block.sets.length > 1
            ? `<button class="remove-set-btn" data-action="pop-set" data-block="${bIdx}" type="button">- Set</button>`
            : ''
        }
      </div>
    </article>
  `;
}

function bindActiveWorkoutEvents() {
  const wk = state.activeWorkout;
  const unit = state.settings.unit;

  document.getElementById('wk-title-input')?.addEventListener('input', (e) => {
    wk.name = e.target.value;
    persistActiveDraft();
  });

  document.getElementById('wk-note-input')?.addEventListener('input', (e) => {
    wk.note = e.target.value;
    persistActiveDraft();
  });

  els.workoutBody.querySelectorAll('.set-input').forEach((inp) => {
    inp.addEventListener('focus', () => {
      setTimeout(() => inp.select(), 10);
    });

    inp.addEventListener('input', (e) => {
      const row = e.target.closest('.set-row');
      const bIdx = Number(row.dataset.block);
      const sIdx = Number(row.dataset.set);
      const set = wk.blocks[bIdx]?.sets[sIdx];
      if (!set) return;

      if (e.target.dataset.field === 'weight') {
        set.weightKg = parseInputToKg(e.target.value, unit);
      } else if (e.target.dataset.field === 'reps') {
        const val = e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value)));
        set.reps = Number.isFinite(val) ? val : null;
      }
      persistActiveDraft();
    });
  });

  els.workoutBody.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.action;

      if (action === 'inspect-ex') {
        openExerciseHistoryModal(btn.dataset.exId);
        return;
      }

      if (action === 'apply-coach') {
        const bIdx = Number(btn.dataset.block);
        const block = wk.blocks[bIdx];
        const ex = state.exercisesById[block.exerciseId];
        if (!block || !ex) return;
        const workingSets = block.sets.filter((s) => s.type !== 'warmup');
        const coach = computeExerciseProgression({
          previousWorkingSets: state.previousSetsCache[ex.id] || [],
          targetSetCount: Math.max(1, workingSets.length),
          repRange: block.repRange || ex.repRangeDefault || [8, 12],
          equipment: ex.equipment,
          isAssisted: Boolean(ex.isAssisted),
          unit,
          gymProfile: state.gymProfile,
          mesocycle: state.settings.activeMesocycle
        });
        let wCursor = 0;
        block.sets.forEach((s) => {
          if (s.type === 'warmup') return;
          const rec = coach.recommendedSets[wCursor] || coach.recommendedSets[coach.recommendedSets.length - 1];
          wCursor += 1;
          if (!s.completed && rec) {
            if (rec.weightKg !== null) s.weightKg = rec.weightKg;
            if (rec.reps !== null) s.reps = rec.reps;
          }
        });
        await persistActiveDraft();
        renderActiveWorkoutBody();
        showToast('⚡ Applied Smart Coach targets to uncompleted sets');
        return;
      }

      if (action === 'pick-rir') {
        const row = btn.closest('.set-row');
        openRirPickerModal(Number(row.dataset.block), Number(row.dataset.set));
        return;
      }

      if (action === 'cycle-type') {
        const row = btn.closest('.set-row');
        const set = wk.blocks[Number(row.dataset.block)]?.sets[Number(row.dataset.set)];
        if (!set) return;
        const order = ['working', 'warmup', 'drop', 'failure'];
        set.type = order[(order.indexOf(set.type) + 1) % order.length];
        if (set.type === 'failure') set.rir = 0;
        await persistActiveDraft();
        renderActiveWorkoutBody();
        return;
      }

      if (action === 'copy-prev') {
        const row = btn.closest('.set-row');
        const set = wk.blocks[Number(row.dataset.block)]?.sets[Number(row.dataset.set)];
        if (!set) return;
        if (btn.dataset.prevKg !== '') set.weightKg = Number(btn.dataset.prevKg);
        if (btn.dataset.prevReps !== '') set.reps = Number(btn.dataset.prevReps);
        await persistActiveDraft();
        renderActiveWorkoutBody();
        return;
      }

      if (action === 'toggle-complete') {
        const row = btn.closest('.set-row');
        await toggleSetCompletion(Number(row.dataset.block), Number(row.dataset.set));
        return;
      }

      if (action === 'add-set') {
        const bIdx = Number(btn.dataset.block);
        const block = wk.blocks[bIdx];
        const lastSet = block.sets[block.sets.length - 1];
        block.sets.push({
          id: uid('set'),
          type: 'working',
          weightKg: lastSet ? lastSet.weightKg : null,
          reps: lastSet ? lastSet.reps : null,
          rir: null,
          completed: false,
          completedAt: null
        });
        await persistActiveDraft();
        renderActiveWorkoutBody();
        return;
      }

      if (action === 'pop-set') {
        const bIdx = Number(btn.dataset.block);
        const block = wk.blocks[bIdx];
        if (block.sets.length > 1) {
          block.sets.pop();
          await persistActiveDraft();
          renderActiveWorkoutBody();
        }
        return;
      }

      if (action === 'remove-block') {
        const bIdx = Number(btn.dataset.block);
        wk.blocks.splice(bIdx, 1);
        await persistActiveDraft();
        renderActiveWorkoutBody();
        return;
      }

      if (action === 'rest-preset') {
        openRestDurationModal(Number(btn.dataset.block));
        return;
      }

      if (action === 'plate-calc') {
        const bIdx = Number(btn.dataset.block);
        const block = wk.blocks[bIdx];
        const candidateSet = block.sets.find((s) => !s.completed && s.weightKg) || block.sets.find((s) => s.weightKg);
        const target = candidateSet
          ? Number(formatWeightValue(candidateSet.weightKg, unit))
          : (unit === 'lb' ? 135 : 60);
        openPlateCalculatorModal(target);
        return;
      }

      if (action === 'warmup-gen') {
        openWarmupGeneratorModal(Number(btn.dataset.block));
      }
    });
  });

  document.getElementById('wk-add-ex-btn')?.addEventListener('click', () => openAddExerciseToWorkoutModal());
  document.getElementById('wk-pause-bottom-btn')?.addEventListener('click', async () => {
    await togglePauseActiveWorkout();
    renderActiveWorkoutBody();
  });

  document.getElementById('wk-save-template-btn')?.addEventListener('click', async () => {
    if (wk.blocks.length === 0) {
      showToast('Add at least 1 exercise first');
      return;
    }
    const newRt = {
      id: uid('rt'),
      name: wk.name || 'Custom Routine',
      tag: 'Custom',
      exercises: wk.blocks.map((b) => ({
        exerciseId: b.exerciseId,
        targetSets: Math.max(1, b.sets.filter((s) => s.type !== 'warmup').length),
        repRange: b.repRange || [8, 12],
        restSeconds: b.restSeconds || 90,
        cue: b.cue || ''
      }))
    };
    await putRecord('routines', newRt);
    await reloadCoreData();
    showToast(`Saved "${newRt.name}" to Templates!`);
  });

  document.getElementById('wk-discard-btn')?.addEventListener('click', () => openCancelWorkoutModal());
}

async function toggleSetCompletion(bIdx, sIdx) {
  const wk = state.activeWorkout;
  const block = wk?.blocks[bIdx];
  const set = block?.sets[sIdx];
  if (!set) return;

  if (!set.completed) {
    if ((set.weightKg === null || set.reps === null) && set.type !== 'warmup') {
      const prevSets = state.previousSetsCache[block.exerciseId] || [];
      const prev = prevSets[0];
      if (set.weightKg === null && prev?.weightKg != null) set.weightKg = prev.weightKg;
      if (set.reps === null && prev?.reps != null) set.reps = prev.reps;
    }

    if (set.reps === null || set.reps <= 0) {
      showToast('Enter reps before completing set');
      return;
    }
    if (set.weightKg === null) set.weightKg = 0;

    // Auto-resume workout if user checks off a set while paused!
    if (wk.pausedAt) {
      wk.accumulatedPausedMs = (wk.accumulatedPausedMs || 0) + Math.max(0, Date.now() - wk.pausedAt);
      wk.pausedAt = null;
      syncPauseUiState();
    }

    set.completed = true;
    set.completedAt = Date.now();

    const exObj = state.exercisesById[block.exerciseId];
    const isAssistedLift = Boolean(exObj?.isAssisted);
    if (set.type !== 'warmup' && (set.weightKg > 0 || isAssistedLift)) {
      const bests = await getExerciseHistoricalBests(block.exerciseId);
      const effLoadKg = isAssistedLift
        ? Math.max(5, (state.settings.bodyweightKg || 75) - (Number(set.weightKg) || 0))
        : set.weightKg;
      const e1rm = computeE1rmKg(effLoadKg, set.reps);
      if (bests.bestE1rmKg > 0 && e1rm > bests.bestE1rmKg + 0.05) {
        const exName = exObj?.name || 'Lift';
        showToast(`🏆 NEW e1RM PR on ${exName}!`, 'pr');
      } else if (isAssistedLift && bests.minAssistWeightKg !== null && set.weightKg < bests.minAssistWeightKg - 0.05) {
        showToast(`🏆 LESS ASSISTANCE PR on ${exObj?.name || 'Lift'}!`, 'pr');
      } else if (!isAssistedLift && bests.bestWeightKg > 0 && set.weightKg > bests.bestWeightKg + 0.05) {
        showToast(`🏆 NEW WEIGHT PR on ${exObj?.name || 'Lift'}!`, 'pr');
      }
    }

    if (state.settings.autoStartRestTimer) {
      const sec = set.type === 'warmup' ? Math.min(60, block.restSeconds || 60) : (block.restSeconds || 90);
      restTimer.start(sec, state.settings.soundEnabled);
    }
  } else {
    set.completed = false;
    set.completedAt = null;
  }

  await persistActiveDraft();
  renderActiveWorkoutBody();
}

async function handleFinishWorkout() {
  const wk = state.activeWorkout;
  if (!wk) return;

  const completedPairs = [];
  for (const block of wk.blocks) {
    for (const s of block.sets) {
      if (s.completed && s.reps > 0) {
        completedPairs.push({ block, set: s });
      }
    }
  }

  if (completedPairs.length === 0) {
    showToast('Complete at least 1 set (tap ✓) before finishing');
    return;
  }

  const finishedAt = Date.now();
  const durationSec = Math.max(1, getActiveWorkoutElapsedSec(wk));

  const bestsByEx = {};
  for (const { block } of completedPairs) {
    if (!bestsByEx[block.exerciseId]) {
      bestsByEx[block.exerciseId] = await getExerciseHistoricalBests(block.exerciseId);
    }
  }

  const setRecords = [];
  const prsHit = [];
  let totalVolumeKg = 0;
  let workingSetCount = 0;

  completedPairs.forEach(({ block, set }, idx) => {
    const isWorking = set.type !== 'warmup';
    const exObj = state.exercisesById[block.exerciseId];
    const isAssistedLift = Boolean(exObj?.isAssisted);
    const wKg = Number(set.weightKg) || 0;
    const effLoadKg = isAssistedLift
      ? Math.max(5, (state.settings.bodyweightKg || 75) - wKg)
      : wKg;
    const reps = Number(set.reps) || 0;
    const e1rmKg = isWorking ? computeE1rmKg(effLoadKg, reps) : 0;

    if (isWorking) {
      workingSetCount += 1;
      totalVolumeKg += effLoadKg * reps;
    }

    let isPR = false;
    const hist = bestsByEx[block.exerciseId];
    if (isWorking && (wKg > 0 || isAssistedLift) && hist) {
      if (e1rmKg > hist.bestE1rmKg + 0.05) {
        isPR = true;
        const hadPriorHistory = hist.bestE1rmKg > 0;
        hist.bestE1rmKg = e1rmKg;
        if (hadPriorHistory) {
          prsHit.push({
            exerciseId: block.exerciseId,
            exerciseName: exObj?.name || 'Lift',
            type: 'e1RM PR',
            weightKg: wKg,
            reps,
            e1rmKg
          });
        }
      } else if (isAssistedLift && hist.minAssistWeightKg !== null && wKg < hist.minAssistWeightKg - 0.05) {
        isPR = true;
        hist.minAssistWeightKg = wKg;
        prsHit.push({
          exerciseId: block.exerciseId,
          exerciseName: exObj?.name || 'Lift',
          type: 'Less Assist PR',
          weightKg: wKg,
          reps,
          e1rmKg
        });
      } else if (!isAssistedLift && wKg > hist.bestWeightKg + 0.05) {
        isPR = true;
        const hadPriorHistory = hist.bestWeightKg > 0;
        hist.bestWeightKg = wKg;
        if (hadPriorHistory) {
          prsHit.push({
            exerciseId: block.exerciseId,
            exerciseName: exObj?.name || 'Lift',
            type: 'Weight PR',
            weightKg: wKg,
            reps,
            e1rmKg
          });
        }
      }
    }

    setRecords.push({
      id: set.id || uid('set'),
      workoutId: wk.workoutId,
      exerciseId: block.exerciseId,
      order: idx,
      type: set.type,
      weightKg: wKg,
      reps,
      rir: set.rir,
      e1rmKg,
      isPR,
      completedAt: set.completedAt || finishedAt
    });
  });

  const workoutRecord = {
    id: wk.workoutId,
    routineId: wk.routineId,
    gymProfileId: state.gymProfile?.id || 'gym_commercial',
    mesocycleWeek: wk.mesocycleWeek || 1,
    name: (wk.name || 'Workout').trim(),
    note: (wk.note || '').trim(),
    startedAt: wk.startedAt,
    finishedAt,
    durationSec,
    workingSetCount,
    totalVolumeKg,
    prsHit
  };

  restTimer.stop();
  if (workoutClockInterval) clearInterval(workoutClockInterval);
  const prevRankProfile = getCurrentRankProfile();
  state.activeWorkout = null;
  state.previousSetsCache = {};

  await saveFinishedWorkout(workoutRecord, setRecords);
  await reloadCoreData();
  const nextRankProfile = getCurrentRankProfile();
  const rankUps = diffRankUps(prevRankProfile, nextRankProfile);
  const xpGained = Math.max(25, nextRankProfile.totalXp - prevRankProfile.totalXp);

  renderAll();
  openPostWorkoutHypeModal(workoutRecord, { rankUps, xpGained, nextRankProfile });
}

/* =========================================================
   MODALS & UTILITY DRAWERS
   ========================================================= */
function openModal(innerHtml) {
  els.modalSheet.innerHTML = innerHtml;
  els.modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  els.modalBackdrop.classList.add('hidden');
  els.modalSheet.innerHTML = '';
}

function openConfirmModal({ title, message, confirmLabel = 'Confirm', keepLabel = 'Back', onConfirm, onKeep }) {
  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">${escapeHtml(title)}</h3>
    </div>
    <p style="margin:0 0 18px;font-size:13.5px;color:var(--text-secondary);line-height:1.5">
      ${escapeHtml(message)}
    </p>
    <div style="display:flex;gap:10px">
      <button id="confirm-keep-btn" class="secondary-cta" style="flex:1" type="button">${escapeHtml(keepLabel)}</button>
      <button id="confirm-danger-btn" class="cancel-workout-btn" style="flex:1" type="button">${escapeHtml(confirmLabel)}</button>
    </div>
  `);

  document.getElementById('confirm-keep-btn')?.addEventListener('click', () => {
    closeModal();
    onKeep?.();
  });
  document.getElementById('confirm-danger-btn')?.addEventListener('click', async () => {
    closeModal();
    await onConfirm?.();
  });
}

/* Optional RIR Picker Modal (Module 2) */
function openRirPickerModal(bIdx, sIdx) {
  const set = state.activeWorkout?.blocks[bIdx]?.sets[sIdx];
  if (!set) return;

  const options = [
    { val: 0, label: '0 RIR · True Limit / Failure', sub: 'Could not complete 1 more rep with clean form' },
    { val: 1, label: '1 RIR · Target Growth Zone', sub: '1 clean rep left in the tank (5-Day Split target)' },
    { val: 2, label: '2 RIR · Solid Control', sub: '2 clean reps left in reserve' },
    { val: 3, label: '3 RIR · Smooth / Deload Effort', sub: '3 reps in reserve, crisp bar speed' },
    { val: 4, label: '4+ RIR · Submaximal / Easy', sub: '4 or more reps left — plenty of headroom' }
  ];

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">Log RIR (Reps in Reserve)</h3>
      <button class="ghost-btn" id="close-modal-btn" type="button">Close</button>
    </div>
    <div class="card-list" style="margin-bottom:12px">
      ${options.map((opt) => `
        <button
          class="exercise-list-item"
          data-set-rir="${opt.val}"
          type="button"
          style="text-align:left;${set.rir === opt.val ? 'border-color:var(--accent-cyan);background:var(--accent-cyan-dim)' : ''}"
        >
          <strong style="display:block;font-size:14px">${opt.label}</strong>
          <span style="font-size:11.5px;color:var(--text-secondary)">${opt.sub}</span>
        </button>
      `).join('')}
    </div>
    <button id="clear-rir-btn" class="secondary-cta" style="width:100%" type="button">Clear RIR (Leave Blank)</button>
  `);

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  els.modalSheet.querySelectorAll('[data-set-rir]').forEach((b) => {
    b.addEventListener('click', async () => {
      set.rir = Number(b.dataset.setRir);
      await persistActiveDraft();
      closeModal();
      renderActiveWorkoutBody();
    });
  });
  document.getElementById('clear-rir-btn')?.addEventListener('click', async () => {
    set.rir = null;
    await persistActiveDraft();
    closeModal();
    renderActiveWorkoutBody();
  });
}

/* Custom Gym & Equipment Profile Manager Modal (Module 2) */
function openGymProfilesModal() {
  const unit = state.settings.unit;
  const activeId = state.gymProfile?.id;

  const renderManager = () => {
    const g = state.gymProfile;
    const platePool = unit === 'lb' ? [55, 45, 35, 25, 10, 5, 2.5, 1.25] : [25, 20, 15, 10, 5, 2.5, 1.25, 0.5];
    const currentPlates = unit === 'lb' ? (g.platesLb || []) : (g.platesKg || []);
    const barVal = unit === 'lb' ? (g.barWeightLb ?? 45) : (g.barWeightKg ?? 20);
    const dbStep = unit === 'lb' ? (g.dumbbellStepLb ?? 5) : (g.dumbbellStepKg ?? 2);
    const cableStep = unit === 'lb' ? (g.cableStepLb ?? 5) : (g.cableStepKg ?? 2.5);

    openModal(`
      <div class="modal-header">
        <h3 class="modal-title">🏋️ Gym &amp; Equipment Profiles</h3>
        <button class="ghost-btn" id="close-modal-btn" type="button">Done</button>
      </div>

      <div style="font-size:11.5px;color:var(--text-secondary);margin-bottom:8px;font-weight:700">
        ACTIVE GYM PROFILE
      </div>
      <div class="filter-pills" style="margin-bottom:14px">
        ${state.gymProfiles.map((p) => `
          <button class="filter-pill ${p.id === state.gymProfile.id ? 'active' : ''}" data-switch-gym="${p.id}" type="button">
            ${escapeHtml(p.name)}
          </button>
        `).join('')}
        <button class="filter-pill" id="add-new-gym-btn" type="button">+ New Gym</button>
      </div>

      <div class="routine-card" style="margin-bottom:12px">
        <label style="font-size:11.5px;color:var(--text-secondary);font-weight:700">Profile Name</label>
        <input id="gym-name-inp" class="text-field" style="margin-top:4px" type="text" value="${escapeHtml(g.name)}" />

        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px">
          <div>
            <label style="font-size:11px;color:var(--text-secondary)">Bar (${unit})</label>
            <input id="gym-bar-inp" class="text-field" style="margin:4px 0 0" type="number" step="any" value="${barVal}" />
          </div>
          <div>
            <label style="font-size:11px;color:var(--text-secondary)">DB Step (${unit})</label>
            <input id="gym-db-inp" class="text-field" style="margin:4px 0 0" type="number" step="any" value="${dbStep}" />
          </div>
          <div>
            <label style="font-size:11px;color:var(--text-secondary)">Cable Step (${unit})</label>
            <input id="gym-cable-inp" class="text-field" style="margin:4px 0 0" type="number" step="any" value="${cableStep}" />
          </div>
        </div>

        <label style="font-size:11.5px;color:var(--text-secondary);font-weight:700;display:block;margin-bottom:6px">
          Available Barbell Plates (${unit.toUpperCase()}) — Tap to Toggle
        </label>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${platePool.map((p) => {
            const on = currentPlates.includes(p);
            return `
              <button
                class="filter-pill ${on ? 'active' : ''}"
                data-toggle-plate="${p}"
                type="button"
              >
                ${p} ${unit}
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <button id="save-gym-profile-btn" class="primary-cta" type="button">Save Equipment Settings</button>
    `);

    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);

    els.modalSheet.querySelectorAll('[data-switch-gym]').forEach((b) => {
      b.addEventListener('click', async () => {
        await updateSettings({ activeGymProfileId: b.dataset.switchGym });
        await reloadCoreData();
        renderAll();
        renderManager();
        showToast(`Switched to ${state.gymProfile.name}`);
      });
    });

    document.getElementById('add-new-gym-btn')?.addEventListener('click', async () => {
      const newGym = {
        ...state.gymProfile,
        id: uid('gym'),
        name: `Custom Gym ${state.gymProfiles.length + 1}`
      };
      await putRecord('gymProfiles', newGym);
      await updateSettings({ activeGymProfileId: newGym.id });
      await reloadCoreData();
      renderAll();
      renderManager();
    });

    els.modalSheet.querySelectorAll('[data-toggle-plate]').forEach((b) => {
      b.addEventListener('click', () => {
        const val = Number(b.dataset.togglePlate);
        const key = unit === 'lb' ? 'platesLb' : 'platesKg';
        const arr = new Set(state.gymProfile[key] || []);
        if (arr.has(val) && arr.size > 1) arr.delete(val);
        else arr.add(val);
        state.gymProfile[key] = Array.from(arr).sort((a, z) => z - a);
        renderManager();
      });
    });

    document.getElementById('save-gym-profile-btn')?.addEventListener('click', async () => {
      const gName = document.getElementById('gym-name-inp').value.trim() || 'My Gym';
      const bWeight = Math.max(0, Number(document.getElementById('gym-bar-inp').value) || 20);
      const dStep = Math.max(0.5, Number(document.getElementById('gym-db-inp').value) || 2);
      const cStep = Math.max(0.5, Number(document.getElementById('gym-cable-inp').value) || 2.5);

      const updated = { ...state.gymProfile, name: gName };
      if (unit === 'lb') {
        updated.barWeightLb = bWeight;
        updated.dumbbellStepLb = dStep;
        updated.cableStepLb = cStep;
      } else {
        updated.barWeightKg = bWeight;
        updated.dumbbellStepKg = dStep;
        updated.cableStepKg = cStep;
      }

      await putRecord('gymProfiles', updated);
      await reloadCoreData();
      closeModal();
      renderAll();
      showToast(`Saved "${updated.name}" profile`);
    });
  };

  renderManager();
}

/* Barbell Visual Plate Calculator */
function openPlateCalculatorModal(initialWeight) {
  const unit = state.settings.unit;
  const renderCalc = (targetVal) => {
    const res = calculatePlateLoadout(targetVal, unit, state.gymProfile);
    const platesHtml = res.perSide.length === 0
      ? `<span style="font-size:12px;color:var(--text-muted);padding:0 10px">Empty Bar Only</span>`
      : res.perSide.map((p) => `
          <div class="plate-disc" style="background:${p.color};height:${p.heightPx}px" title="${p.weight} ${unit}">
            ${p.weight}
          </div>
        `).join('');

    const perSideCounts = {};
    res.perSide.forEach((p) => { perSideCounts[p.weight] = (perSideCounts[p.weight] || 0) + 1; });
    const summaryBadges = Object.entries(perSideCounts)
      .map(([w, c]) => `<span class="tag-badge" style="font-size:12px">${c} × ${w} ${unit}</span>`)
      .join(' ');

    openModal(`
      <div class="modal-header">
        <h3 class="modal-title">🏋️ Barbell Plate Loader</h3>
        <button class="ghost-btn" id="close-modal-btn" type="button">Done</button>
      </div>
      <label style="font-size:12px;color:var(--text-secondary);font-weight:700">
        ${escapeHtml(state.gymProfile?.name || 'Gym')} · Target (${unit.toUpperCase()}) · Bar = ${res.barWeight} ${unit}
      </label>
      <div style="display:flex;gap:8px;margin-top:6px">
        <button class="secondary-cta" id="plate-step-down" type="button">-${unit === 'lb' ? 5 : 2.5}</button>
        <input id="plate-target-input" class="search-input" style="margin:0;text-align:center;font-weight:900;font-size:18px" type="number" inputmode="decimal" step="any" value="${targetVal}" />
        <button class="secondary-cta" id="plate-step-up" type="button">+${unit === 'lb' ? 5 : 2.5}</button>
      </div>

      <div class="barbell-stage">
        <div class="bar-shaft"></div>
        <div class="bar-collar"></div>
        <div class="plates-stack">${platesHtml}</div>
        <div class="bar-sleeve-tip"></div>
      </div>

      <div style="margin-bottom:10px">
        <div style="font-size:12px;color:var(--text-secondary);margin-bottom:6px">
          Load <strong>PER SIDE</strong>:
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px">
          ${summaryBadges || '<span style="color:var(--text-muted);font-size:13px">No plates needed</span>'}
        </div>
      </div>
      ${
        res.remainderTotal > 0
          ? `<div style="font-size:12px;color:var(--accent-amber);margin-top:8px">
              Closest loadable weight: <strong>${res.achievedWeight} ${unit}</strong> (${res.remainderTotal} ${unit} short with active gym plates).
            </div>`
          : ''
      }
    `);

    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
    const step = unit === 'lb' ? 5 : 2.5;
    document.getElementById('plate-step-down')?.addEventListener('click', () => {
      renderCalc(Math.max(res.barWeight, Number(targetVal) - step));
    });
    document.getElementById('plate-step-up')?.addEventListener('click', () => {
      renderCalc(Number(targetVal) + step);
    });
    const inp = document.getElementById('plate-target-input');
    inp?.addEventListener('change', (e) => renderCalc(Number(e.target.value) || res.barWeight));
  };

  renderCalc(initialWeight);
}

/* Smart Warm-up Ramp Generator */
function openWarmupGeneratorModal(bIdx) {
  const wk = state.activeWorkout;
  const block = wk?.blocks[bIdx];
  if (!block) return;
  const ex = state.exercisesById[block.exerciseId];
  const unit = state.settings.unit;

  const workingSet = block.sets.find((s) => s.type !== 'warmup' && s.weightKg);
  const defaultWork = workingSet
    ? Number(formatWeightValue(workingSet.weightKg, unit))
    : (unit === 'lb' ? 135 : 60);

  const renderWarmup = (workWeight) => {
    const ramp = generateWarmupRamp(workWeight, unit, ex?.equipment || 'barbell', state.gymProfile);

    openModal(`
      <div class="modal-header">
        <h3 class="modal-title">🔥 Warm-up Ramp · ${escapeHtml(ex?.name || '')}</h3>
        <button class="ghost-btn" id="close-modal-btn" type="button">Cancel</button>
      </div>
      <label style="font-size:12px;color:var(--text-secondary);font-weight:700">
        First Working Set Target (${unit.toUpperCase()})
      </label>
      <input id="warmup-work-input" class="search-input" style="margin-top:6px;font-weight:800;font-size:16px" type="number" inputmode="decimal" step="any" value="${workWeight}" />

      <div class="card-list" style="margin:10px 0 16px">
        ${ramp.map((r, i) => `
          <div class="routine-card" style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center">
            <div>
              <span class="tag-badge amber" style="margin-right:6px">W${i + 1}</span>
              <strong>${r.weight} ${unit} × ${r.reps}</strong>
            </div>
            <span style="font-size:12px;color:var(--text-secondary)">${r.label}</span>
          </div>
        `).join('')}
      </div>

      <button id="insert-warmups-btn" class="primary-cta" type="button">
        Insert ${ramp.length} Warm-up Sets Above Working Sets
      </button>
    `);

    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
    document.getElementById('warmup-work-input')?.addEventListener('change', (e) => {
      renderWarmup(Number(e.target.value) || defaultWork);
    });
    document.getElementById('insert-warmups-btn')?.addEventListener('click', async () => {
      const nonWarmups = block.sets.filter((s) => s.type !== 'warmup' || s.completed);
      const warmupObjs = ramp.map((r) => ({
        id: uid('set'),
        type: 'warmup',
        weightKg: parseInputToKg(r.weight, unit),
        reps: r.reps,
        rir: null,
        completed: false,
        completedAt: null
      }));
      block.sets = [...warmupObjs, ...nonWarmups];
      await persistActiveDraft();
      closeModal();
      renderActiveWorkoutBody();
      showToast(`Inserted ${ramp.length} warm-up sets`);
    });
  };

  renderWarmup(defaultWork);
}

/* Rest Duration Picker */
function openRestDurationModal(bIdx) {
  const block = state.activeWorkout?.blocks[bIdx];
  if (!block) return;
  const presets = [45, 60, 75, 90, 120, 150, 180, 240];

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">⏱ Auto-Rest Duration</h3>
      <button class="ghost-btn" id="close-modal-btn" type="button">Close</button>
    </div>
    <p style="margin:0 0 12px;font-size:13px;color:var(--text-secondary)">
      Starts automatically when you check off a set on this exercise.
    </p>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:12px">
      ${presets.map((sec) => `
        <button
          class="secondary-cta"
          data-pick-rest="${sec}"
          style="${block.restSeconds === sec ? 'border-color:var(--accent-cyan);color:var(--accent-cyan)' : ''}"
          type="button"
        >
          ${formatDurationClock(sec)}
        </button>
      `).join('')}
    </div>
    <button id="start-rest-now-btn" class="primary-cta" type="button">Start ${formatDurationClock(block.restSeconds || 90)} Timer Now</button>
  `);

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  els.modalSheet.querySelectorAll('[data-pick-rest]').forEach((b) => {
    b.addEventListener('click', async () => {
      block.restSeconds = Number(b.dataset.pickRest);
      await persistActiveDraft();
      closeModal();
      renderActiveWorkoutBody();
    });
  });
  document.getElementById('start-rest-now-btn')?.addEventListener('click', () => {
    restTimer.start(block.restSeconds || 90, state.settings.soundEnabled);
    closeModal();
  });
}

/* Add Exercise to Active Workout */
function openAddExerciseToWorkoutModal() {
  const renderPicker = (query = '') => {
    const q = query.trim().toLowerCase();
    const list = state.exercises.filter((ex) =>
      !q || ex.name.toLowerCase().includes(q) || ex.category.toLowerCase().includes(q)
    );

    openModal(`
      <div class="modal-header">
        <h3 class="modal-title">Add Exercise</h3>
        <button class="ghost-btn" id="close-modal-btn" type="button">Cancel</button>
      </div>
      <input id="picker-search" class="search-input" type="search" placeholder="Search lifts..." value="${escapeHtml(query)}" />
      <div class="card-list" style="max-height:55dvh;overflow-y:auto">
        ${list.map((ex) => `
          <button class="exercise-list-item" data-choose-ex="${ex.id}" type="button" style="text-align:left">
            <div class="routine-top">
              <strong style="font-size:14.5px">${escapeHtml(ex.name)}</strong>
              <span class="tag-badge">${escapeHtml(ex.equipment)}</span>
            </div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:3px">
              ${escapeHtml(ex.primaryMuscles.join(', '))} ${ex.station ? `· ${escapeHtml(ex.station)}` : ''}
            </div>
          </button>
        `).join('')}
      </div>
    `);

    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
    const inp = document.getElementById('picker-search');
    inp?.addEventListener('input', (e) => {
      const val = e.target.value;
      const pos = e.target.selectionStart;
      renderPicker(val);
      const next = document.getElementById('picker-search');
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });

    els.modalSheet.querySelectorAll('[data-choose-ex]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ex = state.exercisesById[btn.dataset.chooseEx];
        if (!ex || !state.activeWorkout) return;
        await warmPreviousSetsCache([ex.id]);
        state.activeWorkout.blocks.push(buildSmartBlockForExercise(ex, null));
        await persistActiveDraft();
        closeModal();
        renderActiveWorkoutBody();
      });
    });
  };

  renderPicker('');
}

/* Exercise History & PR Sheet */
async function openExerciseHistoryModal(exerciseId) {
  const ex = state.exercisesById[exerciseId];
  if (!ex) return;
  const unit = state.settings.unit;
  const sets = await getSetsByExercise(exerciseId);
  const bests = await getExerciseHistoricalBests(exerciseId);

  const byWorkout = new Map();
  for (const s of sets) {
    if (!byWorkout.has(s.workoutId)) byWorkout.set(s.workoutId, []);
    byWorkout.get(s.workoutId).push(s);
  }
  const workoutEntries = Array.from(byWorkout.entries()).reverse().slice(0, 12);
  const modalSeries = buildExerciseTrendSeries({
    exercise: ex,
    sets,
    workoutsById: state.workoutsById,
    bodyweightKg: state.settings.bodyweightKg || 75
  });

  openModal(`
    <div class="modal-header">
      <div>
        <h3 class="modal-title">${escapeHtml(ex.name)}</h3>
        <span style="font-size:12px;color:var(--text-secondary)">${escapeHtml(ex.primaryMuscles.join(', '))} · ${escapeHtml(ex.equipment)}</span>
      </div>
      <button class="ghost-btn" id="close-modal-btn" type="button">Close</button>
    </div>

    <div class="stat-strip">
      <div class="stat-tile">
        <span class="stat-val" style="color:var(--accent-amber)">
          ${bests.bestWeightKg > 0 ? `${formatWeightValue(bests.bestWeightKg, unit)} ${unit}` : '—'}
        </span>
        <span class="stat-lbl">${ex.isAssisted ? 'Last Assist' : 'Best Load'}</span>
      </div>
      <div class="stat-tile">
        <span class="stat-val" style="color:var(--accent-cyan)">
          ${modalSeries.length > 0 ? `${formatWeightValue(modalSeries[modalSeries.length - 1].e1rmKg, unit)} ${unit}` : '—'}
        </span>
        <span class="stat-lbl">Latest Est. 1RM</span>
      </div>
      <div class="stat-tile">
        <span class="stat-val">${workoutEntries.length}</span>
        <span class="stat-lbl">Sessions</span>
      </div>
    </div>

    ${
      modalSeries.length > 0
        ? `<div style="margin-bottom:14px">${renderTrendChartHtml({ series: modalSeries, metric: 'e1rm', unit, isAssisted: Boolean(ex.isAssisted) })}</div>`
        : ''
    }

    <h4 class="section-title" style="margin-bottom:8px">Recent Session Logs</h4>
    ${
      workoutEntries.length === 0
        ? `<p style="color:var(--text-secondary);font-size:13px">No completed sets logged yet for this exercise.</p>`
        : `<div class="card-list">
            ${workoutEntries.map(([wkId, wkSets]) => {
              const wkMeta = state.workouts.find((w) => w.id === wkId);
              return `
                <div class="routine-card" style="padding:11px 12px">
                  <div style="font-size:12px;color:var(--text-secondary);margin-bottom:6px">
                    <strong>${formatDateFriendly(wkMeta?.finishedAt || wkSets[0]?.completedAt)}</strong> · ${escapeHtml(wkMeta?.name || 'Session')}
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px">
                    ${wkSets.map((s) => `
                      <span class="tag-badge ${s.isPR ? 'amber' : ''}">
                        ${s.type === 'warmup' ? 'W: ' : ''}${formatWeightValue(s.weightKg, unit)} ${unit} × ${s.reps}${s.rir !== null && s.rir !== undefined ? ` @${s.rir}` : ''} ${s.isPR ? '🏆' : ''}
                      </span>
                    `).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>`
    }
  `);

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
}

/* Create Custom Exercise Modal */
function openCreateExerciseModal() {
  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">+ New Custom Exercise</h3>
      <button class="ghost-btn" id="close-modal-btn" type="button">Cancel</button>
    </div>
    <input id="custom-ex-name" class="text-field" type="text" placeholder="Exercise name (e.g., Pendlay Row)" />
    <select id="custom-ex-cat" class="select-field">
      <option value="Chest">Chest</option>
      <option value="Back">Back</option>
      <option value="Legs">Legs</option>
      <option value="Shoulders">Shoulders</option>
      <option value="Arms">Arms</option>
      <option value="Core">Core</option>
    </select>
    <select id="custom-ex-equip" class="select-field">
      <option value="barbell">Barbell</option>
      <option value="dumbbell">Dumbbell</option>
      <option value="cable">Cable</option>
      <option value="machine">Machine</option>
      <option value="bodyweight">Bodyweight</option>
    </select>
    <button id="save-custom-ex-btn" class="primary-cta" type="button">Save Exercise</button>
  `);

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('save-custom-ex-btn')?.addEventListener('click', async () => {
    const name = document.getElementById('custom-ex-name').value.trim();
    if (!name) {
      showToast('Enter an exercise name');
      return;
    }
    const category = document.getElementById('custom-ex-cat').value;
    const equipment = document.getElementById('custom-ex-equip').value;
    const muscleMap = {
      Chest: ['Chest'],
      Back: ['Upper Back', 'Lats'],
      Legs: ['Quads', 'Glutes'],
      Shoulders: ['Side Delts', 'Front Delts'],
      Arms: ['Biceps', 'Triceps'],
      Core: ['Abs']
    };

    const newEx = {
      id: uid('ex'),
      name,
      category,
      equipment,
      primaryMuscles: muscleMap[category] || [category],
      secondaryMuscles: [],
      repRangeDefault: [8, 12],
      restDefaultSec: equipment === 'barbell' ? 150 : 90,
      rankCurveId: null
    };
    await putRecord('exercises', newEx);
    await reloadCoreData();
    closeModal();
    renderMainTab();
    showToast(`Added "${name}" to Arsenal`);
  });
}

/* Create New Routine Template Modal */
function openNewRoutineModal() {
  const selectedIds = [];

  const renderBuilder = () => {
    openModal(`
      <div class="modal-header">
        <h3 class="modal-title">+ Create Split Routine</h3>
        <button class="ghost-btn" id="close-modal-btn" type="button">Cancel</button>
      </div>
      <input id="rt-name-input" class="text-field" type="text" placeholder="Routine Name (e.g., Arms &amp; Delts Bonus)" />
      <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px">
        Tap exercises to include (${selectedIds.length} selected):
      </div>
      <div class="card-list" style="max-height:44dvh;overflow-y:auto;margin-bottom:12px">
        ${state.exercises.map((ex) => {
          const picked = selectedIds.includes(ex.id);
          return `
            <button
              class="exercise-list-item"
              data-toggle-rt-ex="${ex.id}"
              type="button"
              style="text-align:left;${picked ? 'border-color:var(--accent-cyan);background:var(--accent-cyan-dim)' : ''}"
            >
              <strong>${picked ? '✓ ' : ''}${escapeHtml(ex.name)}</strong>
              <span style="float:right;font-size:11px;color:var(--text-secondary)">${escapeHtml(ex.category)}</span>
            </button>
          `;
        }).join('')}
      </div>
      <button id="save-rt-btn" class="primary-cta" type="button">Save Routine Template</button>
    `);

    document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
    els.modalSheet.querySelectorAll('[data-toggle-rt-ex]').forEach((b) => {
      b.addEventListener('click', () => {
        const nameDraft = document.getElementById('rt-name-input')?.value || '';
        const id = b.dataset.toggleRtEx;
        const idx = selectedIds.indexOf(id);
        if (idx >= 0) selectedIds.splice(idx, 1);
        else selectedIds.push(id);
        renderBuilder();
        const inp = document.getElementById('rt-name-input');
        if (inp) inp.value = nameDraft;
      });
    });

    document.getElementById('save-rt-btn')?.addEventListener('click', async () => {
      const name = document.getElementById('rt-name-input')?.value.trim();
      if (!name || selectedIds.length === 0) {
        showToast('Enter a name and select at least 1 exercise');
        return;
      }
      const rt = {
        id: uid('rt'),
        name,
        tag: 'Custom Split',
        exercises: selectedIds.map((id) => {
          const ex = state.exercisesById[id];
          return {
            exerciseId: id,
            targetSets: 3,
            repRange: ex?.repRangeDefault || [8, 12],
            restSeconds: ex?.restDefaultSec || 90,
            cue: ex?.station || ''
          };
        })
      };
      await putRecord('routines', rt);
      await reloadCoreData();
      closeModal();
      renderTrainView();
      showToast(`Created "${name}"!`);
    });
  };

  renderBuilder();
}

/* Completed Workout Detail Modal */
async function openWorkoutDetailModal(workoutId) {
  const wk = state.workouts.find((w) => w.id === workoutId);
  if (!wk) return;
  const sets = await getSetsByWorkout(workoutId);
  const unit = state.settings.unit;

  const grouped = new Map();
  for (const s of sets) {
    if (!grouped.has(s.exerciseId)) grouped.set(s.exerciseId, []);
    grouped.get(s.exerciseId).push(s);
  }

  openModal(`
    <div class="modal-header">
      <div>
        <h3 class="modal-title">${escapeHtml(wk.name)}</h3>
        <span style="font-size:12px;color:var(--text-secondary)">
          ${formatDateFriendly(wk.finishedAt)} · ⏱ ${formatDurationClock(wk.durationSec)}
          ${wk.mesocycleWeek ? ` · Week ${wk.mesocycleWeek}` : ''}
        </span>
      </div>
      <button class="ghost-btn" id="close-modal-btn" type="button">Close</button>
    </div>
    ${wk.note ? `<p style="font-size:13px;color:var(--text-secondary);margin-top:0">"${escapeHtml(wk.note)}"</p>` : ''}

    <div class="card-list" style="margin-bottom:14px">
      ${Array.from(grouped.entries()).map(([exId, exSets]) => {
        const ex = state.exercisesById[exId];
        return `
          <div class="routine-card" style="padding:11px 12px">
            <strong style="display:block;margin-bottom:6px;color:var(--accent-cyan)">${escapeHtml(ex?.name || 'Exercise')}</strong>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              ${exSets.map((s) => `
                <span class="tag-badge ${s.isPR ? 'amber' : ''}">
                  ${s.type === 'warmup' ? 'W: ' : ''}${formatWeightValue(s.weightKg, unit)} ${unit} × ${s.reps}${s.rir !== null && s.rir !== undefined ? ` @${s.rir}` : ''} ${s.isPR ? '🏆' : ''}
                </span>
              `).join('')}
            </div>
          </div>
        `;
      }).join('')}
    </div>

    <div style="display:flex;gap:8px">
      <button id="delete-wk-btn" class="cancel-workout-btn" style="flex:1" type="button">Delete Log</button>
    </div>
  `);

  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('delete-wk-btn')?.addEventListener('click', () => {
    openConfirmModal({
      title: 'Delete Logged Workout?',
      message: `Permanently delete "${wk.name}" from your workout history?`,
      confirmLabel: 'Delete Log',
      onConfirm: async () => {
        await deleteWorkoutCascade(workoutId);
        await reloadCoreData();
        renderMainTab();
        showToast('Workout log deleted');
      }
    });
  });
}

/* 7C High-Energy Post-Workout Summary Modal ("Hype Peak") */
function openPostWorkoutHypeModal(wk, rpgRewards = {}) {
  const unit = state.settings.unit;
  const prs = wk.prsHit || [];
  const rankUps = rpgRewards.rankUps || [];
  const xpGained = rpgRewards.xpGained || 0;
  const nextProf = rpgRewards.nextRankProfile;

  openModal(`
    <div class="hype-banner">
      <span class="hero-kicker">⚡ SESSION COMPLETE · +${xpGained} XP</span>
      <h2 style="margin:10px 0 4px;font-size:24px;font-weight:900">${escapeHtml(wk.name)}</h2>
      <p style="margin:0;color:var(--text-secondary);font-size:13px">
        ${nextProf ? `LVL ${nextProf.level} · Overall ${nextProf.overallLabel} (${nextProf.strengthScore} SP)` : 'Logged offline · Next session targets updated!'}
      </p>
    </div>

    <div class="stat-strip">
      <div class="stat-tile">
        <span class="stat-val">${formatDurationClock(wk.durationSec)}</span>
        <span class="stat-lbl">Active Time</span>
      </div>
      <div class="stat-tile">
        <span class="stat-val">${wk.workingSetCount}</span>
        <span class="stat-lbl">Working Sets</span>
      </div>
      <div class="stat-tile">
        <span class="stat-val">${formatWeightValue(wk.totalVolumeKg, unit)}</span>
        <span class="stat-lbl">Total ${unit.toUpperCase()}</span>
      </div>
    </div>

    ${
      rankUps.length > 0
        ? `<h4 class="section-title" style="color:#C084FC">🔥 Lift Rank Promotions (${rankUps.length})</h4>
           <div class="pr-pill-list">
             ${rankUps.map((ru) => `
               <div class="rankup-callout">
                 ${renderTierEmblemSvg(ru.tier, ru.toLabel.split(' ')[1] || '', 44)}
                 <div style="flex:1">
                   <strong style="display:block;font-size:14px">${escapeHtml(ru.exerciseName)}</strong>
                   <span style="font-size:12px;color:${ru.tier.color};font-weight:800">
                     ${escapeHtml(ru.fromLabel)} → ${escapeHtml(ru.toLabel)}
                   </span>
                 </div>
                 <span class="tag-badge">${formatWeightValue(ru.bestE1rmKg, unit)} ${unit}</span>
               </div>
             `).join('')}
           </div>`
        : ''
    }

    ${
      prs.length > 0
        ? `<h4 class="section-title">🏆 Personal Records Broken (${prs.length})</h4>
           <div class="pr-pill-list">
             ${prs.map((p) => `
               <div class="pr-callout">
                 <div>
                   <strong style="display:block;font-size:14px">${escapeHtml(p.exerciseName)}</strong>
                   <span style="font-size:12px;color:#FFE082">${p.type} · ${formatWeightValue(p.weightKg, unit)} ${unit} × ${p.reps}</span>
                 </div>
                 <span class="tag-badge amber">e1RM ${formatWeightValue(p.e1rmKg, unit)} ${unit}</span>
               </div>
             `).join('')}
           </div>`
        : ''
    }

    <button id="hype-done-btn" class="primary-cta" type="button" style="margin-top:8px">
      Lock It In ⚡
    </button>
  `);

  document.getElementById('hype-done-btn')?.addEventListener('click', closeModal);
}

boot();
