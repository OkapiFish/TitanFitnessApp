import { parseInputToKg, formatWeightValue, roundToStep } from '../utils/calculators.js';

/**
 * Returns the minimum load jump (in display units: kg or lb) for an exercise's equipment
 * based on the user's active Gym Profile.
 */
export function getEquipmentIncrement(equipment, unit, gymProfile) {
  const isLb = unit === 'lb';
  if (equipment === 'barbell') {
    const plates = (isLb
      ? (gymProfile?.platesLb ?? [45, 35, 25, 10, 5, 2.5])
      : (gymProfile?.platesKg ?? [25, 20, 15, 10, 5, 2.5, 1.25])
    ).slice().sort((a, b) => a - b);
    const smallestPlate = plates[0] || (isLb ? 2.5 : 1.25);
    return smallestPlate * 2; // Both sides of the bar
  }
  if (equipment === 'dumbbell') {
    return isLb
      ? (gymProfile?.dumbbellStepLb ?? 5)
      : (gymProfile?.dumbbellStepKg ?? 2);
  }
  if (equipment === 'cable') {
    return isLb
      ? (gymProfile?.cableStepLb ?? 5)
      : (gymProfile?.cableStepKg ?? 2.5);
  }
  if (equipment === 'machine') {
    return isLb
      ? (gymProfile?.machineStepLb ?? 10)
      : (gymProfile?.machineStepKg ?? 5);
  }
  // Bodyweight (weighted belt/vest jumps)
  return isLb ? 5 : 2.5;
}

/**
 * Computes Mesocycle phase label & target RIR from activeMesocycle settings.
 */
export function getMesocycleContext(mesocycle) {
  const m = mesocycle || { name: '5-Day Strength & Growth', week: 1, totalWeeks: 6, targetRir: 1, isDeload: false };
  const isDeload = Boolean(m.isDeload);
  if (isDeload) {
    return {
      ...m,
      isDeload: true,
      phaseLabel: 'Deload & Recovery',
      effectiveTargetRir: 3,
      setMultiplier: 0.65
    };
  }
  const week = Number(m.week) || 1;
  const total = Number(m.totalWeeks) || 6;
  let phaseLabel = 'Hypertrophy Accumulation';
  let effectiveTargetRir = m.targetRir ?? 1;

  if (week === 1) {
    phaseLabel = 'Week 1 · Baseline Groove';
    effectiveTargetRir = Math.max(1, (m.targetRir ?? 1) + 1); // Slightly conservative in W1
  } else if (week >= total - 1) {
    phaseLabel = 'Peak Intensification';
    effectiveTargetRir = 0; // Push 0–1 RIR hard before deload
  } else {
    phaseLabel = 'Progressive Overload';
    effectiveTargetRir = m.targetRir ?? 1;
  }

  return {
    ...m,
    isDeload: false,
    phaseLabel,
    effectiveTargetRir,
    setMultiplier: 1
  };
}

/**
 * Assisted Logbook (4B) RIR-Modulated Double-Progression Engine.
 *
 * Rules:
 * 1. Deload active -> ~85% load, ~65% working sets (min 2), smooth reps @ 3 RIR.
 * 2. All previous working sets >= maxRep (and avg RIR not desperate failure collapse) ->
 *    Add 1 gym increment (+delta) and reset target reps to minRep!
 * 3. Reserve surplus (avg logged RIR >= effectiveTargetRir + 2) -> +2 reps (capped at maxRep).
 * 4. Standard double progression -> hold load, +1 rep on sets below maxRep (keep maxRep on sets already at cap).
 * 5. Under-target across >= 2 sets (reps < minRep) -> -5% micro-reset to rebuild momentum.
 */
export function computeExerciseProgression({
  previousWorkingSets = [],
  targetSetCount = 3,
  repRange = [8, 12],
  equipment = 'barbell',
  isAssisted = false,
  unit = 'kg',
  gymProfile = null,
  mesocycle = null
}) {
  const [minRep, maxRep] = repRange.length === 2 ? repRange : [8, 12];
  const meso = getMesocycleContext(mesocycle);
  const stepDisplay = getEquipmentIncrement(equipment, unit, gymProfile);

  const validPrev = previousWorkingSets.filter((s) => s.reps > 0);
  const plannedSets = meso.isDeload
    ? Math.max(2, Math.round(targetSetCount * meso.setMultiplier))
    : targetSetCount;

  // No prior history -> clean baseline guidance
  if (validPrev.length === 0) {
    return {
      mode: 'baseline',
      badgeType: 'neutral',
      headline: `🎯 Set Baseline · Aim ${minRep}–${maxRep} reps @ ${meso.effectiveTargetRir} RIR`,
      detail: isAssisted
        ? `Hit ${maxRep} reps across all ${plannedSets} sets to drop assistance by -${stepDisplay} ${unit}.`
        : `Hit ${maxRep} reps across all ${plannedSets} sets to unlock automatic +${stepDisplay} ${unit} jump.`,
      recommendedSets: Array.from({ length: plannedSets }, () => ({
        weightKg: null,
        reps: minRep,
        targetRir: meso.effectiveTargetRir
      }))
    };
  }

  const refWeightKg = validPrev[0].weightKg ?? 0;
  const refDisplay = Number(formatWeightValue(refWeightKg, unit)) || 0;

  // 1. Deload Week Prescription
  if (meso.isDeload) {
    let deloadDisplay = 0;
    if (isAssisted) {
      // More counterweight = easier deload on assisted machines
      deloadDisplay = refDisplay + stepDisplay * 2;
    } else {
      const rawDeload = refDisplay > 0 ? roundToStep(refDisplay * 0.85, stepDisplay) : 0;
      const barMin = equipment === 'barbell'
        ? (unit === 'lb' ? (gymProfile?.barWeightLb ?? 45) : (gymProfile?.barWeightKg ?? 20))
        : 0;
      deloadDisplay = refDisplay > 0 ? Math.max(barMin, rawDeload) : 0;
    }
    const deloadKg = parseInputToKg(deloadDisplay, unit);
    const deloadReps = Math.max(minRep, Math.min(maxRep - 1, validPrev[0].reps || minRep));

    return {
      mode: 'deload',
      badgeType: 'cyan',
      headline: isAssisted
        ? `🧘 Deload Week · ${deloadDisplay} ${unit} assist × ${deloadReps} (${plannedSets} crisp sets)`
        : `🧘 Deload Week · ${deloadDisplay} ${unit} × ${deloadReps} (${plannedSets} crisp sets @ 3 RIR)`,
      detail: isAssisted
        ? 'Extra assistance & reduced set volume to shed fatigue while keeping form sharp.'
        : '85% load & reduced set volume to shed fatigue while preserving neural strength.',
      recommendedSets: Array.from({ length: plannedSets }, () => ({
        weightKg: deloadKg,
        reps: deloadReps,
        targetRir: 3
      }))
    };
  }

  // Analyze previous working sets
  const allHitMax = validPrev.length >= Math.min(2, targetSetCount)
    && validPrev.every((s) => s.reps >= maxRep);
  const setsUnderMin = validPrev.filter((s) => s.reps < minRep).length;

  const rirLogged = validPrev.filter((s) => s.rir !== null && s.rir !== undefined);
  const avgRir = rirLogged.length > 0
    ? rirLogged.reduce((acc, s) => acc + Number(s.rir), 0) / rirLogged.length
    : null;

  // 2. Top of Rep Range Owned Across All Sets -> HARDER LOAD!
  if (allHitMax) {
    if (isAssisted && refDisplay > 0) {
      const nextDisplay = Math.max(0, Number((refDisplay - stepDisplay).toFixed(2)));
      const nextKg = parseInputToKg(nextDisplay, unit);
      return {
        mode: 'weight_up',
        badgeType: 'volt',
        headline: nextDisplay === 0
          ? `🏆 Bodyweight Unlocked! → 0 ${unit} assist × ${minRep}`
          : `🚀 -${stepDisplay} ${unit} Assistance → ${nextDisplay} ${unit} × ${minRep}`,
        detail: `Crushed ${maxRep}+ reps on all ${validPrev.length} sets last session. Drop counterweight to make it harder!`,
        recommendedSets: Array.from({ length: plannedSets }, () => ({
          weightKg: nextKg,
          reps: minRep,
          targetRir: meso.effectiveTargetRir
        }))
      };
    }

    const nextDisplay = refDisplay + stepDisplay;
    const nextKg = parseInputToKg(nextDisplay, unit);
    return {
      mode: 'weight_up',
      badgeType: 'volt',
      headline: `🚀 +${stepDisplay} ${unit} Load Jump → ${nextDisplay} ${unit} × ${minRep}`,
      detail: `Crushed ${maxRep}+ reps on all ${validPrev.length} sets last session. Time to add weight!`,
      recommendedSets: Array.from({ length: plannedSets }, () => ({
        weightKg: nextKg,
        reps: minRep,
        targetRir: meso.effectiveTargetRir
      }))
    };
  }

  // 3. Under minimum target reps across >= 2 sets -> Micro-reset
  if (setsUnderMin >= 2 && (isAssisted || refDisplay > stepDisplay)) {
    let finalDisplay;
    if (isAssisted) {
      finalDisplay = Number((refDisplay + stepDisplay).toFixed(2));
    } else {
      const resetDisplay = Math.max(stepDisplay, roundToStep(refDisplay * 0.95, stepDisplay));
      finalDisplay = resetDisplay === refDisplay ? Math.max(0, refDisplay - stepDisplay) : resetDisplay;
    }
    const resetKg = parseInputToKg(finalDisplay, unit);
    return {
      mode: 'reset',
      badgeType: 'amber',
      headline: isAssisted
        ? `🔄 Smart Reset → ${finalDisplay} ${unit} assist × ${minRep + 1}`
        : `🔄 Smart Reset → ${finalDisplay} ${unit} × ${minRep + 1}`,
      detail: isAssisted
        ? `Fell below ${minRep} reps on ${setsUnderMin} sets. Added +${stepDisplay} ${unit} assistance to rebuild clean reps.`
        : `Fell below ${minRep} reps on ${setsUnderMin} sets last time. Slight drop to rebuild clean volume.`,
      recommendedSets: Array.from({ length: plannedSets }, () => ({
        weightKg: resetKg,
        reps: Math.min(maxRep, minRep + 1),
        targetRir: meso.effectiveTargetRir
      }))
    };
  }

  // 4. Reserve Surplus (logged RIR was super easy, e.g. >= target + 2) -> +2 reps
  const repBump = avgRir !== null && avgRir >= meso.effectiveTargetRir + 2 ? 2 : 1;

  // Check if previous session ended in a true 0-RIR grinder on early sets
  const earlyFailure = rirLogged.length > 0 && Number(validPrev[0]?.rir) === 0 && validPrev[0]?.reps < maxRep;
  if (earlyFailure) {
    return {
      mode: 'consolidate',
      badgeType: 'amber',
      headline: `🛡️ Consolidate ${refDisplay} ${unit} · Match reps with cleaner control`,
      detail: 'Set 1 hit 0 RIR last session. Own the same reps smoother before pushing further.',
      recommendedSets: Array.from({ length: plannedSets }, (_, i) => {
        const prev = validPrev[i] || validPrev[validPrev.length - 1];
        return {
          weightKg: prev.weightKg,
          reps: Math.max(minRep, prev.reps),
          targetRir: meso.effectiveTargetRir
        };
      })
    };
  }

  // 5. Standard Double Progression (+1 or +2 reps per set up to maxRep)
  const recommendedSets = Array.from({ length: plannedSets }, (_, i) => {
    const prev = validPrev[i] || validPrev[validPrev.length - 1];
    const nextReps = Math.min(maxRep, Math.max(minRep, (prev.reps || minRep) + repBump));
    return {
      weightKg: prev.weightKg,
      reps: nextReps,
      targetRir: meso.effectiveTargetRir
    };
  });

  const sampleTargetReps = recommendedSets.map((s) => s.reps).join('/');
  return {
    mode: 'rep_up',
    badgeType: 'cyan',
    headline: isAssisted
      ? `📈 Target ${refDisplay} ${unit} assist × ${sampleTargetReps} reps`
      : `📈 Target ${refDisplay} ${unit} × ${sampleTargetReps} reps`,
    detail: repBump === 2
      ? `Had ${avgRir.toFixed(1)} avg RIR in reserve—pushing +2 reps toward ${maxRep}-rep cap.`
      : isAssisted
        ? `Add +1 rep per set. Hit ${maxRep} across all sets to drop assistance by -${stepDisplay} ${unit}!`
        : `Add +1 rep per set. Hit ${maxRep} across all sets to unlock +${stepDisplay} ${unit}!`,
    recommendedSets
  };
}
