export const SEED_VERSION = 4;

export const DEFAULT_SETTINGS = {
  id: 'user_settings',
  seedVersion: SEED_VERSION,
  unit: 'kg', // 'kg' | 'lb'
  bodyweightKg: 75,
  activeGymProfileId: 'gym_commercial',
  weeklyWorkoutGoal: 5, // 5-Day Split: Mon, Tue, Thu, Fri, Sat
  autoStartRestTimer: true,
  soundEnabled: true,
  activeMesocycle: {
    name: '5-Day Strength & Growth',
    week: 1,
    totalWeeks: 6,
    targetRir: 1 // 0–1 reps shy of failure
  }
};

export const WEEKLY_SCHEDULE = [
  { dayIndex: 1, short: 'Mon', label: 'Upper', routineId: 'rt_day1_upper', isRest: false },
  { dayIndex: 2, short: 'Tue', label: 'Lower+Core', routineId: 'rt_day2_lower', isRest: false },
  {
    dayIndex: 3,
    short: 'Wed',
    label: 'Rest',
    routineId: null,
    isRest: true,
    recoveryNote: 'Active recovery: Hit 8,000–10,000 steps (optional: 10–15 min punching bag or incline walk).'
  },
  { dayIndex: 4, short: 'Thu', label: 'Push', routineId: 'rt_day4_push', isRest: false },
  { dayIndex: 5, short: 'Fri', label: 'Pull', routineId: 'rt_day5_pull', isRest: false },
  { dayIndex: 6, short: 'Sat', label: 'Legs+Core', routineId: 'rt_day6_legs', isRest: false },
  {
    dayIndex: 0,
    short: 'Sun',
    label: 'Rest',
    routineId: null,
    isRest: true,
    recoveryNote: 'Active recovery: Hit 8,000–10,000 steps.'
  }
];

export const SEED_GYM_PROFILES = [
  {
    id: 'gym_commercial',
    name: 'Commercial Gym',
    barWeightKg: 20,
    barWeightLb: 45,
    platesKg: [25, 20, 15, 10, 5, 2.5, 1.25],
    platesLb: [45, 35, 25, 10, 5, 2.5],
    dumbbellStepKg: 2,
    dumbbellStepLb: 5,
    cableStepKg: 2.5,
    cableStepLb: 5,
    machineStepKg: 5,
    machineStepLb: 10
  },
  {
    id: 'gym_home',
    name: 'Home Barbell / DB Setup',
    barWeightKg: 20,
    barWeightLb: 45,
    platesKg: [20, 10, 5, 2.5, 1.25],
    platesLb: [45, 25, 10, 5, 2.5],
    dumbbellStepKg: 2.5,
    dumbbellStepLb: 5,
    cableStepKg: 2.5,
    cableStepLb: 5,
    machineStepKg: 5,
    machineStepLb: 10
  }
];

export const SEED_EXERCISES = [
  // ================= CHEST =================
  {
    id: 'ex_bb_bench',
    name: 'Barbell Bench Press',
    station: 'Chest Press Bench',
    equipment: 'barbell',
    category: 'Chest',
    primaryMuscles: ['Chest'],
    secondaryMuscles: ['Front Delts', 'Triceps'],
    repRangeDefault: [5, 8],
    restDefaultSec: 180,
    rankCurveId: 'bench'
  },
  {
    id: 'ex_inc_bb_press',
    name: 'Incline Barbell Press',
    station: 'Power Rack + Bench',
    equipment: 'barbell',
    category: 'Chest',
    primaryMuscles: ['Chest'],
    secondaryMuscles: ['Front Delts', 'Triceps'],
    repRangeDefault: [6, 10],
    restDefaultSec: 150,
    rankCurveId: 'incline_bench'
  },
  {
    id: 'ex_cg_bb_bench',
    name: 'Close-Grip Barbell Bench',
    station: 'Chest Press Bench',
    equipment: 'barbell',
    category: 'Chest',
    primaryMuscles: ['Triceps', 'Chest'],
    secondaryMuscles: ['Front Delts'],
    repRangeDefault: [6, 10],
    restDefaultSec: 150,
    rankCurveId: null
  },
  {
    id: 'ex_lean_dips',
    name: 'Lean-Forward Dips',
    station: 'Assisted Dip Machine',
    equipment: 'bodyweight',
    isAssisted: true,
    category: 'Chest',
    primaryMuscles: ['Chest', 'Triceps'],
    secondaryMuscles: ['Front Delts'],
    repRangeDefault: [6, 10],
    restDefaultSec: 120,
    rankCurveId: null
  },
  {
    id: 'ex_cable_fly',
    name: 'Seated Cable Flyes',
    station: 'Bench + Functional Trainer',
    equipment: 'cable',
    category: 'Chest',
    primaryMuscles: ['Chest'],
    secondaryMuscles: [],
    repRangeDefault: [10, 12],
    restDefaultSec: 90,
    rankCurveId: null
  },

  // ================= BACK / LATS =================
  {
    id: 'ex_pullup',
    name: 'Assisted/Weighted Pull-ups',
    station: 'Assisted Chin/Dip',
    equipment: 'bodyweight',
    isAssisted: true,
    category: 'Back',
    primaryMuscles: ['Lats'],
    secondaryMuscles: ['Upper Back', 'Biceps', 'Forearms'],
    repRangeDefault: [6, 10],
    restDefaultSec: 150,
    rankCurveId: 'pullup'
  },
  {
    id: 'ex_chinup',
    name: 'Assisted/Weighted Chin-ups',
    station: 'Assisted Chin/Dip',
    equipment: 'bodyweight',
    isAssisted: true,
    category: 'Back',
    primaryMuscles: ['Lats', 'Biceps'],
    secondaryMuscles: ['Upper Back', 'Forearms'],
    repRangeDefault: [6, 10],
    restDefaultSec: 150,
    rankCurveId: 'pullup'
  },
  {
    id: 'ex_lat_pulldown',
    name: 'Lat Pulldowns',
    station: 'Lat Machine',
    equipment: 'cable',
    category: 'Back',
    primaryMuscles: ['Lats'],
    secondaryMuscles: ['Biceps', 'Forearms'],
    repRangeDefault: [8, 10],
    restDefaultSec: 120,
    rankCurveId: null
  },
  {
    id: 'ex_sa_cable_pulldown',
    name: 'Single-Arm Cable Pulldown',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Back',
    primaryMuscles: ['Lats'],
    secondaryMuscles: ['Biceps'],
    repRangeDefault: [8, 12],
    restDefaultSec: 90,
    rankCurveId: null
  },
  {
    id: 'ex_bb_row',
    name: 'Barbell Bent-Over Rows',
    station: 'Power Rack',
    equipment: 'barbell',
    category: 'Back',
    primaryMuscles: ['Upper Back', 'Lats'],
    secondaryMuscles: ['Biceps', 'Lower Back', 'Forearms'],
    repRangeDefault: [6, 10],
    restDefaultSec: 150,
    rankCurveId: 'row'
  },
  {
    id: 'ex_high_row',
    name: 'High Row',
    station: 'High Row Machine',
    equipment: 'machine',
    category: 'Back',
    primaryMuscles: ['Upper Back', 'Lats'],
    secondaryMuscles: ['Rear Delts', 'Biceps'],
    repRangeDefault: [8, 10],
    restDefaultSec: 120,
    rankCurveId: null
  },

  // ================= SHOULDERS =================
  {
    id: 'ex_bb_ohp',
    name: 'Barbell Overhead Press',
    station: 'Power Rack',
    equipment: 'barbell',
    category: 'Shoulders',
    primaryMuscles: ['Front Delts'],
    secondaryMuscles: ['Side Delts', 'Triceps'],
    repRangeDefault: [6, 8],
    restDefaultSec: 150,
    rankCurveId: 'ohp'
  },
  {
    id: 'ex_cable_lat_raise',
    name: 'Cable Lateral Raises',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Shoulders',
    primaryMuscles: ['Side Delts'],
    secondaryMuscles: [],
    repRangeDefault: [10, 15],
    restDefaultSec: 75,
    rankCurveId: null
  },
  {
    id: 'ex_db_lat_raise',
    name: 'Dumbbell Lateral Raises',
    station: 'Dumbbells',
    equipment: 'dumbbell',
    category: 'Shoulders',
    primaryMuscles: ['Side Delts'],
    secondaryMuscles: [],
    repRangeDefault: [12, 15],
    restDefaultSec: 60,
    rankCurveId: null
  },
  {
    id: 'ex_face_pull',
    name: 'Cable Face Pulls',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Shoulders',
    primaryMuscles: ['Rear Delts'],
    secondaryMuscles: ['Upper Back'],
    repRangeDefault: [12, 15],
    restDefaultSec: 75,
    rankCurveId: null
  },
  {
    id: 'ex_rev_cable_fly',
    name: 'Reverse Cable Flyes',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Shoulders',
    primaryMuscles: ['Rear Delts'],
    secondaryMuscles: ['Upper Back'],
    repRangeDefault: [12, 15],
    restDefaultSec: 75,
    rankCurveId: null
  },

  // ================= ARMS & FOREARMS =================
  {
    id: 'ex_bb_curl',
    name: 'Barbell Curls',
    station: 'Barbell',
    equipment: 'barbell',
    category: 'Arms',
    primaryMuscles: ['Biceps'],
    secondaryMuscles: ['Forearms'],
    repRangeDefault: [6, 10],
    restDefaultSec: 75,
    rankCurveId: null
  },
  {
    id: 'ex_hammer_curl',
    name: 'Heavy DB Hammer Curls',
    station: 'Dumbbells',
    equipment: 'dumbbell',
    category: 'Arms',
    primaryMuscles: ['Biceps', 'Forearms'],
    secondaryMuscles: [],
    repRangeDefault: [8, 12],
    restDefaultSec: 75,
    rankCurveId: null
  },
  {
    id: 'ex_bayesian_curl',
    name: 'Bayesian Cable Curls',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Arms',
    primaryMuscles: ['Biceps'],
    secondaryMuscles: [],
    repRangeDefault: [10, 12],
    restDefaultSec: 75,
    rankCurveId: null
  },
  {
    id: 'ex_bb_wrist_curl',
    name: 'Barbell Wrist Curls',
    station: 'Barbell + Bench',
    equipment: 'barbell',
    category: 'Arms',
    primaryMuscles: ['Forearms'],
    secondaryMuscles: [],
    repRangeDefault: [12, 15],
    restDefaultSec: 60,
    rankCurveId: null
  },
  {
    id: 'ex_overhead_tricep_ext',
    name: 'Overhead Cable Tricep Extensions',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Arms',
    primaryMuscles: ['Triceps'],
    secondaryMuscles: [],
    repRangeDefault: [8, 12],
    restDefaultSec: 75,
    rankCurveId: null
  },
  {
    id: 'ex_sa_cable_pushdown',
    name: 'Single-Arm Cable Pushdowns',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Arms',
    primaryMuscles: ['Triceps'],
    secondaryMuscles: [],
    repRangeDefault: [10, 12],
    restDefaultSec: 75,
    rankCurveId: null
  },

  // ================= LEGS =================
  {
    id: 'ex_bb_squat',
    name: 'Barbell Back Squat',
    station: 'Power Rack',
    equipment: 'barbell',
    category: 'Legs',
    primaryMuscles: ['Quads', 'Glutes'],
    secondaryMuscles: ['Lower Back'],
    repRangeDefault: [5, 8],
    restDefaultSec: 180,
    rankCurveId: 'squat'
  },
  {
    id: 'ex_bb_rdl',
    name: 'Barbell Romanian Deadlift',
    station: 'Power Rack',
    equipment: 'barbell',
    category: 'Legs',
    primaryMuscles: ['Hamstrings', 'Glutes'],
    secondaryMuscles: ['Lower Back', 'Forearms'],
    repRangeDefault: [6, 10],
    restDefaultSec: 150,
    rankCurveId: 'rdl'
  },
  {
    id: 'ex_leg_press',
    name: 'Heavy Leg Press',
    station: 'Leg Press Machine',
    equipment: 'machine',
    category: 'Legs',
    primaryMuscles: ['Quads'],
    secondaryMuscles: ['Glutes'],
    repRangeDefault: [8, 12],
    restDefaultSec: 150,
    rankCurveId: null
  },
  {
    id: 'ex_hip_adduction',
    name: 'Hip Adductions',
    station: 'Adduction/Abduction Machine',
    equipment: 'machine',
    category: 'Legs',
    primaryMuscles: ['Quads', 'Glutes'],
    secondaryMuscles: [],
    repRangeDefault: [10, 15],
    restDefaultSec: 90,
    rankCurveId: null
  },
  {
    id: 'ex_hip_abduction',
    name: 'Hip Abductions',
    station: 'Adduction/Abduction Machine',
    equipment: 'machine',
    category: 'Legs',
    primaryMuscles: ['Glutes'],
    secondaryMuscles: [],
    repRangeDefault: [12, 15],
    restDefaultSec: 90,
    rankCurveId: null
  },
  {
    id: 'ex_leg_press_calf',
    name: 'Calf Raises (Leg Press)',
    station: 'Leg Press Machine',
    equipment: 'machine',
    category: 'Legs',
    primaryMuscles: ['Calves'],
    secondaryMuscles: [],
    repRangeDefault: [10, 15],
    restDefaultSec: 75,
    rankCurveId: null
  },

  // ================= CORE (ABS, OBLIQUES, SERRATUS, DEEP CORE) =================
  {
    id: 'ex_cable_crunch',
    name: 'Heavy Cable Crunches',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Core',
    primaryMuscles: ['Abs'],
    secondaryMuscles: [],
    repRangeDefault: [10, 15],
    restDefaultSec: 75,
    rankCurveId: null
  },
  {
    id: 'ex_cable_woodchopper',
    name: 'Cable Woodchoppers',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Core',
    primaryMuscles: ['Abs'],
    secondaryMuscles: [],
    repRangeDefault: [12, 15],
    restDefaultSec: 60,
    rankCurveId: null
  },
  {
    id: 'ex_cable_pallof',
    name: 'Cable Pallof Press',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Core',
    primaryMuscles: ['Abs'],
    secondaryMuscles: [],
    repRangeDefault: [12, 15],
    restDefaultSec: 60,
    rankCurveId: null
  },
  {
    id: 'ex_hanging_leg_raise',
    name: 'Hanging Leg Raises',
    station: 'Power Rack / Chin Bar',
    equipment: 'bodyweight',
    category: 'Core',
    primaryMuscles: ['Abs'],
    secondaryMuscles: ['Forearms'],
    repRangeDefault: [10, 15],
    restDefaultSec: 75,
    rankCurveId: null
  },
  {
    id: 'ex_serratus_punch',
    name: 'Cable Serratus Punches',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Core',
    primaryMuscles: ['Abs'],
    secondaryMuscles: ['Chest', 'Front Delts'],
    repRangeDefault: [12, 15],
    restDefaultSec: 60,
    rankCurveId: null
  },
  {
    id: 'ex_cable_side_bend',
    name: 'Cable Side Bends',
    station: 'Functional Trainer',
    equipment: 'cable',
    category: 'Core',
    primaryMuscles: ['Abs'],
    secondaryMuscles: [],
    repRangeDefault: [12, 15],
    restDefaultSec: 60,
    rankCurveId: null
  }
];

export const LEGACY_ROUTINE_IDS = [
  'rt_upper_power',
  'rt_lower_strength',
  'rt_push_hyper',
  'rt_pull_hyper'
];

export const SEED_ROUTINES = [
  {
    id: 'rt_day1_upper',
    sortOrder: 1,
    dayOfWeek: 1,
    name: 'Day 1: Upper',
    tag: 'MON · Upper',
    focus: 'Chest, Lats, Arms & All 3 Delt Heads',
    exercises: [
      { exerciseId: 'ex_bb_bench', targetSets: 3, repRange: [5, 8], restSeconds: 180, cue: 'Chest Press Bench · 2–3s negative' },
      { exerciseId: 'ex_pullup', targetSets: 3, repRange: [6, 10], restSeconds: 150, cue: 'Assisted Chin/Dip' },
      { exerciseId: 'ex_inc_bb_press', targetSets: 3, repRange: [6, 10], restSeconds: 150, cue: 'Power Rack + Bench' },
      { exerciseId: 'ex_lat_pulldown', targetSets: 3, repRange: [8, 10], restSeconds: 120, cue: 'Lat Machine' },
      { exerciseId: 'ex_cable_lat_raise', targetSets: 3, repRange: [10, 15], restSeconds: 75, cue: 'Functional Trainer' },
      { exerciseId: 'ex_face_pull', targetSets: 3, repRange: [12, 15], restSeconds: 75, cue: 'Functional Trainer' },
      { exerciseId: 'ex_bb_curl', targetSets: 3, repRange: [6, 10], restSeconds: 75, cue: 'Barbell' },
      { exerciseId: 'ex_overhead_tricep_ext', targetSets: 3, repRange: [8, 12], restSeconds: 75, cue: 'Functional Trainer' }
    ]
  },
  {
    id: 'rt_day2_lower',
    sortOrder: 2,
    dayOfWeek: 2,
    name: 'Day 2: Lower + Core',
    tag: 'TUE · Lower + Core',
    focus: 'Squat, Hinge, Abs, Obliques & Deep Core',
    exercises: [
      { exerciseId: 'ex_bb_squat', targetSets: 3, repRange: [5, 8], restSeconds: 180, cue: 'Power Rack · 2–3s negative' },
      { exerciseId: 'ex_bb_rdl', targetSets: 3, repRange: [6, 10], restSeconds: 150, cue: 'Power Rack' },
      { exerciseId: 'ex_hip_adduction', targetSets: 3, repRange: [10, 15], restSeconds: 90, cue: 'Adduction/Abduction Machine' },
      { exerciseId: 'ex_leg_press_calf', targetSets: 3, repRange: [10, 15], restSeconds: 75, cue: 'Leg Press Machine · 2-sec pause at bottom' },
      { exerciseId: 'ex_cable_crunch', targetSets: 3, repRange: [10, 15], restSeconds: 75, cue: 'Functional Trainer' },
      { exerciseId: 'ex_cable_woodchopper', targetSets: 3, repRange: [12, 15], restSeconds: 60, cue: 'Functional Trainer · per side' },
      { exerciseId: 'ex_cable_pallof', targetSets: 3, repRange: [12, 15], restSeconds: 60, cue: 'Functional Trainer · per side' }
    ]
  },
  {
    id: 'rt_day4_push',
    sortOrder: 3,
    dayOfWeek: 4,
    name: 'Day 4: Push',
    tag: 'THU · Push',
    focus: 'Chest, Triceps & Front/Side Delts',
    exercises: [
      { exerciseId: 'ex_cg_bb_bench', targetSets: 3, repRange: [6, 10], restSeconds: 150, cue: 'Chest Press Bench' },
      { exerciseId: 'ex_lean_dips', targetSets: 3, repRange: [6, 10], restSeconds: 120, cue: 'Assisted Dip Machine' },
      { exerciseId: 'ex_bb_ohp', targetSets: 3, repRange: [6, 8], restSeconds: 150, cue: 'Power Rack' },
      { exerciseId: 'ex_cable_fly', targetSets: 3, repRange: [10, 12], restSeconds: 90, cue: 'Bench + Functional Trainer' },
      { exerciseId: 'ex_db_lat_raise', targetSets: 4, repRange: [12, 15], restSeconds: 60, cue: 'Dumbbells' },
      { exerciseId: 'ex_sa_cable_pushdown', targetSets: 3, repRange: [10, 12], restSeconds: 75, cue: 'Functional Trainer' }
    ]
  },
  {
    id: 'rt_day5_pull',
    sortOrder: 4,
    dayOfWeek: 5,
    name: 'Day 5: Pull',
    tag: 'FRI · Pull',
    focus: 'Lats, Biceps, Forearms & Rear Delts',
    exercises: [
      { exerciseId: 'ex_chinup', targetSets: 3, repRange: [6, 10], restSeconds: 150, cue: 'Assisted Chin/Dip · underhand grip' },
      { exerciseId: 'ex_bb_row', targetSets: 3, repRange: [6, 10], restSeconds: 150, cue: 'Power Rack' },
      { exerciseId: 'ex_sa_cable_pulldown', targetSets: 3, repRange: [8, 12], restSeconds: 90, cue: 'Functional Trainer · per side' },
      { exerciseId: 'ex_high_row', targetSets: 3, repRange: [8, 10], restSeconds: 120, cue: 'High Row Machine' },
      { exerciseId: 'ex_rev_cable_fly', targetSets: 3, repRange: [12, 15], restSeconds: 75, cue: 'Functional Trainer' },
      { exerciseId: 'ex_hammer_curl', targetSets: 3, repRange: [8, 12], restSeconds: 75, cue: 'Dumbbells' },
      { exerciseId: 'ex_bayesian_curl', targetSets: 3, repRange: [10, 12], restSeconds: 75, cue: 'Functional Trainer' },
      { exerciseId: 'ex_bb_wrist_curl', targetSets: 3, repRange: [12, 15], restSeconds: 60, cue: 'Barbell + Bench' }
    ]
  },
  {
    id: 'rt_day6_legs',
    sortOrder: 5,
    dayOfWeek: 6,
    name: 'Day 6: Legs + Core',
    tag: 'SAT · Legs + Core',
    focus: 'Lower Abs, Serratus & Obliques',
    exercises: [
      { exerciseId: 'ex_leg_press', targetSets: 3, repRange: [8, 12], restSeconds: 150, cue: 'Leg Press Machine' },
      { exerciseId: 'ex_bb_rdl', targetSets: 3, repRange: [8, 10], restSeconds: 150, cue: 'Power Rack' },
      { exerciseId: 'ex_hip_abduction', targetSets: 3, repRange: [12, 15], restSeconds: 90, cue: 'Adduction/Abduction Machine' },
      { exerciseId: 'ex_leg_press_calf', targetSets: 3, repRange: [10, 15], restSeconds: 75, cue: 'Leg Press Machine · 2-sec pause at bottom' },
      { exerciseId: 'ex_hanging_leg_raise', targetSets: 3, repRange: [10, 15], restSeconds: 75, cue: 'Power Rack / Chin Bar' },
      { exerciseId: 'ex_serratus_punch', targetSets: 3, repRange: [12, 15], restSeconds: 60, cue: 'Functional Trainer · per side' },
      { exerciseId: 'ex_cable_side_bend', targetSets: 3, repRange: [12, 15], restSeconds: 60, cue: 'Functional Trainer · per side' }
    ]
  }
];

export const SEED_HABITS = [
  { id: 'hab_creatine', icon: '⚡', title: 'Creatine Monohydrate (5g)', sortOrder: 1 },
  { id: 'hab_protein', icon: '🥩', title: 'Hit Daily Protein Target', sortOrder: 2 },
  { id: 'hab_steps', icon: '👟', title: '8,000–10,000 Daily Steps', sortOrder: 3 },
  { id: 'hab_water', icon: '💧', title: '3L+ Hydration', sortOrder: 4 },
  { id: 'hab_sleep', icon: '😴', title: '7.5h+ Recovery Sleep', sortOrder: 5 }
];
