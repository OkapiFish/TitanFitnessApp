import { formatDateFriendly } from '../utils/calculators.js';

/**
 * Breathing protocol presets for pre-session focus & post-workout parasympathetic recovery.
 */
export const BREATH_PROTOCOLS = [
  {
    id: 'box_4444',
    name: 'Box Breathing (4-4-4-4)',
    subtitle: 'Pre-lift & study mental lock-in',
    totalSec: 128, // 8 cycles x 16s
    phases: [
      { label: 'INHALE', seconds: 4, scale: 1.08, color: '#00F0FF' },
      { label: 'HOLD FULL', seconds: 4, scale: 1.08, color: '#A855F7' },
      { label: 'EXHALE', seconds: 4, scale: 0.62, color: '#00E676' },
      { label: 'HOLD EMPTY', seconds: 4, scale: 0.62, color: '#64748B' }
    ]
  },
  {
    id: 'downreg_478',
    name: 'Recovery Downshift (4-7-8)',
    subtitle: 'Post-workout CNS calm & sleep prep',
    totalSec: 114, // 6 cycles x 19s
    phases: [
      { label: 'INHALE NOSE', seconds: 4, scale: 1.08, color: '#00F0FF' },
      { label: 'DEEP HOLD', seconds: 7, scale: 1.08, color: '#A855F7' },
      { label: 'SLOW EXHALE', seconds: 8, scale: 0.62, color: '#00E676' }
    ]
  },
  {
    id: 'coherence_55',
    name: 'HRV Coherence (5-5)',
    subtitle: 'Steady autonomic balance between blocks',
    totalSec: 120, // 12 cycles x 10s
    phases: [
      { label: 'SMOOTH INHALE', seconds: 5, scale: 1.08, color: '#00F0FF' },
      { label: 'SMOOTH EXHALE', seconds: 5, scale: 0.62, color: '#00E676' }
    ]
  }
];

/**
 * Evolving Discipline Identity Themes (DAWG-inspired solo progression).
 */
export const DISCIPLINE_TIERS = [
  { minDays: 0, title: 'Initiate', subtitle: 'Laying the daily bricks', color: '#94A3B8', emblem: '🧱' },
  { minDays: 3, title: 'Locked In', subtitle: '3+ consecutive 80%+ days', color: '#00F0FF', emblem: '⚡' },
  { minDays: 7, title: 'Iron Mind', subtitle: '1 full week of non-negotiables', color: '#00E676', emblem: '🛡️' },
  { minDays: 14, title: 'Relentless', subtitle: '2+ weeks unbroken standard', color: '#FFB300', emblem: '🔥' },
  { minDays: 30, title: 'Sovereign', subtitle: '30+ days of elite self-command', color: '#C084FC', emblem: '👑' }
];

export function getTodayDateKey(nowMs = Date.now()) {
  return formatDateFriendly(nowMs);
}

export function createEmptyDayLog(dateKey) {
  return {
    id: dateKey, // 'YYYY-MM-DD'
    completedHabitIds: [],
    focusMinutes: 0,
    breathSessions: 0
  };
}

/**
 * Computes today's completion ring %, 7-day history strip, lifetime focus/breath stats,
 * and evolving Discipline Streak (days meeting >= 80% of active habits, or >= 1 when 1 habit).
 */
export function computeDisciplineSnapshot({
  habits = [],
  habitLogs = [],
  nowMs = Date.now()
}) {
  const activeHabits = habits
    .filter((h) => !h.archived)
    .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));

  const logsByDate = Object.fromEntries(habitLogs.map((l) => [l.id, l]));
  const todayKey = getTodayDateKey(nowMs);
  const todayLog = logsByDate[todayKey] || createEmptyDayLog(todayKey);

  const habitCount = activeHabits.length;
  const completedSet = new Set(todayLog.completedHabitIds || []);
  const doneToday = activeHabits.filter((h) => completedSet.has(h.id)).length;
  const pctToday = habitCount > 0 ? Math.round((doneToday / habitCount) * 100) : 0;

  const isDayQualified = (dateKey) => {
    if (habitCount === 0) return false;
    const log = logsByDate[dateKey];
    if (!log) return false;
    const set = new Set(log.completedHabitIds || []);
    const cnt = activeHabits.filter((h) => set.has(h.id)).length;
    return cnt / habitCount >= 0.8 - 1e-6;
  };

  // Count consecutive qualified days (including today if already >=80%, plus contiguous days ending yesterday!)
  const ONE_DAY_MS = 24 * 3600 * 1000;
  const todayNoon = new Date(nowMs);
  todayNoon.setHours(12, 0, 0, 0);

  let streakDays = 0;
  if (isDayQualified(todayKey)) {
    streakDays += 1;
  }

  for (let d = 1; d <= 365; d++) {
    const prevKey = formatDateFriendly(todayNoon.getTime() - d * ONE_DAY_MS);
    if (isDayQualified(prevKey)) {
      streakDays += 1;
    } else {
      break;
    }
  }

  // Determine Evolving Discipline Tier
  let tier = DISCIPLINE_TIERS[0];
  for (const t of DISCIPLINE_TIERS) {
    if (streakDays >= t.minDays) tier = t;
  }
  const nextTier = DISCIPLINE_TIERS.find((t) => t.minDays > streakDays) || null;

  // Last 7 calendar days strip (oldest -> today)
  const last7Days = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(todayNoon.getTime() - i * ONE_DAY_MS);
    const key = formatDateFriendly(dt.getTime());
    const log = logsByDate[key];
    const set = new Set(log?.completedHabitIds || []);
    const cnt = habitCount > 0 ? activeHabits.filter((h) => set.has(h.id)).length : 0;
    const pct = habitCount > 0 ? Math.round((cnt / habitCount) * 100) : 0;
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    last7Days.push({
      dateKey: key,
      dayShort: i === 0 ? 'Today' : dayNames[dt.getDay()],
      done: cnt,
      total: habitCount,
      pct,
      qualified: pct >= 80,
      focusMinutes: log?.focusMinutes || 0
    });
  }

  const lifetimeFocusMin = habitLogs.reduce((sum, l) => sum + (Number(l.focusMinutes) || 0), 0);
  const lifetimeBreathCount = habitLogs.reduce((sum, l) => sum + (Number(l.breathSessions) || 0), 0);

  // Bonus XP earned from off-floor discipline
  const disciplineBonusXp =
    habitLogs.reduce((sum, l) => sum + (l.completedHabitIds?.length || 0) * 10, 0) +
    Math.floor(lifetimeFocusMin / 25) * 25 +
    lifetimeBreathCount * 20;

  return {
    todayKey,
    activeHabits,
    todayLog,
    doneToday,
    habitCount,
    pctToday,
    streakDays,
    tier,
    nextTier,
    last7Days,
    lifetimeFocusMin,
    lifetimeBreathCount,
    disciplineBonusXp
  };
}
