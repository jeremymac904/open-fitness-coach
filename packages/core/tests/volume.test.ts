import { describe, expect, it } from 'vitest';
import {
  volumeGuidance,
  volumeLandmarks,
  volumeStatus,
  volumeTrend,
  weeklyVolume,
} from '../src/volume.js';
import type { Exercise, SetLog } from '../src/types.js';
import { makeExercise, makeSessionSets, makeSet } from './helpers.js';

const legPress = makeExercise();
const chestPress = makeExercise({
  id: 'chest-press',
  name: 'Chest press machine',
  pattern: 'horizontal_push',
  primaryMuscles: ['chest'],
  secondaryMuscles: ['shoulders', 'triceps'],
  equipment: ['machine'],
  isLowerBody: false,
});
const exercises = new Map<string, Exercise>([
  [legPress.id, legPress],
  [chestPress.id, chestPress],
]);

function working(exerciseId: string, date: string, count: number): SetLog[] {
  return makeSessionSets(
    date,
    Array.from({ length: count }, () => ({ load: 100, reps: 10, rir: 2 })),
    { exerciseId },
  );
}

describe('volume: weekly hard sets', () => {
  it('counts only completed working sets', () => {
    const sets: SetLog[] = [
      ...working('leg-press', '2026-01-05', 3),
      ...makeSessionSets('2026-01-05', [{ load: 50, reps: 10 }], {
        exerciseId: 'leg-press',
        type: 'warmup',
      }),
      makeSet({ id: 'incomplete', exerciseId: 'leg-press', completed: false }),
    ];
    const week = weeklyVolume(sets, exercises, '2026-01-05');
    expect(week.totalWorkingSets).toBe(3);
  });

  it('separates direct and indirect sets per muscle', () => {
    const sets = [
      ...working('leg-press', '2026-01-05', 3),
      ...working('chest-press', '2026-01-06', 3),
    ];
    const week = weeklyVolume(sets, exercises, '2026-01-05');
    const byMuscle = new Map(week.byMuscle.map((m) => [m.muscle, m]));
    expect(byMuscle.get('quads')?.directSets).toBe(3);
    expect(byMuscle.get('glutes')?.directSets).toBe(3);
    expect(byMuscle.get('hamstrings')?.directSets).toBe(0);
    expect(byMuscle.get('hamstrings')?.indirectSets).toBe(3);
    expect(byMuscle.get('chest')?.directSets).toBe(3);
    expect(byMuscle.get('shoulders')?.indirectSets).toBe(3);
    expect(byMuscle.get('triceps')?.indirectSets).toBe(3);
    expect(week.totalWorkingSets).toBe(6);
  });

  it('weights indirect sets at half', () => {
    const sets = working('leg-press', '2026-01-05', 4);
    const week = weeklyVolume(sets, exercises, '2026-01-05');
    const hamstrings = week.byMuscle.find((m) => m.muscle === 'hamstrings');
    expect(hamstrings?.weightedSets).toBe(2);
    const quads = week.byMuscle.find((m) => m.muscle === 'quads');
    expect(quads?.weightedSets).toBe(4);
  });

  it('keeps sets inside their own week', () => {
    const sets = [
      ...working('leg-press', '2026-01-11', 2),
      ...working('leg-press', '2026-01-12', 5),
    ];
    const first = weeklyVolume(sets, exercises, '2026-01-05');
    const second = weeklyVolume(sets, exercises, '2026-01-12');
    expect(first.totalWorkingSets).toBe(2);
    expect(second.totalWorkingSets).toBe(5);
    expect(first.weekEnd).toBe('2026-01-11');
  });

  it('reports sets for unknown exercises instead of counting them', () => {
    const sets = working('mystery-lift', '2026-01-05', 2);
    const week = weeklyVolume(sets, exercises, '2026-01-05');
    expect(week.totalWorkingSets).toBe(0);
    expect(week.unknownExerciseIds).toEqual(['mystery-lift']);
  });

  it('returns muscles sorted by weighted sets', () => {
    const sets = [
      ...working('leg-press', '2026-01-05', 3),
      ...working('chest-press', '2026-01-06', 1),
    ];
    const week = weeklyVolume(sets, exercises, '2026-01-05');
    expect(week.byMuscle[0]?.muscle).toBe('quads');
  });
});

describe('volume: landmarks and guidance', () => {
  it('uses the starting ranges from the knowledge base', () => {
    expect(volumeLandmarks('beginner')).toEqual({ min: 6, max: 10 });
    expect(volumeLandmarks('intermediate')).toEqual({ min: 10, max: 16 });
    expect(volumeLandmarks('advanced')).toEqual({ min: 12, max: 20 });
  });

  it('classifies weekly sets against the range', () => {
    expect(volumeStatus(4, 'beginner')).toBe('below');
    expect(volumeStatus(8, 'beginner')).toBe('within');
    expect(volumeStatus(14, 'beginner')).toBe('above');
  });

  it('explains what to do without shaming', () => {
    expect(volumeGuidance('below', 'beginner')).toMatch(/low end|add a set/i);
    expect(volumeGuidance('above', 'beginner')).toMatch(/performance|recover/i);
    expect(volumeGuidance('within', 'beginner')).toMatch(/keep|hold/i);
  });
});

describe('volume: trend', () => {
  it('returns one entry per week, oldest first, with empty weeks filled in', () => {
    const sets = [
      ...working('leg-press', '2026-01-05', 3),
      ...working('leg-press', '2026-01-19', 4),
    ];
    const trend = volumeTrend(sets, exercises, 3, '2026-01-19');
    expect(trend.map((w) => w.weekStart)).toEqual(['2026-01-05', '2026-01-12', '2026-01-19']);
    expect(trend.map((w) => w.totalWorkingSets)).toEqual([3, 0, 4]);
  });
});
