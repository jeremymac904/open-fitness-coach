import type { Exercise, PlannedExercise, Profile, SetLog, WorkoutLog } from '../src/types.js';
import { newId } from '../src/ids.js';

/** Test fixtures. All data here is made up and labeled as example data. */

export function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: 'profile-example',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    units: { weight: 'lb', length: 'in' },
    primaryGoal: 'muscle',
    goals: ['muscle'],
    experience: 'intermediate',
    scheduleDaysPerWeek: 3,
    sessionMinutes: 60,
    equipment: ['barbell', 'dumbbell', 'machine', 'cable', 'bench', 'rack', 'plates'],
    preferences: { liked: [], disliked: [] },
    limits: [],
    recovery: {},
    supplements: [],
    medications: [],
    flags: {
      minor: false,
      pregnant: false,
      eatingDisorderSigns: false,
      medicalCondition: false,
      clinicianLimits: false,
    },
    voice: 'calm',
    coachName: 'Coach',
    remindersOptIn: { training: false, meals: false, hydration: false, meds: false },
    onboarding: { completed: true, skipped: [] },
    ...overrides,
  };
}

export function makeExercise(overrides: Partial<Exercise> = {}): Exercise {
  return {
    id: 'leg-press',
    name: 'Leg press',
    pattern: 'squat',
    primaryMuscles: ['quads', 'glutes'],
    secondaryMuscles: ['hamstrings'],
    equipment: ['machine'],
    category: 'compound',
    isLowerBody: true,
    isTimed: false,
    unilateral: false,
    defaultRepRange: { min: 8, max: 12 },
    defaultRestSec: 150,
    cues: {
      setup: 'Feet mid-platform, lower back on the pad.',
      execution: ['Controlled depth', 'Do not let hips roll off the pad'],
      mistakes: ['Locking knees hard', 'Bouncing out of the bottom'],
      romTempo: 'Full comfortable depth, about 1 s up and 2 s down.',
    },
    substitutions: ['goblet-squat', 'hack-squat'],
    avoidTags: [],
    preferTags: ['supported'],
    ...overrides,
  };
}

export function makePlanned(overrides: Partial<PlannedExercise> = {}): PlannedExercise {
  return {
    exerciseId: 'leg-press',
    order: 1,
    workingSets: 3,
    repMin: 8,
    repMax: 12,
    effortTarget: { type: 'RIR', value: 2 },
    restSec: 150,
    cues: ['Controlled depth', 'Lower back stays on the pad'],
    substitutions: ['goblet-squat'],
    progressionRule: 'Double progression: top of range on all sets, then add weight.',
    ...overrides,
  };
}

export function makeSet(overrides: Partial<SetLog> = {}): SetLog {
  return {
    id: newId('set'),
    workoutLogId: 'wl-example',
    exerciseId: 'leg-press',
    setIndex: 1,
    type: 'working',
    load: 150,
    unit: 'lb',
    reps: 10,
    rir: 2,
    completed: true,
    ...overrides,
  };
}

export interface SetEntry {
  load: number;
  reps: number;
  rir?: number;
  rpe?: number;
  pain?: number;
  notes?: string;
}

/** Build a completed session's sets for one exercise, in logged order. */
export function makeSessionSets(
  date: string,
  entries: SetEntry[],
  opts: {
    exerciseId?: string;
    unit?: 'lb' | 'kg';
    type?: 'warmup' | 'working';
    variationNote?: string;
    workoutLogId?: string;
  } = {},
): SetLog[] {
  const exerciseId = opts.exerciseId ?? 'leg-press';
  const workoutLogId = opts.workoutLogId ?? `wl-${date}`;
  return entries.map((entry, index) =>
    makeSet({
      id: `set-${date}-${exerciseId}-${index + 1}`,
      workoutLogId,
      exerciseId,
      setIndex: index + 1,
      type: opts.type ?? 'working',
      unit: opts.unit ?? 'lb',
      load: entry.load,
      reps: entry.reps,
      rir: entry.rir,
      rpe: entry.rpe,
      pain0to10: entry.pain,
      notes: entry.notes,
      variationNote: opts.variationNote,
      completed: true,
      completedAt: `${date}T18:00:00.000Z`,
    }),
  );
}

export function makeWorkoutLog(overrides: Partial<WorkoutLog> = {}): WorkoutLog {
  return {
    id: 'wl-example',
    date: '2026-01-05',
    name: 'Full Body A',
    ...overrides,
  };
}
