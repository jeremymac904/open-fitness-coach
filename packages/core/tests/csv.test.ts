import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BODY_COLUMNS,
  CHECKIN_COLUMNS,
  PROGRAM_COLUMNS,
  SHEETS_COLUMNS,
  WORKOUT_TRACKER_COLUMNS,
  bodyLogsToRows,
  checkInsToRows,
  guessPattern,
  parseBodyCsv,
  parseCheckInCsv,
  parseCsv,
  parseProgramCsv,
  parseWorkoutTracker,
  programToRows,
  serializeCsv,
  serializeWorkoutTracker,
  setsToSheetsRows,
  setsToTrackerRows,
  trackerRowsToLogs,
} from '../src/csv.js';
import { EXERCISES } from '../src/programs/exercises.js';
import { getSeedProgram } from '../src/programs/seeds.js';
import type { WorkoutTrackerRow } from '../src/csv.js';
import { makeExercise, makeSessionSets, makeWorkoutLog } from './helpers.js';

const here = dirname(fileURLToPath(import.meta.url));
const templates = join(here, '..', '..', '..', 'templates');

function readTemplate(name: string): string {
  return readFileSync(join(templates, name), 'utf8');
}

const trackerTemplate = readTemplate('workout-tracker.csv');

describe('csv: parsing and serialising', () => {
  it('parses quoted fields, BOM and CRLF', () => {
    expect(parseCsv('\uFEFFa,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('quotes fields that contain commas, quotes or newlines', () => {
    const csv = serializeCsv(
      ['a', 'b'],
      [
        { a: 'x,y', b: 'he said "hi"' },
        { a: 'line\nbreak', b: '' },
      ],
    );
    expect(parseCsv(csv)).toEqual([
      ['a', 'b'],
      ['x,y', 'he said "hi"'],
      ['line\nbreak', ''],
    ]);
  });

  it('writes a header even when there are no rows', () => {
    expect(serializeCsv(WORKOUT_TRACKER_COLUMNS, [])).toBe(WORKOUT_TRACKER_COLUMNS.join(','));
  });
});

describe('csv: workout tracker format', () => {
  it('parses the template from templates/', () => {
    const result = parseWorkoutTracker(trackerTemplate);
    expect(result.issues).toEqual([]);
    expect(result.rows).toHaveLength(5);
    expect(result.rows[0]).toMatchObject({
      date: '2026-01-05',
      session: 'Full Body A',
      exercise: 'Leg press',
      set_number: 1,
      set_type: 'warmup',
      load: 100,
      unit: 'lb',
      reps: 10,
      rest_seconds: 60,
      pain_0_10: 0,
    });
    expect(result.rows[1]?.rir).toBe(2);
    expect(result.rows[1]?.rpe).toBe(8);
    expect(result.rows[4]?.variation_note).toBe('per hand');
  });

  it('round-trips the template through serialise and parse', () => {
    const rows = parseWorkoutTracker(trackerTemplate).rows;
    expect(parseCsv(serializeWorkoutTracker(rows))).toEqual(parseCsv(trackerTemplate));
  });

  it('reports the row and field for malformed data', () => {
    const header = WORKOUT_TRACKER_COLUMNS.join(',');
    const bad = `${header}\n2026-01-05,A,Leg press,,1,working,abc,lb,10,,,,,`;
    const result = parseWorkoutTracker(bad);
    expect(result.rows).toHaveLength(0);
    expect(result.issues[0]?.row).toBe(2);
    expect(result.issues[0]?.message).toMatch(/load/i);
  });

  it('rejects an unknown unit or set type', () => {
    const header = WORKOUT_TRACKER_COLUMNS.join(',');
    const stone = `${header}\n2026-01-05,A,Leg press,,1,working,100,stone,10,,,,,`;
    expect(parseWorkoutTracker(stone).issues[0]?.message).toMatch(/unit/i);
    const top = `${header}\n2026-01-05,A,Leg press,,1,top,100,lb,10,,,,,`;
    expect(parseWorkoutTracker(top).issues[0]?.message).toMatch(/set_type/i);
  });

  it('requires a date on every row', () => {
    const header = WORKOUT_TRACKER_COLUMNS.join(',');
    const noDate = `${header}\n,A,Leg press,,1,working,100,lb,10,,,,,`;
    expect(parseWorkoutTracker(noDate).issues[0]?.message).toMatch(/date/i);
  });
});

describe('csv: logs to rows and back', () => {
  const log = makeWorkoutLog({ id: 'wl-1', date: '2026-01-05', name: 'Full Body A' });
  const sets = makeSessionSets(
    '2026-01-05',
    [
      { load: 150, reps: 10, rir: 2 },
      { load: 150, reps: 9, rir: 2 },
    ],
    { workoutLogId: 'wl-1' },
  );
  const exercises = new Map([['leg-press', makeExercise()]]);

  it('converts logs into tracker rows', () => {
    const rows = setsToTrackerRows([log], sets, exercises);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      date: '2026-01-05',
      session: 'Full Body A',
      exercise: 'Leg press',
      set_number: 1,
      set_type: 'working',
      load: 150,
      unit: 'lb',
      reps: 10,
      rir: 2,
    });
  });

  it('imports tracker rows into workout logs and sets', () => {
    const rows = parseWorkoutTracker(trackerTemplate).rows;
    const result = trackerRowsToLogs(rows);
    expect(result.issues).toEqual([]);
    expect(result.workoutLogs).toHaveLength(1);
    expect(result.setLogs).toHaveLength(5);
    expect(result.createdExercises).toEqual([]);
    expect(result.setLogs[0]).toMatchObject({
      exerciseId: 'leg-press',
      type: 'warmup',
      load: 100,
      unit: 'lb',
      reps: 10,
      setIndex: 1,
      completed: true,
    });
    expect(result.setLogs[4]?.variationNote).toBe('per hand');
  });

  it('creates a custom exercise for an unknown name instead of dropping data', () => {
    const rows: WorkoutTrackerRow[] = [
      {
        date: '2026-01-05',
        session: 'A',
        exercise: 'Zercher squat',
        set_number: 1,
        set_type: 'working',
        load: 100,
        unit: 'kg',
        reps: 5,
      },
    ];
    const result = trackerRowsToLogs(rows);
    expect(result.createdExercises).toHaveLength(1);
    expect(result.createdExercises[0]?.pattern).toBe('squat');
    expect(result.setLogs[0]?.exerciseId).toBe(result.createdExercises[0]?.id);
    expect(result.issues).toEqual([]);
  });

  it('can skip unknown exercises when asked', () => {
    const rows: WorkoutTrackerRow[] = [
      {
        date: '2026-01-05',
        session: 'A',
        exercise: 'Zercher squat',
        set_number: 1,
        set_type: 'working',
        load: 100,
        unit: 'kg',
        reps: 5,
      },
    ];
    const result = trackerRowsToLogs(rows, { createExercises: false });
    expect(result.setLogs).toHaveLength(0);
    expect(result.issues[0]?.message).toMatch(/Zercher squat/);
  });

  it('guesses a movement pattern from the exercise name', () => {
    expect(guessPattern('Zercher squat')).toBe('squat');
    expect(guessPattern('Incline cable fly')).toBe('horizontal_push');
    expect(guessPattern('Pendlay row')).toBe('horizontal_pull');
    expect(guessPattern('Seated calf raise')).toBe('calf');
    expect(guessPattern('Mystery movement')).toBe('core');
  });

  it('adds the Sheets helper columns from the templates README', () => {
    const rows = parseWorkoutTracker(trackerTemplate).rows;
    const sheets = setsToSheetsRows(rows);
    expect(SHEETS_COLUMNS).toEqual([...WORKOUT_TRACKER_COLUMNS, 'estimated_1rm', 'volume_load']);
    expect(sheets[1]?.estimated_1rm).toBeCloseTo(200, 1);
    expect(sheets[1]?.volume_load).toBe(1500);
  });
});

describe('csv: program, bodyweight and check-in formats', () => {
  it('exports a program in the weekly template format', () => {
    const program = getSeedProgram('3-day-full-body-beginner')!;
    const rows = programToRows(program, EXERCISES);
    expect(Object.keys(rows[0]!)).toEqual([...PROGRAM_COLUMNS]);
    expect(rows[0]).toMatchObject({
      day: 'Day 1',
      session: 'Full Body A',
      order: 1,
      exercise: 'Leg press',
      working_sets: 3,
      rep_range: '8-12',
      effort_target: '2 RIR',
    });
    expect(rows[0]?.key_cue).toBe('Controlled depth, lower back stays on pad');
    expect(rows.filter((row) => row.session === 'Full Body A')).toHaveLength(10);
  });

  it('parses the weekly program template', () => {
    const parsed = parseProgramCsv(readTemplate('weekly-program-template.csv'));
    expect(parsed.rows).toHaveLength(5);
    expect(parsed.rows[0]?.exercise).toBe('Leg press');
    expect(parsed.rows[4]?.rep_range).toBe('30-45 s');
    expect(parsed.issues).toEqual([]);
  });

  it('round-trips bodyweight rows', () => {
    const rows = bodyLogsToRows([
      {
        id: 'b1',
        date: '2026-01-05',
        weight: 175,
        unit: 'lb',
        conditions: 'morning after bathroom',
      },
    ]);
    expect(Object.keys(rows[0]!)).toEqual([...BODY_COLUMNS]);
    const parsed = parseBodyCsv(serializeCsv(BODY_COLUMNS, rows));
    expect(parsed.rows[0]).toMatchObject({
      date: '2026-01-05',
      bodyweight: 175,
      unit: 'lb',
      weigh_in_conditions: 'morning after bathroom',
    });
  });

  it('round-trips check-in rows', () => {
    const rows = checkInsToRows([
      {
        id: 'c1',
        date: '2026-01-05',
        energy: 7,
        mood: 7,
        sleep: 6,
        stress: 5,
        motivation: 8,
        sleepHours: 6.5,
        trainedToday: true,
        winOfTheDay: 'Finished all sets',
      },
    ]);
    expect(Object.keys(rows[0]!)).toEqual([...CHECKIN_COLUMNS]);
    expect(rows[0]?.trained_today_y_n).toBe('y');
    const parsed = parseCheckInCsv(serializeCsv(CHECKIN_COLUMNS, rows));
    expect(parsed.rows[0]).toMatchObject({
      date: '2026-01-05',
      energy_1_10: 7,
      trained_today_y_n: 'y',
    });
  });

  it('reads the check-in template', () => {
    const parsed = parseCheckInCsv(readTemplate('checkin-wellbeing-tracker.csv'));
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]?.energy_1_10).toBe(7);
    expect(parsed.rows[0]?.trained_today_y_n).toBe('y');
  });

  it('reads the bodyweight template', () => {
    const parsed = parseBodyCsv(readTemplate('nutrition-bodyweight-tracker.csv'));
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.rows[0]?.bodyweight).toBe(175);
  });
});
