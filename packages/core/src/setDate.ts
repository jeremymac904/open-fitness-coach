import type { SetLog, WorkoutLog } from './types.js';

/**
 * Set logs do not carry their own date: the date lives on the workout log.
 * Imported CSV rows may also arrive without a timestamp, so we resolve the date
 * from the workout log first and fall back to the set's completion timestamp.
 */
export function buildLogDateMap(workoutLogs: WorkoutLog[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const log of workoutLogs) {
    map.set(log.id, log.date);
  }
  return map;
}

export function resolveSetDate(set: SetLog, logDates: Map<string, string>): string | undefined {
  const fromLog = logDates.get(set.workoutLogId);
  if (fromLog) return fromLog;
  if (set.completedAt && set.completedAt.length >= 10) return set.completedAt.slice(0, 10);
  return undefined;
}
