import { computeE1rmKg } from '../utils/calculators.js';
import { computeMuscleVolumeMap, getMondayStartMs } from './analytics.js';

/**
 * 7 Competitive Tiers (each with III -> II -> I or I -> II -> III sub-divisions;
 * we use I -> II -> III ascending like Liftoff/Valorant where III is on the cusp of the next tier!).
 */
export const TIER_DEFS = [
  {
    id: 'unranked',
    name: 'Unranked',
    color: '#64748B',
    bgGlow: 'rgba(100, 116, 139, 0.16)',
    border: '#334155',
    accentSecondary: '#475569'
  },
  {
    id: 'bronze',
    name: 'Bronze',
    color: '#E08E45',
    bgGlow: 'rgba(224, 142, 69, 0.20)',
    border: 'rgba(224, 142, 69, 0.55)',
    accentSecondary: '#9A521C'
  },
  {
    id: 'silver',
    name: 'Silver',
    color: '#E2E8F0',
    bgGlow: 'rgba(226, 232, 240, 0.20)',
    border: 'rgba(226, 232, 240, 0.55)',
    accentSecondary: '#94A3B8'
  },
  {
    id: 'gold',
    name: 'Gold',
    color: '#FFB300',
    bgGlow: 'rgba(255, 179, 0, 0.24)',
    border: 'rgba(255, 179, 0, 0.65)',
    accentSecondary: '#F59E0B'
  },
  {
    id: 'platinum',
    name: 'Platinum',
    color: '#00F0FF',
    bgGlow: 'rgba(0, 240, 255, 0.24)',
    border: 'rgba(0, 240, 255, 0.65)',
    accentSecondary: '#06B6D4'
  },
  {
    id: 'diamond',
    name: 'Diamond',
    color: '#60A5FA',
    bgGlow: 'rgba(96, 165, 250, 0.26)',
    border: 'rgba(129, 140, 248, 0.72)',
    accentSecondary: '#818CF8'
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    color: '#C084FC',
    bgGlow: 'rgba(192, 132, 252, 0.28)',
    border: 'rgba(168, 85, 247, 0.75)',
    accentSecondary: '#9333EA'
  },
  {
    id: 'titan',
    name: 'Titan',
    color: '#FF3B5C',
    bgGlow: 'rgba(255, 59, 92, 0.30)',
    border: 'rgba(255, 179, 0, 0.85)',
    accentSecondary: '#FFB300'
  }
];

/**
 * Relative Strength Ratio thresholds (Strict e1RM / Bodyweight) for the 7 ranked tiers:
 * [Bronze I, Silver I, Gold I, Platinum I, Diamond I, Obsidian I, Titan]
 * calibrated across the 12 signature lifts of the 5-Day Strength & Growth Split.
 */
export const BENCHMARK_LIFTS = [
  {
    exerciseId: 'ex_bb_bench',
    pillar: 'Push',
    shortTitle: 'Bench Press',
    ratios: [0.50, 0.75, 1.00, 1.25, 1.50, 1.75, 2.00]
  },
  {
    exerciseId: 'ex_inc_bb_press',
    pillar: 'Push',
    shortTitle: 'Incline Barbell',
    ratios: [0.42, 0.62, 0.82, 1.05, 1.25, 1.45, 1.65]
  },
  {
    exerciseId: 'ex_cg_bb_bench',
    pillar: 'Push',
    shortTitle: 'Close-Grip Bench',
    ratios: [0.45, 0.68, 0.90, 1.12, 1.35, 1.55, 1.75]
  },
  {
    exerciseId: 'ex_lean_dips',
    pillar: 'Push',
    shortTitle: 'Lean-Forward Dips',
    ratios: [0.68, 0.90, 1.12, 1.32, 1.52, 1.72, 1.95]
  },
  {
    exerciseId: 'ex_bb_ohp',
    pillar: 'Shoulders',
    shortTitle: 'Overhead Press',
    ratios: [0.32, 0.48, 0.65, 0.80, 0.95, 1.10, 1.25]
  },
  {
    exerciseId: 'ex_pullup',
    pillar: 'Pull',
    shortTitle: 'Pull-Ups',
    ratios: [0.65, 0.85, 1.05, 1.25, 1.45, 1.65, 1.85]
  },
  {
    exerciseId: 'ex_chinup',
    pillar: 'Pull',
    shortTitle: 'Chin-Ups',
    ratios: [0.65, 0.85, 1.05, 1.25, 1.45, 1.65, 1.85]
  },
  {
    exerciseId: 'ex_bb_row',
    pillar: 'Pull',
    shortTitle: 'Barbell Row',
    ratios: [0.45, 0.68, 0.90, 1.12, 1.35, 1.55, 1.75]
  },
  {
    exerciseId: 'ex_bb_squat',
    pillar: 'Legs',
    shortTitle: 'Back Squat',
    ratios: [0.65, 0.95, 1.25, 1.60, 1.95, 2.25, 2.60]
  },
  {
    exerciseId: 'ex_bb_rdl',
    pillar: 'Hinge',
    shortTitle: 'Romanian Deadlift',
    ratios: [0.65, 0.95, 1.25, 1.55, 1.85, 2.15, 2.45]
  },
  {
    exerciseId: 'ex_leg_press',
    pillar: 'Legs',
    shortTitle: 'Heavy Leg Press',
    ratios: [1.20, 1.80, 2.40, 3.00, 3.60, 4.20, 4.80]
  },
  {
    exerciseId: 'ex_bb_curl',
    pillar: 'Arms',
    shortTitle: 'Barbell Curl',
    ratios: [0.22, 0.32, 0.44, 0.55, 0.66, 0.78, 0.90]
  }
];

const ROMAN = ['I', 'II', 'III'];

/**
 * Evaluates a single lift's exact Tier, Sub-division (I, II, III), progress %,
 * and exact e1RM required for the next sub-division!
 *
 * rankIndex scale:
 *   0 = Unranked
 *   1..3 = Bronze I, II, III
 *   4..6 = Silver I, II, III
 *   7..9 = Gold I, II, III
 *   10..12 = Platinum I, II, III
 *   13..15 = Diamond I, II, III
 *   16..18 = Obsidian I, II, III
 *   19 = Titan
 */
export function evaluateLiftRank({ bestE1rmKg = 0, bodyweightKg = 75, ratios }) {
  const bw = Math.max(35, Number(bodyweightKg) || 75);
  const e1rm = Number(bestE1rmKg) || 0;

  if (e1rm <= 0 || !ratios || ratios.length < 7) {
    const firstTargetKg = bw * (ratios?.[0] || 0.5);
    return {
      rankIndex: 0,
      tier: TIER_DEFS[0],
      division: '',
      fullLabel: 'Unranked',
      ratio: 0,
      bestE1rmKg: 0,
      progressPct: 0,
      nextLabel: 'Bronze I',
      nextTargetE1rmKg: firstTargetKg,
      pointsScore: 0
    };
  }

  const ratio = e1rm / bw;

  // Below Bronze I threshold -> Bronze I progress starter if logged > 0!
  if (ratio < ratios[0]) {
    const pct = Math.max(8, Math.min(99, Math.round((ratio / ratios[0]) * 100)));
    return {
      rankIndex: 1,
      tier: TIER_DEFS[1],
      division: 'I',
      fullLabel: 'Bronze I',
      ratio,
      bestE1rmKg: e1rm,
      progressPct: pct,
      nextLabel: 'Bronze II',
      nextTargetE1rmKg: bw * (ratios[0] + (ratios[1] - ratios[0]) / 3),
      pointsScore: Math.round((ratio / ratios[0]) * 100)
    };
  }

  // Titan achieved!
  if (ratio >= ratios[6]) {
    return {
      rankIndex: 19,
      tier: TIER_DEFS[7],
      division: 'MAX',
      fullLabel: 'TITAN',
      ratio,
      bestE1rmKg: e1rm,
      progressPct: 100,
      nextLabel: 'Apex Rank',
      nextTargetE1rmKg: e1rm,
      pointsScore: 1000 + Math.round((ratio - ratios[6]) * 250)
    };
  }

  // Find which tier band [tIdx .. tIdx+1) we sit inside (tIdx in 0..5 -> Bronze..Obsidian)
  let tIdx = 0;
  for (let i = 0; i < 6; i++) {
    if (ratio >= ratios[i] && ratio < ratios[i + 1]) {
      tIdx = i;
      break;
    }
  }

  const bandStart = ratios[tIdx];
  const bandEnd = ratios[tIdx + 1];
  const bandSpan = bandEnd - bandStart;
  const subStep = bandSpan / 3;

  const posInBand = ratio - bandStart;
  const subIdx = Math.min(2, Math.floor((posInBand + 1e-9) / subStep)); // 0, 1, 2 -> I, II, III
  const subStart = bandStart + subIdx * subStep;
  const subEnd = bandStart + (subIdx + 1) * subStep;
  const progressPct = Math.max(2, Math.min(99, Math.round(((ratio - subStart) / subStep) * 100)));

  const tierObj = TIER_DEFS[tIdx + 1]; // 1=Bronze .. 6=Obsidian
  const rankIndex = tIdx * 3 + subIdx + 1; // 1..18

  // Next rank label
  let nextLabel = '';
  if (subIdx < 2) {
    nextLabel = `${tierObj.name} ${ROMAN[subIdx + 1]}`;
  } else if (tIdx + 1 === 6) {
    nextLabel = 'TITAN';
  } else {
    nextLabel = `${TIER_DEFS[tIdx + 2].name} I`;
  }

  const pointsScore = Math.round(((rankIndex - 1 + progressPct / 100) / 18) * 1000);

  return {
    rankIndex,
    tier: tierObj,
    division: ROMAN[subIdx],
    fullLabel: `${tierObj.name} ${ROMAN[subIdx]}`,
    ratio,
    bestE1rmKg: e1rm,
    progressPct,
    nextLabel,
    nextTargetE1rmKg: bw * subEnd,
    pointsScore
  };
}

/**
 * Computes Weekly Solo Quests tailored to the 5-Day Strength & Growth Split.
 */
export function computeWeeklyQuests({
  workouts = [],
  allSets = [],
  routines = [],
  exercisesById = {},
  weeklyGoal = 5,
  nowMs = Date.now()
}) {
  const mondayMs = getMondayStartMs(nowMs);
  const weekWorkouts = workouts.filter((w) => (w.finishedAt || 0) >= mondayMs);
  const weekWkIds = new Set(weekWorkouts.map((w) => w.id));
  const weekWorkingSets = allSets.filter(
    (s) => s.type !== 'warmup' && (weekWkIds.has(s.workoutId) || (s.completedAt || 0) >= mondayMs)
  );

  const { totals } = computeMuscleVolumeMap({
    mode: 'this_week',
    allSets,
    workouts,
    routines,
    exercisesById,
    nowMs
  });

  // Quest 1: 5-Day Split Commander
  const q1Cur = weekWorkouts.length;
  const q1Max = Math.max(1, Number(weeklyGoal) || 5);

  // Quest 2: Chest & Lats Optimal Growth (12+ sets each -> combined progress out of 24 capped per side at 12)
  const chestDone = Math.min(12, totals['Chest'] || 0);
  const latsDone = Math.min(12, totals['Lats'] || 0);
  const q2Cur = Number((chestDone + latsDone).toFixed(1));
  const q2Max = 24;

  // Quest 3: 3D Delts & Arms Priority (Side+Rear Delts >= 10 AND Biceps+Triceps+Forearms >= 14)
  const deltsLatRear = Math.min(10, (totals['Side Delts'] || 0) + (totals['Rear Delts'] || 0));
  const armsTotal = Math.min(14, (totals['Biceps'] || 0) + (totals['Triceps'] || 0) + (totals['Forearms'] || 0));
  const q3Cur = Number((deltsLatRear + armsTotal).toFixed(1));
  const q3Max = 24;

  // Quest 4: Full Core Fortress (Abs, Obliques, Serratus >= 9 sets)
  const q4Cur = Number(Math.min(9, totals['Abs'] || 0).toFixed(1));
  const q4Max = 9;

  // Quest 5: Controlled Intensity (Log 0–2 RIR on >= 10 working sets this week)
  const rirSetsCount = weekWorkingSets.filter(
    (s) => s.rir !== null && s.rir !== undefined && Number(s.rir) <= 2
  ).length;
  const q5Cur = Math.min(10, rirSetsCount);
  const q5Max = 10;

  return [
    {
      id: 'q_split_commander',
      title: 'Split Commander',
      desc: `Complete ${q1Max} training sessions this week`,
      current: Math.min(q1Max, q1Cur),
      target: q1Max,
      xp: 250,
      completed: q1Cur >= q1Max
    },
    {
      id: 'q_torso_titans',
      title: 'Torso Dominance',
      desc: `Hit 12+ sets Chest (${chestDone}/12) & 12+ sets Lats (${latsDone}/12)`,
      current: q2Cur,
      target: q2Max,
      xp: 175,
      completed: chestDone >= 12 && latsDone >= 12
    },
    {
      id: 'q_3d_delts_arms',
      title: '3D Delts & Arms',
      desc: `Log 10+ Side/Rear Delt sets & 14+ Arm/Forearm sets`,
      current: q3Cur,
      target: q3Max,
      xp: 175,
      completed: deltsLatRear >= 10 && armsTotal >= 14
    },
    {
      id: 'q_core_fortress',
      title: 'Core Fortress',
      desc: 'Complete 9+ Core sets (Abs, Obliques, Serratus)',
      current: q4Cur,
      target: q4Max,
      xp: 150,
      completed: q4Cur >= q4Max
    },
    {
      id: 'q_rir_precision',
      title: '0–1 RIR Precision',
      desc: 'Log high-effort RIR (@0–@2) on 10 working sets',
      current: q5Cur,
      target: q5Max,
      xp: 150,
      completed: q5Cur >= q5Max
    }
  ];
}

/**
 * Computes full Athlete RPG Profile:
 * - Ranked cards for all 12 Benchmark Lifts
 * - Overall Strength Tier (average of top 5 ranked pillars!)
 * - Lifetime Athlete XP & RPG Level
 */
export function computeAthleteRankProfile({
  allSets = [],
  workouts = [],
  routines = [],
  exercisesById = {},
  bodyweightKg = 75,
  weeklyGoal = 5,
  streakWeeks = 0,
  extraXp = 0,
  nowMs = Date.now()
}) {
  const bw = Math.max(35, Number(bodyweightKg) || 75);

  // Compute best strict e1RM per exercise across all non-warmup sets
  const bestE1rmByEx = {};
  let totalWorkingSets = 0;
  let totalPrSets = 0;

  for (const s of allSets) {
    if (s.type === 'warmup' || (s.reps || 0) <= 0) continue;
    totalWorkingSets += 1;
    if (s.isPR) totalPrSets += 1;

    const ex = exercisesById[s.exerciseId];
    const isAssisted = Boolean(ex?.isAssisted);
    const rawKg = Number(s.weightKg) || 0;
    const effKg = isAssisted ? Math.max(5, bw - rawKg) : rawKg;
    const e1rm = s.e1rmKg > 0 ? s.e1rmKg : computeE1rmKg(effKg, s.reps);

    if (!bestE1rmByEx[s.exerciseId] || e1rm > bestE1rmByEx[s.exerciseId]) {
      bestE1rmByEx[s.exerciseId] = e1rm;
    }
  }

  const liftRanks = BENCHMARK_LIFTS.map((b) => {
    const ex = exercisesById[b.exerciseId];
    const evalRes = evaluateLiftRank({
      bestE1rmKg: bestE1rmByEx[b.exerciseId] || 0,
      bodyweightKg: bw,
      ratios: b.ratios
    });
    return {
      ...b,
      exerciseName: ex?.name || b.shortTitle,
      isAssisted: Boolean(ex?.isAssisted),
      ...evalRes
    };
  });

  // Overall Strength Rank: take best rankIndex from up to 5 strongest benchmark lifts
  const activeRanked = liftRanks
    .filter((lr) => lr.rankIndex > 0)
    .sort((a, b) => b.pointsScore - a.pointsScore);

  let overallRankIndex = 0;
  let strengthScore = 0;
  if (activeRanked.length > 0) {
    const topSlice = activeRanked.slice(0, Math.min(5, activeRanked.length));
    const avgRankIdx = Math.round(
      topSlice.reduce((sum, item) => sum + item.rankIndex, 0) / topSlice.length
    );
    overallRankIndex = Math.max(1, Math.min(19, avgRankIdx));
    strengthScore = Math.round(
      topSlice.reduce((sum, item) => sum + item.pointsScore, 0) / topSlice.length
    );
  }

  let overallTier = TIER_DEFS[0];
  let overallLabel = 'Unranked';
  if (overallRankIndex === 19) {
    overallTier = TIER_DEFS[7];
    overallLabel = 'TITAN';
  } else if (overallRankIndex >= 1) {
    const tIdx = Math.floor((overallRankIndex - 1) / 3) + 1;
    const subIdx = (overallRankIndex - 1) % 3;
    overallTier = TIER_DEFS[tIdx];
    overallLabel = `${overallTier.name} ${ROMAN[subIdx]}`;
  }

  const quests = computeWeeklyQuests({
    workouts,
    allSets,
    routines,
    exercisesById,
    weeklyGoal,
    nowMs
  });

  const questXpThisWeek = quests
    .filter((q) => q.completed)
    .reduce((sum, q) => sum + q.xp, 0);

  // Lifetime XP Formula: rewards consistency, volume, PRs, streaks, and active quests
  const totalXp =
    workouts.length * 100 +
    totalWorkingSets * 15 +
    totalPrSets * 90 +
    streakWeeks * 200 +
    questXpThisWeek +
    (Number(extraXp) || 0);

  // Smooth RPG Level curve: 500 XP per level early, scaling gently
  const level = Math.max(1, Math.floor(1 + Math.sqrt(totalXp / 120)));
  const currentLevelFloorXp = Math.round(120 * Math.pow(level - 1, 2));
  const nextLevelFloorXp = Math.round(120 * Math.pow(level, 2));
  const xpIntoLevel = Math.max(0, totalXp - currentLevelFloorXp);
  const xpSpan = Math.max(100, nextLevelFloorXp - currentLevelFloorXp);
  const levelProgressPct = Math.min(99, Math.round((xpIntoLevel / xpSpan) * 100));

  return {
    overallRankIndex,
    overallTier,
    overallLabel,
    strengthScore,
    level,
    totalXp,
    xpIntoLevel,
    xpSpan,
    levelProgressPct,
    rankedCount: activeRanked.length,
    liftRanks,
    quests
  };
}

/**
 * Compares pre-workout vs post-workout rank profiles to detect Rank-Up celebrations!
 */
export function diffRankUps(prevProfile, nextProfile) {
  if (!prevProfile || !nextProfile) return [];
  const prevMap = Object.fromEntries(prevProfile.liftRanks.map((r) => [r.exerciseId, r]));
  const ups = [];

  for (const next of nextProfile.liftRanks) {
    const prev = prevMap[next.exerciseId];
    if (prev && next.rankIndex > prev.rankIndex) {
      ups.push({
        exerciseId: next.exerciseId,
        exerciseName: next.exerciseName,
        fromLabel: prev.fullLabel,
        toLabel: next.fullLabel,
        tier: next.tier,
        bestE1rmKg: next.bestE1rmKg
      });
    }
  }

  return ups;
}
