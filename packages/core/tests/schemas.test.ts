import { describe, expect, it } from 'vitest';
import {
  CheckInSchema,
  ExerciseSchema,
  ProfileSchema,
  ProgramSchema,
  SetLogSchema,
  WorkoutLogSchema,
} from '../src/schemas.js';
import { makeExercise, makePlanned, makeProfile, makeSet, makeWorkoutLog } from './helpers.js';

describe('schemas: profile', () => {
  it('accepts a complete profile', () => {
    expect(ProfileSchema.safeParse(makeProfile()).success).toBe(true);
  });

  it('rejects an impossible schedule', () => {
    expect(ProfileSchema.safeParse(makeProfile({ scheduleDaysPerWeek: 0 })).success).toBe(false);
    expect(ProfileSchema.safeParse(makeProfile({ scheduleDaysPerWeek: 8 })).success).toBe(false);
  });

  it('rejects a non-ISO timestamp', () => {
    expect(ProfileSchema.safeParse(makeProfile({ createdAt: 'yesterday' })).success).toBe(false);
  });

  it('rejects an unknown weight unit', () => {
    const bad = { ...makeProfile(), units: { weight: 'stone', length: 'in' } };
    expect(ProfileSchema.safeParse(bad).success).toBe(false);
  });

  it('defaults optional collections', () => {
    const parsed = ProfileSchema.parse({
      ...makeProfile(),
      supplements: undefined,
      preferences: undefined,
    });
    expect(parsed.supplements).toEqual([]);
    expect(parsed.preferences).toEqual({ liked: [], disliked: [] });
  });
});

describe('schemas: set log', () => {
  it('accepts a working set', () => {
    expect(SetLogSchema.safeParse(makeSet()).success).toBe(true);
  });

  it('rejects negative loads and reps', () => {
    expect(SetLogSchema.safeParse(makeSet({ load: -5 })).success).toBe(false);
    expect(SetLogSchema.safeParse(makeSet({ reps: -1 })).success).toBe(false);
  });

  it('rejects out-of-range effort and pain', () => {
    expect(SetLogSchema.safeParse(makeSet({ rir: 11 })).success).toBe(false);
    expect(SetLogSchema.safeParse(makeSet({ rpe: 11 })).success).toBe(false);
    expect(SetLogSchema.safeParse(makeSet({ pain0to10: 11 })).success).toBe(false);
  });

  it('requires an explicit unit on every set', () => {
    const bad = { ...makeSet(), unit: undefined };
    expect(SetLogSchema.safeParse(bad).success).toBe(false);
  });

  it('only allows warmup or working set types', () => {
    const bad = { ...makeSet(), type: 'top' };
    expect(SetLogSchema.safeParse(bad).success).toBe(false);
  });
});

describe('schemas: workout, exercise, program, check-in', () => {
  it('accepts a workout log with an ISO date', () => {
    expect(WorkoutLogSchema.safeParse(makeWorkoutLog()).success).toBe(true);
    expect(WorkoutLogSchema.safeParse(makeWorkoutLog({ date: '01-05-2026' })).success).toBe(false);
  });

  it('accepts an exercise with cues and substitutions', () => {
    expect(ExerciseSchema.safeParse(makeExercise()).success).toBe(true);
    expect(ExerciseSchema.safeParse(makeExercise({ primaryMuscles: [] })).success).toBe(false);
  });

  it('accepts a program with sessions', () => {
    const program = {
      id: 'program-example',
      name: 'Example 3-day full body',
      phase: 'Build',
      goal: 'muscle',
      startDate: '2026-01-05',
      weeks: 8,
      daysPerWeek: 3,
      sessionMinutes: 60,
      experience: 'beginner',
      source: 'seed',
      createdAt: '2026-01-01T00:00:00.000Z',
      rotation: ['A', 'B', 'A'],
      progression: 'Double progression.',
      deloadCriteria: 'Cluster of signals.',
      whatToLog: ['date', 'load', 'reps', 'RIR'],
      reviewCadence: 'Weekly check, fuller review at week 8.',
      sessions: [
        {
          id: 'session-a',
          programId: 'program-example',
          name: 'Full Body A',
          order: 1,
          estimatedMinutes: 50,
          exercises: [makePlanned()],
        },
      ],
    };
    expect(ProgramSchema.safeParse(program).success).toBe(true);
  });

  it('rejects a program whose rep range is inverted', () => {
    const planned = makePlanned({ repMin: 12, repMax: 8 });
    const session = {
      id: 's',
      programId: 'p',
      name: 'A',
      order: 1,
      estimatedMinutes: 30,
      exercises: [planned],
    };
    const program = {
      id: 'p',
      name: 'Bad',
      phase: 'Build',
      goal: 'muscle',
      startDate: '2026-01-05',
      weeks: 4,
      daysPerWeek: 1,
      sessionMinutes: 30,
      experience: 'beginner',
      source: 'generated',
      createdAt: '2026-01-01T00:00:00.000Z',
      rotation: ['A'],
      progression: '',
      deloadCriteria: '',
      whatToLog: [],
      reviewCadence: '',
      sessions: [session],
    };
    expect(ProgramSchema.safeParse(program).success).toBe(false);
  });

  it('keeps check-in ratings on the 1-10 scale', () => {
    expect(CheckInSchema.safeParse({ id: 'c1', date: '2026-01-05', energy: 7 }).success).toBe(true);
    expect(CheckInSchema.safeParse({ id: 'c1', date: '2026-01-05', energy: 12 }).success).toBe(
      false,
    );
  });
});
