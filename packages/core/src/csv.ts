import { isIsoDate } from './dates.js';
import { newId, slugify } from './ids.js';
import { EXERCISES } from './programs/exercises.js';
import { formatEffort, formatReps, formatRest } from './programs/markdown.js';
import { estimate1RM } from './progression.js';
import type {
  BodyLog,
  CheckIn,
  Exercise,
  MovementPattern,
  Muscle,
  Program,
  SetLog,
  WeightUnit,
  WorkoutLog,
} from './types.js';

/**
 * CSV import and export in the exact column formats from templates/, so a file
 * exported here opens in the spreadsheet templates (and the other way round).
 * Rows are never silently dropped: anything invalid comes back as an issue.
 */

export const WORKOUT_TRACKER_COLUMNS = [
  'date',
  'session',
  'exercise',
  'variation_note',
  'set_number',
  'set_type',
  'load',
  'unit',
  'reps',
  'rir',
  'rpe',
  'rest_seconds',
  'pain_0_10',
  'notes',
] as const;

export const SHEETS_COLUMNS = [...WORKOUT_TRACKER_COLUMNS, 'estimated_1rm', 'volume_load'] as const;

export const PROGRAM_COLUMNS = [
  'day',
  'session',
  'order',
  'exercise',
  'working_sets',
  'rep_range',
  'effort_target',
  'rest',
  'key_cue',
  'substitution',
  'progression_rule',
] as const;

export const BODY_COLUMNS = [
  'date',
  'bodyweight',
  'unit',
  'weigh_in_conditions',
  'calories',
  'protein_g',
  'carbs_g',
  'fat_g',
  'fiber_g',
  'water_l',
  'steps',
  'notes',
] as const;

export const CHECKIN_COLUMNS = [
  'date',
  'energy_1_10',
  'mood_1_10',
  'sleep_1_10',
  'stress_1_10',
  'motivation_1_10',
  'sleep_hours',
  'trained_today_y_n',
  'pain_notes',
  'win_of_the_day',
  'notes',
] as const;

export interface CsvIssue {
  row: number;
  column?: string;
  message: string;
}

export type CsvRow = Record<string, string | number | boolean | undefined>;

export interface WorkoutTrackerRow {
  date: string;
  session: string;
  exercise: string;
  variation_note?: string;
  set_number: number;
  set_type: 'warmup' | 'working';
  load: number;
  unit: WeightUnit;
  reps: number;
  rir?: number;
  rpe?: number;
  rest_seconds?: number;
  pain_0_10?: number;
  notes?: string;
}

export interface ProgramRow {
  day: string;
  session: string;
  order: number;
  exercise: string;
  working_sets: number;
  rep_range: string;
  effort_target: string;
  rest: string;
  key_cue: string;
  substitution: string;
  progression_rule: string;
}

export interface BodyRow {
  date: string;
  bodyweight: number;
  unit: WeightUnit;
  weigh_in_conditions?: string;
  calories?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  fiber_g?: number;
  water_l?: number;
  steps?: number;
  notes?: string;
}

export interface CheckInRow {
  date: string;
  energy_1_10?: number;
  mood_1_10?: number;
  sleep_1_10?: number;
  stress_1_10?: number;
  motivation_1_10?: number;
  sleep_hours?: number;
  trained_today_y_n?: 'y' | 'n';
  pain_notes?: string;
  win_of_the_day?: string;
  notes?: string;
}

/** RFC 4180 style parser: handles quoted fields, doubled quotes, BOM and CRLF. */
export function parseCsv(text: string): string[][] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let index = 0;

  while (index < input.length) {
    const char = input[index]!;
    if (inQuotes) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }
        inQuotes = false;
        index += 1;
        continue;
      }
      field += char;
      index += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      index += 1;
      continue;
    }
    if (char === ',') {
      row.push(field);
      field = '';
      index += 1;
      continue;
    }
    if (char === '\r' || char === '\n') {
      if (char === '\r' && input[index + 1] === '\n') index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      index += 1;
      continue;
    }
    field += char;
    index += 1;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => !(cells.length === 1 && cells[0] === ''));
}

export function serializeCsv(columns: readonly string[], rows: CsvRow[]): string {
  const escape = (value: unknown): string => {
    if (value === undefined || value === null) return '';
    const text = typeof value === 'boolean' ? (value ? 'true' : 'false') : String(value);
    if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  };
  const lines = [columns.join(',')];
  for (const row of rows) {
    lines.push(columns.map((column) => escape(row[column])).join(','));
  }
  return lines.join('\n');
}

function parseNumber(text: string): number | undefined {
  if (text.trim() === '') return undefined;
  const value = Number(text);
  return Number.isFinite(value) ? value : undefined;
}

function toExerciseMap(exercises: Map<string, Exercise> | Exercise[]): Map<string, Exercise> {
  return exercises instanceof Map ? exercises : new Map(exercises.map((e) => [e.id, e]));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeExerciseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function parseWorkoutTracker(csv: string): {
  rows: WorkoutTrackerRow[];
  issues: CsvIssue[];
} {
  const table = parseCsv(csv);
  if (table.length === 0) {
    return { rows: [], issues: [{ row: 1, message: 'The file is empty.' }] };
  }
  const header = table[0]!.map((cell) => cell.trim().toLowerCase());
  const missing = WORKOUT_TRACKER_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length > 0) {
    return {
      rows: [],
      issues: [{ row: 1, message: `Missing required column(s): ${missing.join(', ')}` }],
    };
  }
  const index = new Map(header.map((cell, position) => [cell, position]));
  const rows: WorkoutTrackerRow[] = [];
  const issues: CsvIssue[] = [];

  for (let line = 1; line < table.length; line += 1) {
    const cells = table[line]!;
    const rowNumber = line + 1;
    const get = (column: string): string => (cells[index.get(column) ?? -1] ?? '').trim();

    const date = get('date');
    if (!isIsoDate(date)) {
      issues.push({
        row: rowNumber,
        column: 'date',
        message: `Row ${rowNumber}: date must be YYYY-MM-DD.`,
      });
      continue;
    }
    const exercise = get('exercise');
    if (!exercise) {
      issues.push({
        row: rowNumber,
        column: 'exercise',
        message: `Row ${rowNumber}: exercise is required.`,
      });
      continue;
    }
    const load = parseNumber(get('load'));
    if (load === undefined || load < 0) {
      issues.push({
        row: rowNumber,
        column: 'load',
        message: `Row ${rowNumber}: load must be a number.`,
      });
      continue;
    }
    const unit = get('unit').toLowerCase();
    if (unit !== 'lb' && unit !== 'kg') {
      issues.push({
        row: rowNumber,
        column: 'unit',
        message: `Row ${rowNumber}: unit must be lb or kg.`,
      });
      continue;
    }
    const reps = parseNumber(get('reps'));
    if (reps === undefined || reps < 0) {
      issues.push({
        row: rowNumber,
        column: 'reps',
        message: `Row ${rowNumber}: reps must be a number.`,
      });
      continue;
    }
    const setType = get('set_type').toLowerCase();
    if (setType !== 'warmup' && setType !== 'working') {
      issues.push({
        row: rowNumber,
        column: 'set_type',
        message: `Row ${rowNumber}: set_type must be warmup or working.`,
      });
      continue;
    }

    rows.push({
      date,
      session: get('session') || 'Session',
      exercise,
      variation_note: get('variation_note') || undefined,
      set_number: parseNumber(get('set_number')) ?? rows.length + 1,
      set_type: setType,
      load,
      unit,
      reps,
      rir: parseNumber(get('rir')),
      rpe: parseNumber(get('rpe')),
      rest_seconds: parseNumber(get('rest_seconds')),
      pain_0_10: parseNumber(get('pain_0_10')),
      notes: get('notes') || undefined,
    });
  }

  return { rows, issues };
}

export function serializeWorkoutTracker(rows: WorkoutTrackerRow[]): string {
  return serializeCsv(WORKOUT_TRACKER_COLUMNS, rows as unknown as CsvRow[]);
}

export function setsToTrackerRows(
  workoutLogs: WorkoutLog[],
  setLogs: SetLog[],
  exercises: Map<string, Exercise> | Exercise[],
): WorkoutTrackerRow[] {
  const map = toExerciseMap(exercises);
  const logsById = new Map(workoutLogs.map((log) => [log.id, log]));
  const ordered = [...setLogs].sort((a, b) => {
    const logA = logsById.get(a.workoutLogId);
    const logB = logsById.get(b.workoutLogId);
    const dateA = logA?.date ?? '';
    const dateB = logB?.date ?? '';
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    if (a.workoutLogId !== b.workoutLogId) return a.workoutLogId.localeCompare(b.workoutLogId);
    return a.setIndex - b.setIndex;
  });

  const rows: WorkoutTrackerRow[] = [];
  for (const set of ordered) {
    const log = logsById.get(set.workoutLogId);
    if (!log) continue;
    rows.push({
      date: log.date,
      session: log.name,
      exercise: map.get(set.exerciseId)?.name ?? set.exerciseId,
      variation_note: set.variationNote,
      set_number: set.setIndex,
      set_type: set.type,
      load: set.load,
      unit: set.unit,
      reps: set.reps,
      rir: set.rir,
      rpe: set.rpe,
      rest_seconds: set.restSec,
      pain_0_10: set.pain0to10,
      notes: set.notes,
    });
  }
  return rows;
}

/** Adds the helper columns documented in templates/workout-tracker-sheets-README.md. */
export function setsToSheetsRows(rows: WorkoutTrackerRow[]): CsvRow[] {
  return rows.map((row) => ({
    ...row,
    estimated_1rm: round2(estimate1RM(row.load, row.reps)),
    volume_load: round2(row.load * row.reps),
  }));
}

const PATTERN_KEYWORDS: [RegExp, MovementPattern][] = [
  [/calf|calves/, 'calf'],
  [/leg extension|quad/, 'quad_isolation'],
  [/leg curl|hamstring/, 'hamstring_isolation'],
  [/curl/, 'biceps'],
  [/tricep|pushdown|pressdown|skull/, 'triceps'],
  [/lateral raise|rear delt|face pull|side raise/, 'shoulder_isolation'],
  [/plank|crunch|dead bug|pallof|hollow|ab wheel/, 'core'],
  [/carry|farmer/, 'carry'],
  [/pulldown|pull[- ]?up|chin[- ]?up/, 'vertical_pull'],
  [/row/, 'horizontal_pull'],
  [/overhead press|shoulder press|military|ohp/, 'vertical_push'],
  [/bench|chest press|push[- ]?up|fly|dip/, 'horizontal_push'],
  [/squat|leg press|hack|lunge|split/, 'squat'],
  [/deadlift|rdl|hinge|hip thrust|glute bridge|good morning|swing|back extension/, 'hinge'],
  [/press/, 'horizontal_push'],
];

export function guessPattern(name: string): MovementPattern {
  const normalized = name.toLowerCase();
  for (const [pattern, movement] of PATTERN_KEYWORDS) {
    if (pattern.test(normalized)) return movement;
  }
  return 'core';
}

const PATTERN_MUSCLES: Record<MovementPattern, Muscle[]> = {
  squat: ['quads', 'glutes'],
  hinge: ['hamstrings'],
  horizontal_push: ['chest'],
  vertical_push: ['shoulders'],
  horizontal_pull: ['back'],
  vertical_pull: ['back'],
  quad_isolation: ['quads'],
  hamstring_isolation: ['hamstrings'],
  calf: ['calves'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  shoulder_isolation: ['shoulders'],
  core: ['core'],
  carry: ['forearms', 'traps'],
  conditioning: ['core'],
};

const ISOLATION_PATTERNS: MovementPattern[] = [
  'quad_isolation',
  'hamstring_isolation',
  'calf',
  'biceps',
  'triceps',
  'shoulder_isolation',
];

const LOWER_PATTERNS: MovementPattern[] = [
  'squat',
  'hinge',
  'quad_isolation',
  'hamstring_isolation',
  'calf',
];

/** A minimal exercise record for a name the library does not know. */
export function createCustomExercise(name: string): Exercise {
  const pattern = guessPattern(name);
  return {
    id: `custom-${slugify(name)}`,
    name,
    aliases: [],
    pattern,
    primaryMuscles: PATTERN_MUSCLES[pattern],
    secondaryMuscles: [],
    equipment: ['bodyweight'],
    category:
      pattern === 'core'
        ? 'core'
        : pattern === 'carry' || pattern === 'conditioning'
          ? 'conditioning'
          : ISOLATION_PATTERNS.includes(pattern)
            ? 'isolation'
            : 'compound',
    isLowerBody: LOWER_PATTERNS.includes(pattern),
    isTimed: false,
    unilateral: false,
    defaultRepRange: { min: 8, max: 12 },
    defaultRestSec: 120,
    cues: {
      setup: 'Custom exercise: add your own setup notes.',
      execution: ['Control the movement through a comfortable range'],
      mistakes: [],
    },
    substitutions: [],
    avoidTags: [],
    preferTags: [],
    notes:
      'Created during import. Check the movement pattern and muscles before relying on it for volume tracking.',
  };
}

export interface ImportOptions {
  customExercises?: Exercise[];
  createExercises?: boolean;
  programId?: string;
}

export interface ImportResult {
  workoutLogs: WorkoutLog[];
  setLogs: SetLog[];
  createdExercises: Exercise[];
  issues: CsvIssue[];
}

export function trackerRowsToLogs(
  rows: WorkoutTrackerRow[],
  options: ImportOptions = {},
): ImportResult {
  const known = new Map<string, Exercise>();
  for (const exercise of [...EXERCISES, ...(options.customExercises ?? [])]) {
    known.set(normalizeExerciseName(exercise.name), exercise);
    for (const alias of exercise.aliases ?? []) {
      known.set(normalizeExerciseName(alias), exercise);
    }
  }

  const createdExercises: Exercise[] = [];
  const issues: CsvIssue[] = [];
  const logsByKey = new Map<string, WorkoutLog>();
  const setLogs: SetLog[] = [];

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const key = `${row.date}::${row.session}`;
    let log = logsByKey.get(key);
    if (!log) {
      log = {
        id: newId('wl'),
        date: row.date,
        name: row.session,
        programId: options.programId,
      };
      logsByKey.set(key, log);
    }

    let exercise = known.get(normalizeExerciseName(row.exercise));
    if (!exercise) {
      if (options.createExercises === false) {
        issues.push({
          row: rowNumber,
          column: 'exercise',
          message: `Row ${rowNumber}: unknown exercise "${row.exercise}".`,
        });
        return;
      }
      exercise = createCustomExercise(row.exercise);
      createdExercises.push(exercise);
      known.set(normalizeExerciseName(row.exercise), exercise);
    }

    setLogs.push({
      id: newId('set'),
      workoutLogId: log.id,
      exerciseId: exercise.id,
      variationNote: row.variation_note,
      setIndex: row.set_number,
      type: row.set_type,
      load: row.load,
      unit: row.unit,
      reps: row.reps,
      rir: row.rir,
      rpe: row.rpe,
      restSec: row.rest_seconds,
      pain0to10: row.pain_0_10,
      notes: row.notes,
      completed: true,
      completedAt: `${row.date}T12:00:00.000Z`,
    });
  });

  const usedLogIds = new Set(setLogs.map((set) => set.workoutLogId));
  return {
    workoutLogs: [...logsByKey.values()].filter((log) => usedLogIds.has(log.id)),
    setLogs,
    createdExercises,
    issues,
  };
}

export function programToRows(
  program: Program,
  exercises: Map<string, Exercise> | Exercise[],
): ProgramRow[] {
  const map = toExerciseMap(exercises);
  const rows: ProgramRow[] = [];
  program.rotation.forEach((sessionName, dayIndex) => {
    const session = program.sessions.find((candidate) => candidate.name === sessionName);
    if (!session) return;
    for (const planned of session.exercises) {
      rows.push({
        day: `Day ${dayIndex + 1}`,
        session: session.name,
        order: planned.order,
        exercise: map.get(planned.exerciseId)?.name ?? planned.exerciseId,
        working_sets: planned.workingSets,
        rep_range: formatReps(planned),
        effort_target: formatEffort(planned),
        rest: formatRest(planned.restSec),
        key_cue: planned.cues[0] ?? '',
        substitution: planned.substitutions.map((id) => map.get(id)?.name ?? id).join('; '),
        progression_rule: planned.progressionRule,
      });
    }
  });
  return rows;
}

export function parseProgramCsv(csv: string): { rows: ProgramRow[]; issues: CsvIssue[] } {
  const table = parseCsv(csv);
  if (table.length === 0) {
    return { rows: [], issues: [{ row: 1, message: 'The file is empty.' }] };
  }
  const header = table[0]!.map((cell) => cell.trim().toLowerCase());
  const missing = PROGRAM_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length > 0) {
    return {
      rows: [],
      issues: [{ row: 1, message: `Missing required column(s): ${missing.join(', ')}` }],
    };
  }
  const index = new Map(header.map((cell, position) => [cell, position]));
  const rows: ProgramRow[] = [];
  const issues: CsvIssue[] = [];

  for (let line = 1; line < table.length; line += 1) {
    const cells = table[line]!;
    const rowNumber = line + 1;
    const get = (column: string): string => (cells[index.get(column) ?? -1] ?? '').trim();
    const workingSets = parseNumber(get('working_sets'));
    if (workingSets === undefined) {
      issues.push({
        row: rowNumber,
        column: 'working_sets',
        message: `Row ${rowNumber}: working_sets must be a number.`,
      });
      continue;
    }
    rows.push({
      day: get('day'),
      session: get('session'),
      order: parseNumber(get('order')) ?? rows.length + 1,
      exercise: get('exercise'),
      working_sets: workingSets,
      rep_range: get('rep_range'),
      effort_target: get('effort_target'),
      rest: get('rest'),
      key_cue: get('key_cue'),
      substitution: get('substitution'),
      progression_rule: get('progression_rule'),
    });
  }
  return { rows, issues };
}

export function bodyLogsToRows(bodyLogs: BodyLog[]): CsvRow[] {
  return bodyLogs.map((log) => ({
    date: log.date,
    bodyweight: log.weight,
    unit: log.unit,
    weigh_in_conditions: log.conditions,
    calories: undefined,
    protein_g: undefined,
    carbs_g: undefined,
    fat_g: undefined,
    fiber_g: undefined,
    water_l: undefined,
    steps: undefined,
    notes: log.notes,
  }));
}

export function parseBodyCsv(csv: string): { rows: BodyRow[]; issues: CsvIssue[] } {
  const table = parseCsv(csv);
  if (table.length === 0) {
    return { rows: [], issues: [{ row: 1, message: 'The file is empty.' }] };
  }
  const header = table[0]!.map((cell) => cell.trim().toLowerCase());
  const index = new Map(header.map((cell, position) => [cell, position]));
  const rows: BodyRow[] = [];
  const issues: CsvIssue[] = [];

  for (let line = 1; line < table.length; line += 1) {
    const cells = table[line]!;
    const rowNumber = line + 1;
    const get = (column: string): string => (cells[index.get(column) ?? -1] ?? '').trim();
    const date = get('date');
    const weight = parseNumber(get('bodyweight'));
    const unit = get('unit').toLowerCase();
    if (!isIsoDate(date) || weight === undefined || (unit !== 'lb' && unit !== 'kg')) {
      issues.push({
        row: rowNumber,
        message: `Row ${rowNumber}: date, bodyweight and unit (lb or kg) are required.`,
      });
      continue;
    }
    rows.push({
      date,
      bodyweight: weight,
      unit,
      weigh_in_conditions: get('weigh_in_conditions') || undefined,
      calories: parseNumber(get('calories')),
      protein_g: parseNumber(get('protein_g')),
      carbs_g: parseNumber(get('carbs_g')),
      fat_g: parseNumber(get('fat_g')),
      fiber_g: parseNumber(get('fiber_g')),
      water_l: parseNumber(get('water_l')),
      steps: parseNumber(get('steps')),
      notes: get('notes') || undefined,
    });
  }
  return { rows, issues };
}

export function checkInsToRows(checkIns: CheckIn[]): CsvRow[] {
  return checkIns.map((checkIn) => ({
    date: checkIn.date,
    energy_1_10: checkIn.energy,
    mood_1_10: checkIn.mood,
    sleep_1_10: checkIn.sleep,
    stress_1_10: checkIn.stress,
    motivation_1_10: checkIn.motivation,
    sleep_hours: checkIn.sleepHours,
    trained_today_y_n:
      checkIn.trainedToday === undefined ? undefined : checkIn.trainedToday ? 'y' : 'n',
    pain_notes: checkIn.painNotes,
    win_of_the_day: checkIn.winOfTheDay,
    notes: checkIn.notes,
  }));
}

export function parseCheckInCsv(csv: string): { rows: CheckInRow[]; issues: CsvIssue[] } {
  const table = parseCsv(csv);
  if (table.length === 0) {
    return { rows: [], issues: [{ row: 1, message: 'The file is empty.' }] };
  }
  const header = table[0]!.map((cell) => cell.trim().toLowerCase());
  const index = new Map(header.map((cell, position) => [cell, position]));
  const rows: CheckInRow[] = [];
  const issues: CsvIssue[] = [];

  for (let line = 1; line < table.length; line += 1) {
    const cells = table[line]!;
    const rowNumber = line + 1;
    const get = (column: string): string => (cells[index.get(column) ?? -1] ?? '').trim();
    const date = get('date');
    if (!isIsoDate(date)) {
      issues.push({
        row: rowNumber,
        column: 'date',
        message: `Row ${rowNumber}: date must be YYYY-MM-DD.`,
      });
      continue;
    }
    const trained = get('trained_today_y_n').toLowerCase();
    rows.push({
      date,
      energy_1_10: parseNumber(get('energy_1_10')),
      mood_1_10: parseNumber(get('mood_1_10')),
      sleep_1_10: parseNumber(get('sleep_1_10')),
      stress_1_10: parseNumber(get('stress_1_10')),
      motivation_1_10: parseNumber(get('motivation_1_10')),
      sleep_hours: parseNumber(get('sleep_hours')),
      trained_today_y_n: trained === 'y' ? 'y' : trained === 'n' ? 'n' : undefined,
      pain_notes: get('pain_notes') || undefined,
      win_of_the_day: get('win_of_the_day') || undefined,
      notes: get('notes') || undefined,
    });
  }
  return { rows, issues };
}
