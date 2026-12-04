import { diffDays } from './dates.js';
import { effortDelta, effortFromSet, rpeToRir } from './effort.js';
import { buildLogDateMap, resolveSetDate } from './setDate.js';
import {
  convertLoad,
  defaultIncrement,
  incrementOptions,
  roundToIncrement,
  type IncrementKind,
} from './units.js';
import type {
  Exercise,
  ExerciseCategory,
  ExperienceLevel,
  PlannedExercise,
  SetLog,
  WeightUnit,
  WorkoutLog,
} from './types.js';

/**
 * Load suggestions from knowledge/training/progression.md.
 *
 * The default is double progression: add reps with the same load, and when every
 * working set hits the top of the range at the target effort, add the smallest
 * practical jump and drop back to the bottom of the range. Every suggestion
 * carries its reasons so the person can see why.
 */

export type ProgressionAction =
  | 'calibrate'
  | 'hold_add_reps'
  | 'add_load'
  | 'reduce_load'
  | 'hold_effort'
  | 'deload'
  | 'restart_after_layoff'
  | 'substitute_for_pain';

export interface WarmupSet {
  load: number;
  reps: number;
  note: string;
}

export interface WarmupOptions {
  kind: IncrementKind;
  isFirstExercise: boolean;
  category: ExerciseCategory;
  isTimed?: boolean;
}

export interface LoadSuggestion {
  exerciseId: string;
  action: ProgressionAction;
  recommendedLoad?: number;
  unit: WeightUnit;
  sets: number;
  repTarget: { min: number; max: number };
  effortTarget: { type: 'RIR' | 'RPE'; value: number };
  restSec: number;
  warmup: WarmupSet[];
  reasons: string[];
  flags: {
    pain: boolean;
    deload: boolean;
    layoff: boolean;
    calibration: boolean;
    stall: boolean;
    effortTooEasy: boolean;
    effortTooHard: boolean;
    variationChanged: boolean;
  };
  lastPerformance?: {
    date: string;
    unit: WeightUnit;
    sets: { load: number; reps: number; rir?: number }[];
  };
  confidence: 'none' | 'low' | 'medium' | 'high';
  estimated1RM?: number;
}

export interface SuggestLoadInput {
  planned: PlannedExercise;
  exercise: Exercise;
  /** All sets for this exercise, newest last or in any order. */
  history: SetLog[];
  workoutLogs?: WorkoutLog[];
  unit: WeightUnit;
  level: ExperienceLevel;
  today: string;
  deload?: { active: boolean; type: 'volume' | 'intensity' | 'rest' };
}

/** Pain at or above this level means stop the movement and offer a substitution. */
export const PAIN_STOP_THRESHOLD = 4;
/** Days away from an exercise before we treat it as a layoff. */
export const LAYOFF_DAYS = 14;

const DELOAD_VOLUME_SETS = 0.6;
const DELOAD_INTENSITY_LOAD = 0.85;
const DELOAD_EFFORT_RIR = 4;
const REDUCE_LOAD = 0.9;
const RESTART_SETS = 0.7;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Epley estimate, the same formula the spreadsheet template documents. */
export function estimate1RM(load: number, reps: number): number {
  return load * (1 + reps / 30);
}

/** The estimate is not reliable above about 10 reps. */
export function isE1RMReliable(reps: number): boolean {
  return reps >= 1 && reps <= 10;
}

function restartFactor(gapDays: number): number {
  if (gapDays >= 56) return 0.5;
  if (gapDays >= 28) return 0.6;
  return 0.7;
}

/**
 * Ramp-up sets from knowledge/training/programming-principles.md: about 50%, 70%
 * and 85% of the working weight on the first heavy lift, fewer on later
 * exercises. Warm-up sets are never counted as working sets.
 */
export function warmupFor(workingLoad: number, unit: WeightUnit, opts: WarmupOptions): WarmupSet[] {
  if (opts.isTimed || opts.category === 'core' || opts.category === 'conditioning') return [];
  if (!(workingLoad > 0)) return [];

  const step = defaultIncrement(unit, opts.kind);
  const plan =
    opts.category === 'isolation'
      ? [{ pct: 0.5, reps: 10 }]
      : opts.isFirstExercise
        ? [
            { pct: 0.5, reps: 8 },
            { pct: 0.7, reps: 5 },
            { pct: 0.85, reps: 3 },
          ]
        : [
            { pct: 0.6, reps: 8 },
            { pct: 0.8, reps: 5 },
          ];

  const warmups: WarmupSet[] = [];
  for (const ramp of plan) {
    const load = roundToIncrement(workingLoad * ramp.pct, unit, opts.kind, { step, mode: 'down' });
    if (load <= 0 || load >= workingLoad) continue;
    warmups.push({
      load,
      reps: ramp.reps,
      note: `About ${Math.round(ramp.pct * 100)}% of the working weight. Warm-up sets do not count as working sets.`,
    });
  }
  return warmups;
}

interface SessionSummary {
  date?: string;
  workoutLogId: string;
  sets: {
    load: number;
    reps: number;
    rir?: number;
    pain: number;
    variationNote?: string;
    setIndex: number;
  }[];
  load: number;
  avgRir?: number;
  painMax: number;
  variationNote?: string;
}

function summarizeSessions(
  history: SetLog[],
  exerciseId: string,
  unit: WeightUnit,
  logDates: Map<string, string>,
): SessionSummary[] {
  const groups = new Map<string, SetLog[]>();
  for (const set of history) {
    if (set.exerciseId !== exerciseId) continue;
    if (set.type !== 'working' || !set.completed) continue;
    const key = set.workoutLogId || resolveSetDate(set, logDates) || 'unknown';
    const existing = groups.get(key);
    if (existing) existing.push(set);
    else groups.set(key, [set]);
  }

  const summaries: SessionSummary[] = [];
  for (const [key, sets] of groups) {
    const ordered = [...sets].sort((a, b) => a.setIndex - b.setIndex);
    const converted = ordered.map((set) => ({
      load: convertLoad(set.load, set.unit, unit),
      reps: set.reps,
      rir: effortFromSet(set),
      pain: set.pain0to10 ?? 0,
      variationNote: set.variationNote,
      setIndex: set.setIndex,
    }));
    const rirs = converted.map((c) => c.rir).filter((r): r is number => r !== undefined);
    const date =
      resolveSetDate(ordered[0]!, logDates) ?? (/^\d{4}-\d{2}-\d{2}$/.test(key) ? key : undefined);
    summaries.push({
      date,
      workoutLogId: ordered[0]!.workoutLogId,
      sets: converted,
      load: Math.max(...converted.map((c) => c.load)),
      avgRir: rirs.length > 0 ? rirs.reduce((sum, r) => sum + r, 0) / rirs.length : undefined,
      painMax: Math.max(...converted.map((c) => c.pain)),
      variationNote: converted.find((c) => c.variationNote)?.variationNote,
    });
  }

  summaries.sort((a, b) => (a.date ?? '9999-99-99').localeCompare(b.date ?? '9999-99-99'));
  return summaries;
}

function countTrailingBelowRange(sessions: SessionSummary[], repMin: number): number {
  let count = 0;
  for (let i = sessions.length - 1; i >= 0; i -= 1) {
    const session = sessions[i]!;
    if (session.sets.some((set) => set.reps < repMin)) count += 1;
    else break;
  }
  return count;
}

function sameReps(a: SessionSummary, b: SessionSummary): boolean {
  return a.sets.map((s) => s.reps).join(',') === b.sets.map((s) => s.reps).join(',');
}

function bestE1RM(sets: { load: number; reps: number }[]): number {
  return sets.reduce((best, set) => Math.max(best, estimate1RM(set.load, set.reps)), 0);
}

export function suggestLoad(input: SuggestLoadInput): LoadSuggestion {
  const { planned, exercise, unit, today } = input;
  const kind: IncrementKind = exercise.isLowerBody ? 'lower' : 'upper';
  const logDates = buildLogDateMap(input.workoutLogs ?? []);
  const sessions = summarizeSessions(input.history, planned.exerciseId, unit, logDates);
  const last = sessions.at(-1);
  const previous = sessions.at(-2);
  const targetRir =
    planned.effortTarget.type === 'RIR'
      ? planned.effortTarget.value
      : rpeToRir(planned.effortTarget.value);

  const flags = {
    pain: false,
    deload: false,
    layoff: false,
    calibration: false,
    stall: false,
    effortTooEasy: false,
    effortTooHard: false,
    variationChanged: false,
  };

  const confidence: LoadSuggestion['confidence'] =
    sessions.length === 0
      ? 'none'
      : sessions.length === 1
        ? 'low'
        : sessions.length <= 3
          ? 'medium'
          : 'high';

  const lastPerformance = last
    ? {
        date: last.date ?? '',
        unit,
        sets: last.sets.map((set) => ({
          load: round2(set.load),
          reps: set.reps,
          rir: set.rir,
        })),
      }
    : undefined;

  const base = {
    exerciseId: planned.exerciseId,
    unit,
    repTarget: { min: planned.repMin, max: planned.repMax },
    effortTarget: planned.effortTarget,
    restSec: planned.restSec,
    flags,
    lastPerformance,
    confidence,
    estimated1RM: last ? round2(bestE1RM(last.sets)) : undefined,
  };

  const warmupOptions: WarmupOptions = {
    kind,
    isFirstExercise: planned.order === 1,
    category: exercise.category,
    isTimed: exercise.isTimed,
  };

  const variationChanged =
    Boolean(previous?.variationNote) &&
    Boolean(last?.variationNote) &&
    previous?.variationNote !== last?.variationNote;
  if (variationChanged) flags.variationChanged = true;
  const variationReason =
    variationChanged && last && previous
      ? `The last session used a different variation ("${last.variationNote}" instead of "${previous.variationNote}"), so progress comparisons are not like for like.`
      : undefined;

  if (!last) {
    flags.calibration = true;
    return {
      ...base,
      action: 'calibrate',
      sets: planned.workingSets,
      warmup: [],
      reasons: [
        'No working sets are logged for this exercise yet, so week 1 is calibration.',
        `Start at a load you can do for ${planned.repMin} reps at about ${targetRir} RIR, then use double progression from there.`,
      ],
    };
  }

  const prefixReasons = variationReason ? [variationReason] : [];

  if (last.painMax >= PAIN_STOP_THRESHOLD) {
    flags.pain = true;
    return {
      ...base,
      action: 'substitute_for_pain',
      sets: planned.workingSets,
      warmup: [],
      reasons: [
        ...prefixReasons,
        `Pain was logged at ${last.painMax}/10 on this movement. Stop the movement that provokes it instead of testing it repeatedly.`,
        'Swap to a like-for-like substitution, keep training what does not hurt, and get it checked if it persists or worsens.',
      ],
    };
  }

  if (input.deload?.active) {
    flags.deload = true;
    const type = input.deload.type;
    if (type === 'rest') {
      return {
        ...base,
        action: 'deload',
        sets: 0,
        warmup: [],
        reasons: [
          ...prefixReasons,
          'This is a rest week: light activity or complete rest, then return gradually.',
        ],
      };
    }
    const sets =
      type === 'volume'
        ? Math.max(1, Math.round(planned.workingSets * DELOAD_VOLUME_SETS))
        : planned.workingSets;
    const load =
      type === 'intensity'
        ? roundToIncrement(last.load * DELOAD_INTENSITY_LOAD, unit, kind, { mode: 'down' })
        : round2(last.load);
    return {
      ...base,
      action: 'deload',
      sets,
      recommendedLoad: load,
      effortTarget: { type: 'RIR', value: DELOAD_EFFORT_RIR },
      warmup: warmupFor(load, unit, warmupOptions),
      reasons: [
        ...prefixReasons,
        type === 'volume'
          ? `Volume deload: cut sets by about 40% (to ${sets}), keep the loads, and stay at 4+ RIR.`
          : `Intensity deload: keep the sets, lower the load by about 15% (to ${load} ${unit}), and keep the effort easy.`,
        'Return at similar loads next week and rebuild. A deload is planned recovery, not a failure.',
      ],
    };
  }

  const gapDays = last.date ? diffDays(last.date, today) : 0;
  if (gapDays >= LAYOFF_DAYS) {
    flags.layoff = true;
    const factor = restartFactor(gapDays);
    const load = roundToIncrement(last.load * factor, unit, kind, { mode: 'down' });
    const sets = Math.max(1, Math.round(planned.workingSets * RESTART_SETS));
    return {
      ...base,
      action: 'restart_after_layoff',
      sets,
      recommendedLoad: load,
      warmup: warmupFor(load, unit, warmupOptions),
      reasons: [
        ...prefixReasons,
        `It has been ${gapDays} days since this exercise was last logged.`,
        `Restart at roughly 50-70% of the old load (about ${Math.round(factor * 100)}% here) and rebuild over 2-4 weeks, watching for pain.`,
      ],
    };
  }

  if (exercise.isTimed) {
    return {
      ...base,
      action: 'hold_add_reps',
      sets: planned.workingSets,
      recommendedLoad: round2(last.load),
      warmup: [],
      reasons: [
        ...prefixReasons,
        'Timed hold: keep the same duration and add about 5 seconds when the last set still feels clean.',
      ],
    };
  }

  const allAtTop = last.sets.every((set) => set.reps >= planned.repMax);
  const allInRange = last.sets.every((set) => set.reps >= planned.repMin);
  const avgRir = last.avgRir;
  const delta = avgRir !== undefined ? effortDelta(avgRir, targetRir) : undefined;
  const consecutiveBelow = countTrailingBelowRange(sessions, planned.repMin);
  const workingSets = planned.workingSets;

  const hold = (action: ProgressionAction, reasons: string[]): LoadSuggestion => ({
    ...base,
    action,
    sets: workingSets,
    recommendedLoad: round2(last.load),
    warmup: warmupFor(last.load, unit, warmupOptions),
    reasons: [...prefixReasons, ...reasons],
  });

  const reduce = (reasons: string[]): LoadSuggestion => {
    const load = roundToIncrement(last.load * REDUCE_LOAD, unit, kind, { mode: 'down' });
    return {
      ...base,
      action: 'reduce_load',
      sets: workingSets,
      recommendedLoad: load,
      warmup: warmupFor(load, unit, warmupOptions),
      reasons: [...prefixReasons, ...reasons],
    };
  };

  if (last.painMax > 0) {
    flags.pain = true;
    return hold('hold_add_reps', [
      `Pain was logged at ${last.painMax}/10. Hold the load, check range of motion and technique, and only progress when it is pain-free.`,
    ]);
  }

  if (allAtTop && last.sets.length < planned.workingSets) {
    return hold('hold_add_reps', [
      `Every logged set hit the top of the range (${planned.repMax}), but only ${last.sets.length} of ${planned.workingSets} planned working sets were logged. Hold the load until a full session is on record.`,
    ]);
  }

  if (allAtTop) {
    const bigJump = delta !== undefined && delta >= 2;
    const jump = bigJump ? incrementOptions(unit, kind).max : defaultIncrement(unit, kind);
    if (bigJump) flags.effortTooEasy = true;
    const load = roundToIncrement(last.load + jump, unit, kind, { step: jump });
    return {
      ...base,
      action: 'add_load',
      sets: workingSets,
      recommendedLoad: load,
      warmup: warmupFor(load, unit, warmupOptions),
      reasons: [
        ...prefixReasons,
        `Every working set hit the top of the range (${planned.repMax} reps) at the target effort.`,
        bigJump
          ? `The sets were easier than the target effort (${avgRir} RIR against a ${targetRir} target), so take the larger jump: ${jump} ${unit}.`
          : `Add the smallest practical jump (${jump} ${unit}) and drop back to the bottom of the range.`,
      ],
    };
  }

  if (!allInRange) {
    if (delta !== undefined && delta <= -2) {
      flags.effortTooHard = true;
      const load = roundToIncrement(last.load * REDUCE_LOAD, unit, kind, { mode: 'down' });
      return reduce([
        `Reps fell below the bottom of the range (${planned.repMin}) and the sets were harder than the target effort (${avgRir} RIR against ${targetRir}).`,
        `Reduce the load by about 10% to ${load} ${unit} and rebuild with clean reps.`,
      ]);
    }
    if (consecutiveBelow >= 2) {
      flags.stall = true;
      const load = roundToIncrement(last.load * REDUCE_LOAD, unit, kind, { mode: 'down' });
      return reduce([
        `Reps have been below the range for ${consecutiveBelow} sessions in a row.`,
        'Check in this order before changing the program: data quality, recovery, effort, volume, technique and range of motion, exercise fit, then time.',
        `Reduce the load by about 10% to ${load} ${unit} and re-evaluate in 2-3 weeks.`,
      ]);
    }
    return hold('hold_add_reps', [
      `Some sets were below the bottom of the range (${planned.repMin} reps). Hold the load and bring every set into the range before adding weight.`,
    ]);
  }

  if (avgRir !== undefined && avgRir <= 0) {
    return hold('hold_effort', [
      `The sets reached failure before the top of the range. Keep the load and stop at the target RIR (${targetRir}); if it keeps happening, reduce the load by about 5-10%.`,
    ]);
  }

  const reasons = [
    `Keep the load and add reps: aim for one more rep on each set, then add weight when every set reaches ${planned.repMax}.`,
  ];
  if (
    previous &&
    previous.load === last.load &&
    sameReps(previous, last) &&
    avgRir !== undefined &&
    previous.avgRir !== undefined &&
    avgRir > previous.avgRir
  ) {
    reasons.push('Same work at lower effort than last time: that is progress too.');
  }
  return hold('hold_add_reps', reasons);
}
