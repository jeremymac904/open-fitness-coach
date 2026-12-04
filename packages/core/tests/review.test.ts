import { describe, expect, it } from 'vitest';
import { buildWeeklyReview } from '../src/review.js';
import type { CheckIn, Exercise, Program, SetLog, WorkoutLog } from '../src/types.js';
import {
  makeExercise,
  makePlanned,
  makeProfile,
  makeSessionSets,
  makeWorkoutLog,
} from './helpers.js';

const legPress = makeExercise();
const chestPress = makeExercise({
  id: 'chest-press',
  name: 'Chest press machine',
  pattern: 'horizontal_push',
  primaryMuscles: ['chest'],
  secondaryMuscles: ['shoulders', 'triceps'],
  isLowerBody: false,
});
const exercises: Exercise[] = [legPress, chestPress];

const program: Program = {
  id: 'program-example',
  name: 'Example 3-day full body',
  phase: 'Build',
  goal: 'muscle',
  startDate: '2026-01-05',
  weeks: 8,
  daysPerWeek: 3,
  sessionMinutes: 60,
  experience: 'intermediate',
  source: 'generated',
  createdAt: '2026-01-01T00:00:00.000Z',
  rotation: ['A', 'B', 'A'],
  progression: 'Double progression.',
  deloadCriteria: 'Cluster of signals.',
  whatToLog: ['date', 'load', 'reps', 'RIR'],
  reviewCadence: 'Weekly check.',
  sessions: [
    {
      id: 'session-a',
      programId: 'program-example',
      name: 'Full Body A',
      order: 1,
      estimatedMinutes: 50,
      exercises: [makePlanned(), makePlanned({ exerciseId: 'chest-press', order: 2 })],
    },
  ],
};

const dates = ['2026-01-05', '2026-01-08', '2026-01-12', '2026-01-15'];
const workoutLogs: WorkoutLog[] = dates.map((date, i) =>
  makeWorkoutLog({ id: `wl-${i + 1}`, date, name: 'Full Body A', programId: program.id }),
);

const legPressSets: SetLog[] = dates.flatMap((date, i) =>
  makeSessionSets(
    date,
    [
      { load: 150, reps: 9 + i, rir: 2 },
      { load: 150, reps: 8 + i, rir: 2 },
      { load: 150, reps: 8 + i, rir: 2 },
    ],
    { workoutLogId: `wl-${i + 1}` },
  ),
);

const stalledSets: SetLog[] = dates.flatMap((date, i) =>
  makeSessionSets(
    date,
    [
      { load: 90, reps: 10, rir: 2 },
      { load: 90, reps: 9, rir: 2 },
    ],
    { exerciseId: 'chest-press', workoutLogId: `wl-${i + 1}` },
  ),
);

const checkIns: CheckIn[] = [
  { id: 'ci-1', date: '2026-01-13', sleepHours: 7, energy: 7, stress: 5 },
  { id: 'ci-2', date: '2026-01-14', sleepHours: 6.8, energy: 6, stress: 6 },
  { id: 'ci-3', date: '2026-01-15', sleepHours: 7.2, energy: 7, stress: 5 },
];

function review(overrides: Record<string, unknown> = {}) {
  return buildWeeklyReview({
    today: '2026-01-15',
    profile: makeProfile(),
    program,
    exercises,
    workoutLogs,
    setLogs: [...legPressSets, ...stalledSets],
    checkIns,
    unit: 'lb',
    ...overrides,
  });
}

describe('review: fixed structure', () => {
  it('always uses the five sections in order', () => {
    const result = review();
    expect(result.sections.map((s) => s.title)).toEqual([
      'What improved',
      'What stalled',
      'Recovery',
      'Adjustments',
      'Next target',
    ]);
    const md = result.markdown;
    const order = ['What improved', 'What stalled', 'Recovery', 'Adjustments', 'Next target'].map(
      (title) => md.indexOf(title),
    );
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('counts completed sessions against the plan', () => {
    const result = review();
    expect(result.sessionsCompleted).toBe(4);
    expect(result.sessionsPlanned).toBeGreaterThan(0);
  });
});

describe('review: content from data only', () => {
  it('names the lift that improved', () => {
    const result = review();
    expect(result.improved.join(' ')).toMatch(/Leg press/);
  });

  it('names the stalled lift and gives the diagnosis order', () => {
    const result = review();
    const stalled = result.stalled.join(' ');
    expect(stalled).toMatch(/Chest press machine/);
    expect(stalled).toMatch(/data quality/i);
    expect(stalled).toMatch(/recovery/i);
    expect(stalled).toMatch(/effort/i);
    expect(stalled).toMatch(/volume/i);
  });

  it('summarises recovery from check-ins', () => {
    const result = review();
    expect(result.recovery.join(' ')).toMatch(/sleep/i);
  });

  it('keeps adjustments small', () => {
    const result = review();
    expect(result.adjustments.length).toBeGreaterThan(0);
    expect(result.adjustments.join(' ')).toMatch(/one change|smallest|hold/i);
  });

  it('gives a concrete next target with numbers', () => {
    const result = review();
    const next = result.nextTarget.join(' ');
    expect(next).toMatch(/Leg press/);
    expect(next).toMatch(/\d/);
  });

  it('never invents data when nothing was logged', () => {
    const result = review({ workoutLogs: [], setLogs: [], checkIns: [] });
    expect(result.improved).toEqual([]);
    expect(result.stalled).toEqual([]);
    expect(result.dataGaps.join(' ')).toMatch(/no logged sessions/i);
    expect(result.markdown).toMatch(/no logged sessions/i);
    expect(result.sessionsCompleted).toBe(0);
  });

  it('reports missing recovery data instead of guessing', () => {
    const result = review({ checkIns: [] });
    expect(result.dataGaps.join(' ')).toMatch(/check-in/i);
  });
});
