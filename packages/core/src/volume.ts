import { addDays, isoWeekStart, weekEnd } from './dates.js';
import { buildLogDateMap, resolveSetDate } from './setDate.js';
import type { Exercise, ExperienceLevel, Muscle, SetLog, WorkoutLog } from './types.js';

/**
 * Weekly volume from knowledge/training/volume-intensity-effort.md: hard sets per
 * muscle group per week. Only completed working sets count, so warm-up sets are
 * never included.
 */

export interface MuscleVolume {
  muscle: Muscle;
  directSets: number;
  indirectSets: number;
  weightedSets: number;
}

export interface WeeklyVolume {
  weekStart: string;
  weekEnd: string;
  byMuscle: MuscleVolume[];
  totalWorkingSets: number;
  unknownExerciseIds: string[];
  undatedSets: number;
}

export interface VolumeOptions {
  workoutLogs?: WorkoutLog[];
}

const INDIRECT_WEIGHT = 0.5;

function toExerciseMap(exercises: Map<string, Exercise> | Exercise[]): Map<string, Exercise> {
  return exercises instanceof Map ? exercises : new Map(exercises.map((e) => [e.id, e]));
}

export function weeklyVolume(
  setLogs: SetLog[],
  exercises: Map<string, Exercise> | Exercise[],
  weekStart: string,
  opts: VolumeOptions = {},
): WeeklyVolume {
  const map = toExerciseMap(exercises);
  const logDates = buildLogDateMap(opts.workoutLogs ?? []);
  const end = weekEnd(weekStart);
  const byMuscle = new Map<Muscle, MuscleVolume>();
  const unknown = new Set<string>();
  let totalWorkingSets = 0;
  let undatedSets = 0;

  const bump = (muscle: Muscle, kind: 'direct' | 'indirect'): void => {
    const entry = byMuscle.get(muscle) ?? {
      muscle,
      directSets: 0,
      indirectSets: 0,
      weightedSets: 0,
    };
    if (kind === 'direct') entry.directSets += 1;
    else entry.indirectSets += 1;
    byMuscle.set(muscle, entry);
  };

  for (const set of setLogs) {
    if (set.type !== 'working' || !set.completed) continue;
    const date = resolveSetDate(set, logDates);
    if (!date) {
      undatedSets += 1;
      continue;
    }
    if (date < weekStart || date > end) continue;
    const exercise = map.get(set.exerciseId);
    if (!exercise) {
      unknown.add(set.exerciseId);
      continue;
    }
    totalWorkingSets += 1;
    for (const muscle of exercise.primaryMuscles) bump(muscle, 'direct');
    for (const muscle of exercise.secondaryMuscles) bump(muscle, 'indirect');
  }

  const list = [...byMuscle.values()].map((entry) => ({
    ...entry,
    weightedSets: entry.directSets + entry.indirectSets * INDIRECT_WEIGHT,
  }));
  list.sort((a, b) => b.weightedSets - a.weightedSets);

  return {
    weekStart,
    weekEnd: end,
    byMuscle: list,
    totalWorkingSets,
    unknownExerciseIds: [...unknown].sort(),
    undatedSets,
  };
}

/** One entry per week, oldest first, with empty weeks filled in. */
export function volumeTrend(
  setLogs: SetLog[],
  exercises: Map<string, Exercise> | Exercise[],
  weeks: number,
  today: string,
  opts: VolumeOptions = {},
): WeeklyVolume[] {
  const lastStart = isoWeekStart(today);
  const trend: WeeklyVolume[] = [];
  for (let i = weeks - 1; i >= 0; i -= 1) {
    trend.push(weeklyVolume(setLogs, exercises, addDays(lastStart, -7 * i), opts));
  }
  return trend;
}

/** Starting hard sets per muscle per week, from the knowledge base table. */
export function volumeLandmarks(level: ExperienceLevel): { min: number; max: number } {
  if (level === 'beginner') return { min: 6, max: 10 };
  if (level === 'intermediate') return { min: 10, max: 16 };
  return { min: 12, max: 20 };
}

export type VolumeStatus = 'below' | 'within' | 'above';

export function volumeStatus(weightedSets: number, level: ExperienceLevel): VolumeStatus {
  const { min, max } = volumeLandmarks(level);
  if (weightedSets < min) return 'below';
  if (weightedSets <= max) return 'within';
  return 'above';
}

export function volumeGuidance(status: VolumeStatus, level: ExperienceLevel): string {
  const { min, max } = volumeLandmarks(level);
  if (status === 'below') {
    return `Below the starting range for a ${level} (${min}-${max} hard sets per muscle per week). Start at the low end and add a set only when performance is rising and recovery is good.`;
  }
  if (status === 'above') {
    return `Above the starting range for a ${level} (${min}-${max} hard sets per muscle per week). More is not automatically better: cut volume when performance falls for 2+ sessions or recovery is poor.`;
  }
  return `Inside the starting range for a ${level} (${min}-${max} hard sets per muscle per week). Keep it here while progress continues.`;
}
