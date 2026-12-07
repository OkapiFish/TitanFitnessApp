import {
  SEED_VERSION,
  DEFAULT_SETTINGS,
  SEED_GYM_PROFILES,
  SEED_EXERCISES,
  SEED_ROUTINES,
  LEGACY_ROUTINE_IDS,
  SEED_HABITS
} from '../data/seed.js';

const DB_NAME = 'titan_log_db';
const DB_VERSION = 1;

let dbPromise = null;

function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('gymProfiles')) {
        db.createObjectStore('gymProfiles', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('exercises')) {
        db.createObjectStore('exercises', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('routines')) {
        db.createObjectStore('routines', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('workouts')) {
        const wStore = db.createObjectStore('workouts', { keyPath: 'id' });
        wStore.createIndex('finishedAt', 'finishedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('sets')) {
        const sStore = db.createObjectStore('sets', { keyPath: 'id' });
        sStore.createIndex('workoutId', 'workoutId', { unique: false });
        sStore.createIndex('exerciseId', 'exerciseId', { unique: false });
      }
      if (!db.objectStoreNames.contains('draft')) {
        db.createObjectStore('draft', { keyPath: 'id' });
      }
      // Reserved seams for Milestone 5 (Daily Discipline Layer)
      if (!db.objectStoreNames.contains('habits')) {
        db.createObjectStore('habits', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('habitLogs')) {
        db.createObjectStore('habitLogs', { keyPath: 'id' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function reqResult(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function initStore() {
  const db = await openDatabase();

  // Seed settings if missing, or migrate starter split cleanly to latest SEED_VERSION
  const existingSettings = await getById('settings', 'user_settings');
  const needsSeedUpgrade = !existingSettings || (existingSettings.seedVersion || 1) < SEED_VERSION;

  if (!existingSettings) {
    await putRecord('settings', DEFAULT_SETTINGS);
  } else if (needsSeedUpgrade) {
    await putRecord('settings', {
      ...existingSettings,
      seedVersion: SEED_VERSION,
      weeklyWorkoutGoal: DEFAULT_SETTINGS.weeklyWorkoutGoal,
      activeMesocycle: DEFAULT_SETTINGS.activeMesocycle
    });
  }

  // Seed gym profiles if empty
  const gyms = await getAll('gymProfiles');
  if (gyms.length === 0) {
    const tx = db.transaction('gymProfiles', 'readwrite');
    for (const g of SEED_GYM_PROFILES) tx.objectStore('gymProfiles').put(g);
    await txDone(tx);
  }

  // Upsert exercises on initial seed or split upgrade (preserves user's custom exercises)
  const exercises = await getAll('exercises');
  if (exercises.length === 0 || needsSeedUpgrade) {
    const tx = db.transaction('exercises', 'readwrite');
    for (const ex of SEED_EXERCISES) tx.objectStore('exercises').put(ex);
    await txDone(tx);
  }

  // Replace legacy starter routines on split upgrade (preserves any custom routines user created)
  const routines = await getAll('routines');
  if (routines.length === 0 || needsSeedUpgrade) {
    const tx = db.transaction('routines', 'readwrite');
    const rtStore = tx.objectStore('routines');
    for (const oldId of LEGACY_ROUTINE_IDS) {
      rtStore.delete(oldId);
    }
    for (const rt of SEED_ROUTINES) {
      rtStore.put(rt);
    }
    await txDone(tx);
  }

  // Seed default daily discipline habits if empty
  const existingHabits = await getAll('habits');
  if (existingHabits.length === 0) {
    const tx = db.transaction('habits', 'readwrite');
    for (const h of SEED_HABITS) tx.objectStore('habits').put(h);
    await txDone(tx);
  }
}

export async function getAll(storeName) {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readonly');
  return reqResult(tx.objectStore(storeName).getAll());
}

export async function getById(storeName, id) {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readonly');
  return reqResult(tx.objectStore(storeName).get(id));
}

export async function putRecord(storeName, record) {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(record);
  await txDone(tx);
  return record;
}

export async function deleteRecord(storeName, id) {
  const db = await openDatabase();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).delete(id);
  await txDone(tx);
}

export async function getSettings() {
  const s = await getById('settings', 'user_settings');
  return s || { ...DEFAULT_SETTINGS };
}

export async function updateSettings(patch) {
  const current = await getSettings();
  const updated = { ...current, ...patch, id: 'user_settings' };
  await putRecord('settings', updated);
  return updated;
}

export async function getActiveGymProfile(settings) {
  const s = settings || (await getSettings());
  const gym = await getById('gymProfiles', s.activeGymProfileId);
  if (gym) return gym;
  const all = await getAll('gymProfiles');
  return all[0] || SEED_GYM_PROFILES[0];
}

export async function getDraftWorkout() {
  return getById('draft', 'active_workout');
}

export async function saveDraftWorkout(workoutDraft) {
  return putRecord('draft', { ...workoutDraft, id: 'active_workout' });
}

export async function clearDraftWorkout() {
  return deleteRecord('draft', 'active_workout');
}

export async function saveFinishedWorkout(workoutRecord, setRecords) {
  const db = await openDatabase();
  const tx = db.transaction(['workouts', 'sets', 'draft'], 'readwrite');
  tx.objectStore('workouts').put(workoutRecord);
  const setStore = tx.objectStore('sets');
  for (const s of setRecords) {
    setStore.put(s);
  }
  tx.objectStore('draft').delete('active_workout');
  await txDone(tx);
}

export async function deleteWorkoutCascade(workoutId) {
  const db = await openDatabase();
  const sets = await getSetsByWorkout(workoutId);
  const tx = db.transaction(['workouts', 'sets'], 'readwrite');
  tx.objectStore('workouts').delete(workoutId);
  const setStore = tx.objectStore('sets');
  for (const s of sets) {
    setStore.delete(s.id);
  }
  await txDone(tx);
}

export async function getWorkoutsSorted() {
  const workouts = await getAll('workouts');
  return workouts.sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0));
}

export async function getSetsByWorkout(workoutId) {
  const db = await openDatabase();
  const tx = db.transaction('sets', 'readonly');
  const idx = tx.objectStore('sets').index('workoutId');
  const rows = await reqResult(idx.getAll(workoutId));
  return rows.sort((a, b) => a.order - b.order);
}

export async function getSetsByExercise(exerciseId) {
  const db = await openDatabase();
  const tx = db.transaction('sets', 'readonly');
  const idx = tx.objectStore('sets').index('exerciseId');
  const rows = await reqResult(idx.getAll(exerciseId));
  return rows.sort((a, b) => (a.completedAt || 0) - (b.completedAt || 0));
}

/**
 * Returns the completed working sets from the most recent finished workout
 * where `exerciseId` was logged, so we can display inline Previous numbers.
 */
export async function getLastSessionSets(exerciseId) {
  const sets = await getSetsByExercise(exerciseId);
  const working = sets.filter((s) => s.type !== 'warmup');
  if (working.length === 0) return [];
  const lastWorkoutId = working[working.length - 1].workoutId;
  return working
    .filter((s) => s.workoutId === lastWorkoutId)
    .sort((a, b) => a.order - b.order);
}

/**
 * Computes historical best Weight & strict Epley e1RM for PR comparison.
 */
export async function getExerciseHistoricalBests(exerciseId) {
  const sets = await getSetsByExercise(exerciseId);
  let bestWeightKg = 0;
  let minAssistWeightKg = Infinity;
  let bestE1rmKg = 0;
  const bestRepsAtWeightKg = {};

  for (const s of sets) {
    if (s.type === 'warmup' || s.reps <= 0 || s.weightKg === null || s.weightKg === undefined) continue;
    if (s.weightKg > bestWeightKg) bestWeightKg = s.weightKg;
    if (s.weightKg < minAssistWeightKg) minAssistWeightKg = s.weightKg;
    if ((s.e1rmKg || 0) > bestE1rmKg) bestE1rmKg = s.e1rmKg;
    const key = Number(s.weightKg).toFixed(2);
    if (!bestRepsAtWeightKg[key] || s.reps > bestRepsAtWeightKg[key]) {
      bestRepsAtWeightKg[key] = s.reps;
    }
  }

  return {
    bestWeightKg,
    minAssistWeightKg: minAssistWeightKg === Infinity ? null : minAssistWeightKg,
    bestE1rmKg,
    bestRepsAtWeightKg
  };
}

/**
 * Exports all persistent stores for 100% local data ownership & JSON backup.
 */
export async function dumpAllStores() {
  const storeNames = ['settings', 'gymProfiles', 'exercises', 'routines', 'workouts', 'sets', 'habits', 'habitLogs'];
  const dump = {};
  for (const name of storeNames) {
    dump[name] = await getAll(name);
  }
  return dump;
}

/**
 * Atomically replaces persistent stores from a verified JSON backup.
 */
export async function restoreAllStores(storesPayload) {
  const db = await openDatabase();
  const storeNames = ['settings', 'gymProfiles', 'exercises', 'routines', 'workouts', 'sets', 'habits', 'habitLogs'];
  const tx = db.transaction(storeNames, 'readwrite');

  for (const name of storeNames) {
    if (!Array.isArray(storesPayload[name])) continue;
    const os = tx.objectStore(name);
    os.clear();
    for (const rec of storesPayload[name]) {
      if (rec && rec.id !== undefined) {
        os.put(rec);
      }
    }
  }

  await txDone(tx);
}

