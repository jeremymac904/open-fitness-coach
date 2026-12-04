import type { EffortType, ExerciseCategory, ExperienceLevel } from './types.js';

/** RIR and RPE handling, from knowledge/training/volume-intensity-effort.md. */

export function rirToRpe(rir: number): number {
  return Math.max(0, Math.min(10, 10 - rir));
}

/** RPE 6 or lower is "4+ reps in reserve" on the resistance-training scale. */
export function rpeToRir(rpe: number): number {
  return rpe >= 6 ? 10 - rpe : 4;
}

export function describeEffort(rir: number): string {
  if (rir <= 0) return 'Absolute max, failure.';
  if (rir === 1) return 'Could maybe get one more rep.';
  if (rir === 2) return 'Hard but clearly more in the tank.';
  if (rir === 3) return 'Moderate, fast bar.';
  return 'Warm-up to light effort.';
}

const TARGET_RIR: Record<ExperienceLevel, Record<ExerciseCategory, number>> = {
  beginner: { compound: 3, isolation: 2, core: 2, conditioning: 3 },
  intermediate: { compound: 2, isolation: 1, core: 1, conditioning: 2 },
  advanced: { compound: 1, isolation: 1, core: 1, conditioning: 1 },
};

/**
 * Starting effort targets: beginners 3-4 RIR, heavy compounds 1-3 RIR and
 * rarely 0, machines and isolation 0-2 RIR, deload weeks 4+ RIR.
 */
export function effortTargetFor(
  category: ExerciseCategory,
  level: ExperienceLevel,
  opts: { deload?: boolean } = {},
): { type: EffortType; value: number } {
  if (opts.deload) return { type: 'RIR', value: 4 };
  return { type: 'RIR', value: TARGET_RIR[level][category] };
}

export interface EffortReading {
  rir?: number;
  rpe?: number;
}

/** Prefer a logged RIR; fall back to RPE converted to RIR. */
export function effortFromSet(set: EffortReading): number | undefined {
  if (set.rir !== undefined) return set.rir;
  if (set.rpe !== undefined) return rpeToRir(set.rpe);
  return undefined;
}

/** Positive means the set was easier than the target, negative means harder. */
export function effortDelta(loggedRir: number, targetRir: number): number {
  return loggedRir - targetRir;
}

export function isEffortValid(reading: EffortReading): boolean {
  if (reading.rir !== undefined && (reading.rir < 0 || reading.rir > 10)) return false;
  if (reading.rpe !== undefined && (reading.rpe < 1 || reading.rpe > 10)) return false;
  return true;
}

/** Explain RIR the first time it is used. */
export function explainEffort(): string {
  return [
    'RIR (reps in reserve) is how many more good reps you could have done.',
    '0 RIR means you reached failure with nothing left; 2 RIR means you stopped with about 2 reps in the tank.',
    'RPE is the same idea on a 10-point scale: RPE 10 is failure, RPE 8 is about 2 reps in reserve.',
  ].join(' ');
}

export function calibrationHint(): string {
  return 'Most people stop too early at first. To calibrate, take one set to technical failure on a safe machine (leg press, cable row, leg extension) once, so you know what 0 RIR feels like, then back off to your target.';
}
