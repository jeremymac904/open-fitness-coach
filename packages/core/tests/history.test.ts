import { describe, expect, it } from 'vitest';
import {
  exerciseSeries,
  isPersonalBest,
  lastPerformance,
  personalBests,
  trendDelta,
} from '../src/history.js';
import { makeSessionSets, makeSet, makeWorkoutLog } from './helpers.js';

const logs = [
  makeWorkoutLog({ id: 'wl-1', date: '2026-01-05', name: 'Full Body A' }),
  makeWorkoutLog({ id: 'wl-2', date: '2026-01-08', name: 'Full Body A' }),
  makeWorkoutLog({ id: 'wl-3', date: '2026-01-12', name: 'Full Body A' }),
];

const sets = [
  ...makeSessionSets(
    '2026-01-05',
    [
      { load: 150, reps: 10, rir: 2 },
      { load: 150, reps: 9, rir: 2 },
    ],
    { workoutLogId: 'wl-1' },
  ),
  ...makeSessionSets(
    '2026-01-08',
    [
      { load: 150, reps: 11, rir: 2 },
      { load: 150, reps: 10, rir: 2 },
    ],
    { workoutLogId: 'wl-2' },
  ),
  ...makeSessionSets(
    '2026-01-12',
    [
      { load: 155, reps: 10, rir: 2 },
      { load: 155, reps: 9, rir: 2 },
    ],
    { workoutLogId: 'wl-3' },
  ),
];

describe('history: exercise series', () => {
  it('groups working sets by session, oldest first', () => {
    const series = exerciseSeries(sets, logs, 'leg-press', 'lb');
    expect(series.map((p) => p.date)).toEqual(['2026-01-05', '2026-01-08', '2026-01-12']);
    expect(series.map((p) => p.workingSets)).toEqual([2, 2, 2]);
  });

  it('tracks top load, reps at top load and total reps', () => {
    const series = exerciseSeries(sets, logs, 'leg-press', 'lb');
    expect(series[0]?.topLoad).toBe(150);
    expect(series[0]?.repsAtTopLoad).toBe(10);
    expect(series[0]?.totalReps).toBe(19);
    expect(series[2]?.topLoad).toBe(155);
    expect(series[2]?.volumeLoad).toBe(155 * 19);
  });

  it('excludes warm-up and incomplete sets', () => {
    const withExtras = [
      ...sets,
      ...makeSessionSets('2026-01-12', [{ load: 100, reps: 10 }], {
        workoutLogId: 'wl-3',
        type: 'warmup',
      }),
      makeSet({
        id: 'x',
        workoutLogId: 'wl-3',
        exerciseId: 'leg-press',
        completed: false,
        load: 300,
      }),
    ];
    const series = exerciseSeries(withExtras, logs, 'leg-press', 'lb');
    expect(series).toHaveLength(3);
    expect(series[2]?.topLoad).toBe(155);
    expect(series[2]?.workingSets).toBe(2);
  });

  it('converts loads to the requested unit', () => {
    const kgSets = makeSessionSets('2026-01-05', [{ load: 100, reps: 10, rir: 2 }], {
      workoutLogId: 'wl-1',
      unit: 'kg',
    });
    const series = exerciseSeries(kgSets, logs, 'leg-press', 'lb');
    expect(series[0]?.topLoad).toBeCloseTo(220.46, 1);
    expect(series[0]?.unit).toBe('lb');
  });

  it('estimates 1RM and flags reliability', () => {
    const series = exerciseSeries(sets, logs, 'leg-press', 'lb');
    expect(series[0]?.e1RM).toBeCloseTo(200, 1);
    expect(series[0]?.e1RMReliable).toBe(true);
    const highRep = makeSessionSets('2026-01-05', [{ load: 100, reps: 15, rir: 2 }], {
      workoutLogId: 'wl-1',
    });
    expect(exerciseSeries(highRep, logs, 'leg-press', 'lb')[0]?.e1RMReliable).toBe(false);
  });

  it('skips the 1RM estimate for timed work', () => {
    const timed = makeSessionSets('2026-01-05', [{ load: 0, reps: 40 }], { workoutLogId: 'wl-1' });
    const series = exerciseSeries(timed, logs, 'leg-press', 'lb', { isTimed: true });
    expect(series[0]?.e1RM).toBe(0);
    expect(series[0]?.e1RMReliable).toBe(false);
  });

  it('records the worst pain reported in a session', () => {
    const painful = makeSessionSets(
      '2026-01-05',
      [
        { load: 150, reps: 10, rir: 2, pain: 2 },
        { load: 150, reps: 9, rir: 2, pain: 5 },
      ],
      { workoutLogId: 'wl-1' },
    );
    expect(exerciseSeries(painful, logs, 'leg-press', 'lb')[0]?.painMax).toBe(5);
  });

  it('returns an empty series for an unknown exercise', () => {
    expect(exerciseSeries(sets, logs, 'squat', 'lb')).toEqual([]);
  });
});

describe('history: bests and trends', () => {
  it('finds personal bests', () => {
    const series = exerciseSeries(sets, logs, 'leg-press', 'lb');
    const bests = personalBests(series);
    expect(bests.heaviestLoad).toBe(155);
    expect(bests.bestE1RMDate).toBe('2026-01-12');
    expect(bests.bestE1RM).toBeGreaterThan(200);
  });

  it('only calls a meaningful jump a personal best', () => {
    const series = exerciseSeries(sets, logs, 'leg-press', 'lb');
    expect(isPersonalBest(series[0]!, [])).toBe(true);
    expect(isPersonalBest(series[1]!, series.slice(0, 1))).toBe(false);
    expect(isPersonalBest(series[2]!, series.slice(0, 2))).toBe(true);
  });

  it('measures change across a window', () => {
    const series = exerciseSeries(sets, logs, 'leg-press', 'lb');
    const delta = trendDelta(series, 4, '2026-01-12');
    expect(delta?.sessions).toBe(3);
    expect(delta?.loadChange).toBe(5);
    expect(delta?.e1rmChangePct).toBeGreaterThan(0);
  });

  it('returns nothing to compare when there is one session', () => {
    const series = exerciseSeries(sets.slice(0, 2), logs, 'leg-press', 'lb');
    expect(trendDelta(series, 4, '2026-01-12')).toBeNull();
  });
});

describe('history: last performance', () => {
  it('returns the most recent session working sets in order', () => {
    const last = lastPerformance(sets, logs, 'leg-press', 'lb');
    expect(last?.date).toBe('2026-01-12');
    expect(last?.sets.map((s) => s.load)).toEqual([155, 155]);
    expect(last?.sets.map((s) => s.reps)).toEqual([10, 9]);
  });

  it('is undefined when the exercise was never logged', () => {
    expect(lastPerformance(sets, logs, 'squat', 'lb')).toBeUndefined();
  });
});
