const LB_PER_KG = 2.2046226218;

export function kgToLb(kg) {
  return kg * LB_PER_KG;
}

export function lbToKg(lb) {
  return lb / LB_PER_KG;
}

/**
 * Formats an internal kg value cleanly in the user's selected unit without ugly float tails.
 */
export function formatWeightValue(weightKg, unit = 'kg') {
  if (weightKg === null || weightKg === undefined || weightKg === '') return '';
  const raw = unit === 'lb' ? kgToLb(Number(weightKg)) : Number(weightKg);
  if (!Number.isFinite(raw)) return '';
  // Snap close floating-point roundtrips (e.g., 134.999 -> 135, 82.5001 -> 82.5)
  const quarterSnapped = Math.round(raw * 4) / 4;
  if (Math.abs(raw - quarterSnapped) < 0.04) {
    return Number(quarterSnapped.toFixed(2)).toString();
  }
  return Number(raw.toFixed(1)).toString();
}

export function parseInputToKg(inputValue, unit = 'kg') {
  if (inputValue === '' || inputValue === null || inputValue === undefined) return null;
  const num = Number(inputValue);
  if (!Number.isFinite(num) || num < 0) return null;
  return unit === 'lb' ? lbToKg(num) : num;
}

export function roundToStep(value, step) {
  if (!step || step <= 0) return Math.round(value);
  return Math.round(value / step) * step;
}

/**
 * Strict Epley Estimated 1RM (in kg) for completed working sets.
 */
export function computeE1rmKg(weightKg, reps) {
  const w = Number(weightKg);
  const r = Number(reps);
  if (!w || w <= 0 || !r || r <= 0) return 0;
  if (r === 1) return w;
  return w * (1 + r / 30);
}

/**
 * Barbell Plate Calculator with IPF-style competition plate visuals.
 */
export function calculatePlateLoadout(targetDisplayWeight, unit, gymProfile) {
  const barWeight = unit === 'lb'
    ? (gymProfile?.barWeightLb ?? 45)
    : (gymProfile?.barWeightKg ?? 20);

  const availablePlates = (unit === 'lb'
    ? (gymProfile?.platesLb ?? [45, 35, 25, 10, 5, 2.5])
    : (gymProfile?.platesKg ?? [25, 20, 15, 10, 5, 2.5, 1.25])
  ).slice().sort((a, b) => b - a);

  const target = Number(targetDisplayWeight) || barWeight;
  if (target <= barWeight) {
    return {
      barWeight,
      targetWeight: target,
      achievedWeight: barWeight,
      perSide: [],
      remainderTotal: Math.max(0, target - barWeight),
      belowBar: target < barWeight
    };
  }

  let remainingPerSide = (target - barWeight) / 2;
  const perSide = [];

  for (const plate of availablePlates) {
    const count = Math.floor((remainingPerSide + 1e-6) / plate);
    if (count > 0) {
      for (let i = 0; i < count; i++) {
        perSide.push({
          weight: plate,
          ...getPlateVisualStyle(plate, unit)
        });
      }
      remainingPerSide -= count * plate;
    }
  }

  const loadedPerSide = perSide.reduce((acc, p) => acc + p.weight, 0);
  const achievedWeight = barWeight + loadedPerSide * 2;
  const remainderTotal = Number((target - achievedWeight).toFixed(2));

  return {
    barWeight,
    targetWeight: target,
    achievedWeight,
    perSide,
    remainderTotal,
    belowBar: false
  };
}

function getPlateVisualStyle(plate, unit) {
  if (unit === 'kg') {
    if (plate >= 25) return { color: '#E11D48', heightPx: 74 }; // Red
    if (plate >= 20) return { color: '#2563EB', heightPx: 72 }; // Blue
    if (plate >= 15) return { color: '#CA8A04', heightPx: 64 }; // Yellow
    if (plate >= 10) return { color: '#16A34A', heightPx: 56 }; // Green
    if (plate >= 5) return { color: '#475569', heightPx: 46 };  // Slate/White
    if (plate >= 2.5) return { color: '#0891B2', heightPx: 38 };
    return { color: '#64748B', heightPx: 32 };
  } else {
    if (plate >= 45) return { color: '#2563EB', heightPx: 72 };
    if (plate >= 35) return { color: '#CA8A04', heightPx: 64 };
    if (plate >= 25) return { color: '#16A34A', heightPx: 56 };
    if (plate >= 10) return { color: '#475569', heightPx: 46 };
    if (plate >= 5) return { color: '#0891B2', heightPx: 38 };
    return { color: '#64748B', heightPx: 32 };
  }
}

/**
 * Generates progressive low-fatigue warm-up ramp sets leading into a working weight.
 */
export function generateWarmupRamp(workingDisplayWeight, unit, equipment, gymProfile) {
  const work = Number(workingDisplayWeight);
  const barWeight = unit === 'lb'
    ? (gymProfile?.barWeightLb ?? 45)
    : (gymProfile?.barWeightKg ?? 20);

  const minStep = equipment === 'barbell'
    ? (unit === 'lb' ? 5 : 2.5)
    : (unit === 'lb' ? (gymProfile?.dumbbellStepLb ?? 5) : (gymProfile?.dumbbellStepKg ?? 2));

  if (!work || work <= 0) return [];

  const sets = [];
  if (equipment === 'barbell') {
    if (work <= barWeight + minStep) {
      return [{ weight: barWeight, reps: 10, label: 'Empty Bar' }];
    }
    sets.push({ weight: barWeight, reps: 10, label: 'Empty Bar' });

    const schemes = [
      { pct: 0.52, reps: 6, label: '50% Groove' },
      { pct: 0.72, reps: 3, label: '70% Acclimate' },
      { pct: 0.86, reps: 1, label: '85% Primer' }
    ];

    for (const s of schemes) {
      const raw = roundToStep(work * s.pct, minStep);
      const clamped = Math.max(barWeight + minStep, raw);
      if (clamped < work - minStep * 0.8 && !sets.some((x) => x.weight === clamped)) {
        sets.push({ weight: clamped, reps: s.reps, label: s.label });
      }
    }
  } else {
    const schemes = [
      { pct: 0.5, reps: 8, label: '50% Warm-up' },
      { pct: 0.75, reps: 4, label: '75% Primer' }
    ];
    for (const s of schemes) {
      const raw = Math.max(minStep, roundToStep(work * s.pct, minStep));
      if (raw < work && !sets.some((x) => x.weight === raw)) {
        sets.push({ weight: raw, reps: s.reps, label: s.label });
      }
    }
  }

  return sets;
}

export function formatDurationClock(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(rem).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatDateFriendly(timestampMs) {
  if (!timestampMs) return '';
  const d = new Date(timestampMs);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
