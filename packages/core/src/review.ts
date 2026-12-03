import { addDays } from './dates.js';
import { effortTargetFor } from './effort.js';
import { assessFatigue, type FatigueAssessment } from './fatigue.js';
import { buildFatigueHistories, exerciseSeries } from './history.js';
import { suggestLoad, type LoadSuggestion } from './progression.js';
import { formatLoad } from './units.js';
import type {
  BodyLog,
  CheckIn,
  Exercise,
  PlannedExercise,
  Profile,
  Program,
  SetLog,
  WeightUnit,
  WorkoutLog,
} from './types.js';

/**
 * Rule-based weekly review in the fixed order from
 * knowledge/training/progression.md: What improved > What stalled > Recovery >
 * Adjustments > Next target. It only reports what the logs contain; when data is
 * missing it says so instead of guessing.
 */

export const REVIEW_SECTION_TITLES = [
  'What improved',
  'What stalled',
  'Recovery',
  'Adjustments',
  'Next target',
] as const;

export interface ReviewSection {
  title: string;
  items: string[];
}

export interface Review {
  date: string;
  sections: ReviewSection[];
  improved: string[];
  stalled: string[];
  recovery: string[];
  adjustments: string[];
  nextTarget: string[];
  dataGaps: string[];
  markdown: string;
  sessionsCompleted: number;
  sessionsPlanned?: number;
}

export interface ReviewInput {
  today: string;
  profile: Profile;
  program?: Program;
  exercises: Map<string, Exercise> | Exercise[];
  workoutLogs: WorkoutLog[];
  setLogs: SetLog[];
  checkIns: CheckIn[];
  bodyLogs?: BodyLog[];
  unit: WeightUnit;
  fatigue?: FatigueAssessment;
}

const WINDOW_WEEKS = 4;

function toExerciseMap(exercises: Map<string, Exercise> | Exercise[]): Map<string, Exercise> {
  return exercises instanceof Map ? exercises : new Map(exercises.map((e) => [e.id, e]));
}

function plannedFor(
  exercise: Exercise,
  program: Program | undefined,
  order: number,
  profile: Profile,
): PlannedExercise {
  const fromProgram = program?.sessions
    .flatMap((session) => session.exercises)
    .find((planned) => planned.exerciseId === exercise.id);
  if (fromProgram) return fromProgram;
  return {
    exerciseId: exercise.id,
    order,
    workingSets: 3,
    repMin: exercise.defaultRepRange.min,
    repMax: exercise.defaultRepRange.max,
    effortTarget: effortTargetFor(exercise.category, profile.experience),
    restSec: exercise.defaultRestSec,
    cues: exercise.cues.execution,
    substitutions: exercise.substitutions,
    progressionRule: 'Double progression: top of range on all sets, then add weight.',
  };
}

function average(values: (number | undefined)[]): number | undefined {
  const present = values.filter((value): value is number => value !== undefined);
  if (present.length === 0) return undefined;
  return present.reduce((sum, value) => sum + value, 0) / present.length;
}

function capitalize(text: string): string {
  return text.length === 0 ? text : text[0]!.toUpperCase() + text.slice(1);
}

function adjustmentFor(name: string, suggestion: LoadSuggestion, unit: WeightUnit): string {
  switch (suggestion.action) {
    case 'add_load':
      return `Add load on ${name}: ${formatLoad(suggestion.recommendedLoad ?? 0, unit)} for ${suggestion.repTarget.min}-${suggestion.repTarget.max} reps.`;
    case 'hold_add_reps':
      return `Hold ${formatLoad(suggestion.recommendedLoad ?? 0, unit)} on ${name} and add reps.`;
    case 'reduce_load':
      return `Reduce ${name} to ${formatLoad(suggestion.recommendedLoad ?? 0, unit)} and rebuild.`;
    case 'hold_effort':
      return `Keep ${formatLoad(suggestion.recommendedLoad ?? 0, unit)} on ${name} and stop at the target RIR.`;
    case 'calibrate':
      return `Find a working weight for ${name} in week 1.`;
    case 'substitute_for_pain':
      return `Stop ${name} for now and swap to a like-for-like substitution.`;
    case 'restart_after_layoff':
      return `Restart ${name} at ${formatLoad(suggestion.recommendedLoad ?? 0, unit)} and rebuild over 2-4 weeks.`;
    case 'deload':
      return `Deload ${name}: ${suggestion.reasons[0] ?? 'cut volume and keep the effort easy.'}`;
  }
}

export function buildWeeklyReview(input: ReviewInput): Review {
  const { today, profile, unit } = input;
  const exerciseMap = toExerciseMap(input.exercises);
  const windowStart = addDays(today, -7 * WINDOW_WEEKS);
  const logsInWindow = input.workoutLogs.filter(
    (log) => log.date >= windowStart && log.date <= today,
  );
  const sessionsCompleted = logsInWindow.length;
  const sessionsPlanned = input.program ? input.program.daysPerWeek * WINDOW_WEEKS : undefined;

  const improved: string[] = [];
  const stalled: string[] = [];
  const recovery: string[] = [];
  const adjustments: string[] = [];
  const nextTarget: string[] = [];
  const dataGaps: string[] = [];

  const exerciseIds = new Set<string>();
  for (const set of input.setLogs) exerciseIds.add(set.exerciseId);

  const suggestions = new Map<string, LoadSuggestion>();
  let order = 0;
  for (const exerciseId of exerciseIds) {
    const exercise = exerciseMap.get(exerciseId);
    if (!exercise) continue;
    order += 1;

    const series = exerciseSeries(input.setLogs, input.workoutLogs, exerciseId, unit, {
      isTimed: exercise.isTimed,
    });
    const inWindow = series.filter((point) => point.date >= windowStart && point.date <= today);
    if (inWindow.length >= 2) {
      const first = inWindow[0]!;
      const last = inWindow.at(-1)!;
      const better =
        last.topLoad > first.topLoad ||
        last.e1RM > first.e1RM * 1.01 ||
        last.repsAtTopLoad > first.repsAtTopLoad;
      if (better) {
        improved.push(
          `${exercise.name}: top load ${formatLoad(first.topLoad, unit)} to ${formatLoad(last.topLoad, unit)}, estimated 1RM ${Math.round(first.e1RM)} to ${Math.round(last.e1RM)} ${unit} over ${inWindow.length} sessions.`,
        );
      } else if (inWindow.length >= 3) {
        stalled.push(
          `${exercise.name}: no progress over ${inWindow.length} sessions at ${formatLoad(last.topLoad, unit)}. Check in this order before changing the program: data quality, recovery, effort, volume, technique and range of motion, exercise fit, then time.`,
        );
      }
    }

    const suggestion = suggestLoad({
      planned: plannedFor(exercise, input.program, order, profile),
      exercise,
      history: input.setLogs,
      workoutLogs: input.workoutLogs,
      unit,
      level: profile.experience,
      today,
    });
    suggestions.set(exerciseId, suggestion);
  }

  const checkInsInWindow = input.checkIns.filter(
    (checkIn) => checkIn.date >= windowStart && checkIn.date <= today,
  );
  if (checkInsInWindow.length === 0) {
    dataGaps.push('No check-in ratings in the last 4 weeks, so recovery is unknown.');
  } else {
    const parts: string[] = [];
    const sleepHours = average(checkInsInWindow.map((c) => c.sleepHours));
    const energy = average(checkInsInWindow.map((c) => c.energy));
    const stress = average(checkInsInWindow.map((c) => c.stress));
    const motivation = average(checkInsInWindow.map((c) => c.motivation));
    if (sleepHours !== undefined) parts.push(`sleep averaged ${sleepHours.toFixed(1)} h`);
    if (energy !== undefined) parts.push(`energy ${energy.toFixed(1)}/10`);
    if (stress !== undefined) parts.push(`stress ${stress.toFixed(1)}/10`);
    if (motivation !== undefined) parts.push(`motivation ${motivation.toFixed(1)}/10`);
    if (parts.length > 0) {
      recovery.push(`${capitalize(parts.join('; '))} over ${checkInsInWindow.length} check-ins.`);
    }
    const painNotes = checkInsInWindow
      .map((c) => c.painNotes)
      .filter((note): note is string => Boolean(note));
    if (painNotes.length > 0) recovery.push(`Pain notes: ${painNotes.join(' | ')}`);
  }

  if (sessionsCompleted > 0) {
    const fatigue =
      input.fatigue ??
      assessFatigue({
        histories: buildFatigueHistories(input.setLogs, input.workoutLogs, unit),
        checkIns: input.checkIns,
        today,
        level: profile.experience,
      });

    for (const [exerciseId, suggestion] of suggestions) {
      const exercise = exerciseMap.get(exerciseId);
      if (!exercise) continue;
      adjustments.push(adjustmentFor(exercise.name, suggestion, unit));
      if (suggestion.recommendedLoad !== undefined && suggestion.sets > 0) {
        const effort =
          suggestion.effortTarget.type === 'RIR'
            ? `${suggestion.effortTarget.value} RIR`
            : `RPE ${suggestion.effortTarget.value}`;
        nextTarget.push(
          `${exercise.name}: ${formatLoad(suggestion.recommendedLoad, unit)} x ${suggestion.repTarget.min}-${suggestion.repTarget.max} at ${effort} (${suggestion.sets} working sets).`,
        );
      }
    }

    if (fatigue.recommendation === 'deload' && fatigue.deload) {
      adjustments.push(`Take a deload week: ${fatigue.reasons[1] ?? fatigue.reasons[0] ?? ''}`);
    }
    if (fatigue.recommendation === 'manage_fatigue' || fatigue.recommendation === 'rest_week') {
      adjustments.push(fatigue.reasons[0] ?? '');
    }
    adjustments.push('Make one change at a time so you can tell what worked.');
  }

  if (sessionsCompleted === 0) {
    dataGaps.push('No logged sessions in the last 4 weeks.');
  }
  if (sessionsPlanned !== undefined && sessionsCompleted < sessionsPlanned * 0.5) {
    dataGaps.push(
      `Completed ${sessionsCompleted} of about ${sessionsPlanned} planned sessions in the last 4 weeks. Look for the obstacle before changing the plan.`,
    );
  }
  if (input.bodyLogs) {
    const bodyInWindow = input.bodyLogs.filter(
      (entry) => entry.date >= windowStart && entry.date <= today,
    );
    if (bodyInWindow.length === 0) {
      dataGaps.push('No bodyweight entries in the last 4 weeks.');
    }
  }

  const sections: ReviewSection[] = [
    { title: REVIEW_SECTION_TITLES[0], items: improved },
    { title: REVIEW_SECTION_TITLES[1], items: stalled },
    { title: REVIEW_SECTION_TITLES[2], items: recovery },
    { title: REVIEW_SECTION_TITLES[3], items: adjustments },
    { title: REVIEW_SECTION_TITLES[4], items: nextTarget },
  ];

  const lines: string[] = [`# Weekly review - ${today}`, ''];
  for (const section of sections) {
    lines.push(`## ${section.title}`);
    if (section.items.length === 0) {
      lines.push('- Nothing to report yet.');
    } else {
      for (const item of section.items) lines.push(`- ${item}`);
    }
    lines.push('');
  }
  if (dataGaps.length > 0) {
    lines.push('### Data gaps');
    for (const gap of dataGaps) lines.push(`- ${gap}`);
    lines.push('');
  }

  return {
    date: today,
    sections,
    improved,
    stalled,
    recovery,
    adjustments,
    nextTarget,
    dataGaps,
    markdown: lines.join('\n'),
    sessionsCompleted,
    sessionsPlanned,
  };
}
