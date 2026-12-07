import { formatWeightValue, formatDateFriendly } from './calculators.js';

function csvEscape(val) {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function triggerFileDownload(filename, contentStr, mimeType) {
  const blob = new Blob([contentStr], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 400);
}

/**
 * Generates Strong/Hevy-style flat CSV of every completed workout set.
 */
export function exportWorkoutsCsv({ workouts = [], allSets = [], exercisesById = {}, unit = 'kg', todayStr }) {
  const wkById = Object.fromEntries(workouts.map((w) => [w.id, w]));
  const sortedSets = allSets.slice().sort((a, b) => {
    const wa = wkById[a.workoutId]?.finishedAt || a.completedAt || 0;
    const wb = wkById[b.workoutId]?.finishedAt || b.completedAt || 0;
    if (wa !== wb) return wa - wb;
    return (a.order || 0) - (b.order || 0);
  });

  const headers = [
    'Date',
    'Workout Name',
    'Duration (sec)',
    'Mesocycle Week',
    'Exercise Name',
    'Equipment',
    'Set Order',
    'Set Type',
    'Weight',
    'Unit',
    'Reps',
    'RIR',
    'Est 1RM',
    'Is PR',
    'Workout Notes'
  ];

  const rows = [headers.join(',')];

  for (const s of sortedSets) {
    const wk = wkById[s.workoutId];
    const ex = exercisesById[s.exerciseId];
    const dateStr = formatDateFriendly(wk?.finishedAt || s.completedAt || Date.now());
    const row = [
      dateStr,
      wk?.name || 'Workout',
      wk?.durationSec ?? '',
      wk?.mesocycleWeek ?? '',
      ex?.name || s.exerciseId,
      ex?.equipment || '',
      (s.order ?? 0) + 1,
      s.type || 'working',
      formatWeightValue(s.weightKg ?? 0, unit),
      unit,
      s.reps ?? '',
      s.rir ?? '',
      s.e1rmKg ? formatWeightValue(s.e1rmKg, unit) : '',
      s.isPR ? 'true' : 'false',
      wk?.note || ''
    ];
    rows.push(row.map(csvEscape).join(','));
  }

  const stamp = todayStr || formatDateFriendly(Date.now());
  triggerFileDownload(`titan-workouts-${stamp}.csv`, rows.join('\n'), 'text/csv;charset=utf-8;');
}

/**
 * Downloads a complete offline JSON snapshot of all IndexedDB stores.
 */
export function exportVaultBackupJson(storesDump, todayStr) {
  const stamp = todayStr || formatDateFriendly(Date.now());
  const payload = {
    app: 'TITAN_STRENGTH_PWA',
    backupVersion: 1,
    exportedAt: new Date().toISOString(),
    stores: storesDump
  };
  triggerFileDownload(
    `titan-vault-backup-${stamp}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8;'
  );
}

/**
 * Parses and validates an uploaded JSON backup file before restoring.
 */
export function parseVaultBackupJson(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (_) {
    throw new Error('Invalid JSON file.');
  }
  const stores = parsed?.stores || parsed;
  if (!stores || typeof stores !== 'object' || !Array.isArray(stores.exercises)) {
    throw new Error('Unrecognized backup format (missing TITAN stores).');
  }
  return {
    stores,
    summary: {
      workouts: (stores.workouts || []).length,
      sets: (stores.sets || []).length,
      routines: (stores.routines || []).length,
      exercises: (stores.exercises || []).length
    }
  };
}
