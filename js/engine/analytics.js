import { computeE1rmKg } from '../utils/calculators.js';

export const ALL_MUSCLE_GROUPS = [
  'Chest',
  'Lats',
  'Upper Back',
  'Front Delts',
  'Side Delts',
  'Rear Delts',
  'Biceps',
  'Triceps',
  'Forearms',
  'Abs',
  'Quads',
  'Hamstrings',
  'Glutes',
  'Calves',
  'Lower Back'
];

/**
 * Classifies weekly fractional set volume against evidence-based hypertrophy landmarks.
 */
export function classifyMuscleVolume(sets) {
  const v = Number(sets) || 0;
  if (v <= 0) {
    return { zone: 'none', label: 'Untrained', color: '#1A2234', glow: 'none', textColor: '#64748B' };
  }
  if (v < 6) {
    return { zone: 'low', label: 'Maintenance (1–5.5)', color: '#2563EB', glow: 'rgba(37,99,235,0.35)', textColor: '#60A5FA' };
  }
  if (v < 10) {
    return { zone: 'productive', label: 'Productive (6–9.5)', color: '#00C8FF', glow: 'rgba(0,240,255,0.4)', textColor: '#00F0FF' };
  }
  if (v <= 18) {
    return { zone: 'optimal', label: 'Optimal Growth (10–18)', color: '#00E676', glow: 'rgba(0,230,118,0.45)', textColor: '#00E676' };
  }
  return { zone: 'high', label: 'High Volume (18.5+)', color: '#FFB300', glow: 'rgba(255,179,0,0.45)', textColor: '#FFB300' };
}

/**
 * Returns Monday 00:00:00 local timestamp for any date/timestamp.
 */
export function getMondayStartMs(ts = Date.now()) {
  const d = new Date(ts);
  const day = d.getDay(); // 0 Sun .. 6 Sat
  const diff = (day === 0 ? -6 : 1) - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function formatWeekKey(mondayMs) {
  const d = new Date(mondayMs);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Computes fractional weekly muscle volume (+1.0 primary, +0.5 secondary)
 * from either completed set records OR routine templates ("blueprint" mode).
 */
export function computeMuscleVolumeMap({
  mode = 'this_week', // 'this_week' | 'last_7d' | 'blueprint'
  allSets = [],
  workouts = [],
  routines = [],
  exercisesById = {},
  nowMs = Date.now()
}) {
  const totals = {};
  const contributors = {};
  for (const m of ALL_MUSCLE_GROUPS) {
    totals[m] = 0;
    contributors[m] = {};
  }

  const addContribution = (ex, setCount) => {
    if (!ex || setCount <= 0) return;
    for (const pm of ex.primaryMuscles || []) {
      if (totals[pm] === undefined) { totals[pm] = 0; contributors[pm] = {}; }
      totals[pm] += setCount * 1.0;
      contributors[pm][ex.name] = (contributors[pm][ex.name] || 0) + setCount * 1.0;
    }
    for (const sm of ex.secondaryMuscles || []) {
      if (totals[sm] === undefined) { totals[sm] = 0; contributors[sm] = {}; }
      totals[sm] += setCount * 0.5;
      contributors[sm][ex.name] = (contributors[sm][ex.name] || 0) + setCount * 0.5;
    }
  };

  if (mode === 'blueprint') {
    // Sum targetSets across the 5-Day Split routines (or all saved routines if custom)
    const splitRoutines = routines.filter((r) => r.dayOfWeek !== undefined);
    const sourceRoutines = splitRoutines.length > 0 ? splitRoutines : routines;
    for (const rt of sourceRoutines) {
      for (const item of rt.exercises || []) {
        const ex = exercisesById[item.exerciseId];
        addContribution(ex, Number(item.targetSets) || 3);
      }
    }
  } else {
    const cutoffMs = mode === 'last_7d'
      ? nowMs - 7 * 24 * 3600 * 1000
      : getMondayStartMs(nowMs);

    const validWorkoutIds = new Set(
      workouts.filter((w) => (w.finishedAt || 0) >= cutoffMs).map((w) => w.id)
    );

    for (const s of allSets) {
      if (s.type === 'warmup') continue;
      const ts = s.completedAt || 0;
      if (!validWorkoutIds.has(s.workoutId) && ts < cutoffMs) continue;
      const ex = exercisesById[s.exerciseId];
      addContribution(ex, 1);
    }
  }

  return { totals, contributors };
}

/**
 * Rest-Day-Aware Weekly Streak Calculator.
 * Never punishes planned rest days (like Wed & Sun on the 5-Day Split).
 */
export function computeRestAwareStreak({
  workouts = [],
  weeklyGoal = 5,
  shieldedWeeks = [],
  nowMs = Date.now()
}) {
  const goal = Math.max(1, Number(weeklyGoal) || 5);
  const shieldSet = new Set(shieldedWeeks || []);
  const currentMondayMs = getMondayStartMs(nowMs);
  const currentWeekKey = formatWeekKey(currentMondayMs);

  // Bucket workout counts by Monday week key
  const countsByWeek = {};
  for (const w of workouts) {
    if (!w.finishedAt) continue;
    const wkKey = formatWeekKey(getMondayStartMs(w.finishedAt));
    countsByWeek[wkKey] = (countsByWeek[wkKey] || 0) + 1;
  }

  const thisWeekCount = countsByWeek[currentWeekKey] || 0;
  const isCurrentShielded = shieldSet.has(currentWeekKey);

  // Days remaining in current Mon..Sun week (inclusive of today!)
  const nowDay = new Date(nowMs).getDay(); // 0 Sun .. 6 Sat
  const dayOrdinalMon1ToSun7 = nowDay === 0 ? 7 : nowDay;
  const daysRemainingInWeek = 8 - dayOrdinalMon1ToSun7; // Mon=7 .. Sun=1
  const workoutsNeeded = Math.max(0, goal - thisWeekCount);

  // Count consecutive completed/shielded prior weeks going backward from last week
  const ONE_WEEK_MS = 7 * 24 * 3600 * 1000;
  let streakWeeks = 0;

  if (thisWeekCount >= goal || isCurrentShielded) {
    streakWeeks += 1;
  }

  let cursorMs = currentMondayMs - ONE_WEEK_MS;
  // Walk back up to 260 weeks (5 years)
  for (let i = 0; i < 260; i++) {
    const key = formatWeekKey(cursorMs);
    const cnt = countsByWeek[key] || 0;
    if (cnt >= goal || shieldSet.has(key)) {
      streakWeeks += 1;
      cursorMs -= ONE_WEEK_MS;
    } else {
      break;
    }
  }

  let statusCode = 'on_track';
  let statusHeadline = '🛡️ Rest-Day Protected · On Track';
  let statusDetail = `${thisWeekCount}/${goal} done · ${daysRemainingInWeek} day${daysRemainingInWeek > 1 ? 's' : ''} left this week.`;

  if (isCurrentShielded) {
    statusCode = 'shielded';
    statusHeadline = '🧬 Recovery Shield Active';
    statusDetail = `Streak protected for week of ${currentWeekKey} (exam, travel, or deload recovery).`;
  } else if (thisWeekCount >= goal) {
    statusCode = 'complete';
    statusHeadline = '🔥 Weekly Target Crushed!';
    statusDetail = `Hit ${thisWeekCount}/${goal} sessions this week. Enjoy full recovery!`;
  } else if (workoutsNeeded > daysRemainingInWeek) {
    statusCode = 'behind';
    statusHeadline = '⚠️ Behind Weekly Target';
    statusDetail = `${thisWeekCount}/${goal} logged with ${daysRemainingInWeek} day${daysRemainingInWeek > 1 ? 's' : ''} left. Activate a Recovery Shield if needed.`;
  } else if (workoutsNeeded === daysRemainingInWeek) {
    statusCode = 'lift_today';
    statusHeadline = '⚡ Train Today to Hold Pace';
    statusDetail = `${workoutsNeeded} session${workoutsNeeded > 1 ? 's' : ''} needed across ${daysRemainingInWeek} remaining day${daysRemainingInWeek > 1 ? 's' : ''}.`;
  }

  // Last 6 weeks mini adherence history (oldest -> newest)
  const recentWeeks = [];
  for (let i = 5; i >= 0; i--) {
    const mMs = currentMondayMs - i * ONE_WEEK_MS;
    const k = formatWeekKey(mMs);
    const c = countsByWeek[k] || 0;
    const sh = shieldSet.has(k);
    recentWeeks.push({
      weekKey: k,
      shortLabel: k.slice(5), // MM-DD
      count: c,
      goal,
      shielded: sh,
      met: c >= goal || sh,
      isCurrent: i === 0
    });
  }

  return {
    streakWeeks,
    currentWeekKey,
    thisWeekCount,
    goal,
    isCurrentShielded,
    statusCode,
    statusHeadline,
    statusDetail,
    recentWeeks
  };
}

/**
 * Builds chronological session trend points for a given exercise (e1RM, top weight, session volume).
 * Assisted exercises convert counterweight into Effective Load Lifted (bodyweight - assist)
 * so progress trends UPWARD as assistance decreases!
 */
export function buildExerciseTrendSeries({
  exercise,
  sets = [],
  workoutsById = {},
  bodyweightKg = 75
}) {
  if (!exercise) return [];
  const working = sets.filter((s) => s.type !== 'warmup' && s.reps > 0);
  if (working.length === 0) return [];

  const byWorkout = new Map();
  for (const s of working) {
    if (!byWorkout.has(s.workoutId)) byWorkout.set(s.workoutId, []);
    byWorkout.get(s.workoutId).push(s);
  }

  const series = [];
  for (const [wkId, wkSets] of byWorkout.entries()) {
    const wk = workoutsById[wkId];
    const ts = wk?.finishedAt || wkSets[0]?.completedAt || 0;

    let bestE1rmKg = 0;
    let bestLoadKg = 0;
    let rawTopDisplayKg = 0;
    let bestSetReps = 0;
    let sessionVolKg = 0;
    let hitPR = false;

    for (const s of wkSets) {
      const rawKg = Number(s.weightKg) || 0;
      const effectiveKg = exercise.isAssisted
        ? Math.max(5, (Number(bodyweightKg) || 75) - rawKg)
        : rawKg;

      const e1rm = computeE1rmKg(effectiveKg, s.reps);
      sessionVolKg += effectiveKg * s.reps;
      if (s.isPR) hitPR = true;

      if (e1rm >= bestE1rmKg) {
        bestE1rmKg = e1rm;
        bestLoadKg = effectiveKg;
        rawTopDisplayKg = rawKg;
        bestSetReps = s.reps;
      }
    }

    series.push({
      workoutId: wkId,
      timestamp: ts,
      e1rmKg: bestE1rmKg,
      topLoadKg: bestLoadKg,
      rawWeightKg: rawTopDisplayKg,
      bestSetReps,
      volumeKg: sessionVolKg,
      isAssisted: Boolean(exercise.isAssisted),
      isPR: hitPR
    });
  }

  return series.sort((a, b) => a.timestamp - b.timestamp);
}
