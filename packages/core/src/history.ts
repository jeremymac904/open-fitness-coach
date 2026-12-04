import { addDays } from './dates.js';
import { effortFromSet } from './effort.js';
import { estimate1RM, isE1RMReliable } from './progression.js';
import { buildLogDateMap, resolveSetDate } from './setDate.js';
import { convertLoad } from './units.js';
import type { ExerciseFatigueHistory, SetLog, WeightUnit, WorkoutLog } from './types.js';

/** History and progress: per-exercise series, personal bests, trends and last performance. */

export interface ExerciseSessionPoint {
  date: string;
  workoutLogId: string;
  topLoad: number;
  unit: WeightUnit;
  repsAtTopLoad: number;
  totalReps: number;
  workingSets: number;
  avgRir?: number;
  e1RM: number;
  e1RMReliable: boolean;
  volumeLoad: number;
  painMax?: number;
}

export interface PersonalBests {
  heaviestLoad?: number;
  bestE1RM?: number;
  bestE1RMDate?: string;
  mostReps?: number;
}

export interface TrendDelta {
  sessions: number;
  loadChange: number;
  repChange: number;
  e1rmChangePct: number;
}

export interface LastPerformance {
  date: string;
  unit: WeightUnit;
  sets: { load: number; reps: number; rir?: number }[];
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

interface SessionGroup {
  date: string;
  workoutLogId: string;
  sets: SetLog[];
}

function groupWorkingSets(
  setLogs: SetLog[],
  workoutLogs: WorkoutLog[],
  exerciseId: string,
): SessionGroup[] {
  const logDates = buildLogDateMap(workoutLogs);
  const groups = new Map<string, SessionGroup>();
  for (const set of setLogs) {
    if (set.exerciseId !== exerciseId) continue;
    if (set.type !== 'working' || !set.completed) continue;
    const date = resolveSetDate(set, logDates);
    if (!date) continue;
    const existing = groups.get(set.workoutLogId);
    if (existing) {
      existing.sets.push(set);
    } else {
      groups.set(set.workoutLogId, { date, workoutLogId: set.workoutLogId, sets: [set] });
    }
  }
  const list = [...groups.values()];
  for (const group of list) {
    group.sets.sort((a, b) => a.setIndex - b.setIndex);
  }
  list.sort((a, b) => a.date.localeCompare(b.date));
  return list;
}

export function exerciseSeries(
  setLogs: SetLog[],
  workoutLogs: WorkoutLog[],
  exerciseId: string,
  unit: WeightUnit,
  opts: { isTimed?: boolean } = {},
): ExerciseSessionPoint[] {
  return groupWorkingSets(setLogs, workoutLogs, exerciseId).map((group) => {
    const converted = group.sets.map((set) => ({
      load: convertLoad(set.load, set.unit, unit),
      reps: set.reps,
      rir: effortFromSet(set),
      pain: set.pain0to10,
    }));
    const topLoad = Math.max(...converted.map((c) => c.load));
    const atTop = converted.filter((c) => c.load === topLoad);
    const rirs = converted.map((c) => c.rir).filter((r): r is number => r !== undefined);
    const pains = converted.map((c) => c.pain).filter((p): p is number => p !== undefined);

    let e1RM = 0;
    let e1RMReliable = false;
    if (!opts.isTimed) {
      let bestReps = 0;
      for (const set of converted) {
        const estimate = estimate1RM(set.load, set.reps);
        if (estimate > e1RM) {
          e1RM = estimate;
          bestReps = set.reps;
        }
      }
      e1RMReliable = isE1RMReliable(bestReps);
    }

    return {
      date: group.date,
      workoutLogId: group.workoutLogId,
      topLoad: round2(topLoad),
      unit,
      repsAtTopLoad: Math.max(...atTop.map((c) => c.reps)),
      totalReps: converted.reduce((sum, c) => sum + c.reps, 0),
      workingSets: converted.length,
      avgRir:
        rirs.length > 0 ? round2(rirs.reduce((sum, r) => sum + r, 0) / rirs.length) : undefined,
      e1RM: round2(e1RM),
      e1RMReliable,
      volumeLoad: round2(converted.reduce((sum, c) => sum + c.load * c.reps, 0)),
      painMax: pains.length > 0 ? Math.max(...pains) : undefined,
    };
  });
}

export function personalBests(points: ExerciseSessionPoint[]): PersonalBests {
  if (points.length === 0) return {};
  let heaviestLoad = 0;
  let bestE1RM = 0;
  let bestE1RMDate: string | undefined;
  let mostReps = 0;
  for (const point of points) {
    if (point.topLoad > heaviestLoad) heaviestLoad = point.topLoad;
    if (point.e1RM > bestE1RM) {
      bestE1RM = point.e1RM;
      bestE1RMDate = point.date;
    }
    if (point.totalReps > mostReps) mostReps = point.totalReps;
  }
  return { heaviestLoad, bestE1RM, bestE1RMDate, mostReps };
}

/**
 * A personal best is a new heaviest load, or an estimated 1RM at least 3% higher
 * than anything before. The 1RM is an estimate, so small changes are noise.
 */
export function isPersonalBest(
  point: ExerciseSessionPoint,
  previous: ExerciseSessionPoint[],
): boolean {
  if (previous.length === 0) return true;
  const previousLoad = Math.max(...previous.map((p) => p.topLoad));
  const previousE1RM = Math.max(...previous.map((p) => p.e1RM));
  return point.topLoad > previousLoad || (point.e1RM > 0 && point.e1RM > previousE1RM * 1.03);
}

export function trendDelta(
  points: ExerciseSessionPoint[],
  weeks: number,
  today: string,
): TrendDelta | null {
  const from = addDays(today, -7 * weeks);
  const window = points.filter((point) => point.date >= from && point.date <= today);
  if (window.length < 2) return null;
  const first = window[0]!;
  const last = window.at(-1)!;
  return {
    sessions: window.length,
    loadChange: round2(last.topLoad - first.topLoad),
    repChange: last.repsAtTopLoad - first.repsAtTopLoad,
    e1rmChangePct: first.e1RM > 0 ? round2(((last.e1RM - first.e1RM) / first.e1RM) * 100) : 0,
  };
}

export function lastPerformance(
  setLogs: SetLog[],
  workoutLogs: WorkoutLog[],
  exerciseId: string,
  unit: WeightUnit,
): LastPerformance | undefined {
  const groups = groupWorkingSets(setLogs, workoutLogs, exerciseId);
  const last = groups.at(-1);
  if (!last) return undefined;
  return {
    date: last.date,
    unit,
    sets: last.sets.map((set) => ({
      load: round2(convertLoad(set.load, set.unit, unit)),
      reps: set.reps,
      rir: effortFromSet(set),
    })),
  };
}

/** Reshape logs into the per-exercise session history the fatigue rules expect. */
export function buildFatigueHistories(
  setLogs: SetLog[],
  workoutLogs: WorkoutLog[],
  unit: WeightUnit,
): ExerciseFatigueHistory[] {
  const byExercise = new Map<string, SetLog[]>();
  for (const set of setLogs) {
    if (set.type !== 'working' || !set.completed) continue;
    const existing = byExercise.get(set.exerciseId);
    if (existing) existing.push(set);
    else byExercise.set(set.exerciseId, [set]);
  }

  const histories: ExerciseFatigueHistory[] = [];
  for (const [exerciseId, sets] of byExercise) {
    const groups = groupWorkingSets(sets, workoutLogs, exerciseId);
    if (groups.length === 0) continue;
    histories.push({
      exerciseId,
      sessions: groups.map((group) => {
        const converted = group.sets.map((set) => ({
          load: convertLoad(set.load, set.unit, unit),
          reps: set.reps,
          rir: effortFromSet(set),
          pain: set.pain0to10 ?? 0,
        }));
        const rirs = converted.map((c) => c.rir).filter((r): r is number => r !== undefined);
        return {
          date: group.date,
          load: round2(Math.max(...converted.map((c) => c.load))),
          reps: converted.map((c) => c.reps),
          avgRir:
            rirs.length > 0 ? round2(rirs.reduce((sum, r) => sum + r, 0) / rirs.length) : undefined,
          painMax: Math.max(...converted.map((c) => c.pain)),
          unit,
        };
      }),
    });
  }
  return histories;
}
