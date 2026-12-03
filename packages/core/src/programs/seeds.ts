import { todayIso } from '../dates.js';
import type { Exercise, PlannedExercise, Program, Session } from '../types.js';
import { findExercise } from './exercises.js';

/**
 * The two example programs from programs/, structured so the app can run them.
 * They are generic examples, not personalized plans and not medical advice.
 * tests/programs.test.ts checks these structures against the markdown tables so
 * the two never drift apart.
 */

interface SeedRow {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  effortRir: number;
  restSec: number;
  cue: string;
  isTimed?: boolean;
}

function planned(row: SeedRow, order: number): PlannedExercise {
  const exercise: Exercise | undefined = findExercise(row.exerciseId);
  return {
    exerciseId: row.exerciseId,
    order,
    workingSets: row.sets,
    repMin: row.repMin,
    repMax: row.repMax,
    effortTarget: { type: 'RIR', value: row.effortRir },
    restSec: row.restSec,
    cues: [row.cue],
    substitutions: exercise?.substitutions ?? [],
    progressionRule: row.isTimed
      ? 'Add about 5 seconds per week while the last set still feels clean.'
      : 'Double progression: top of the range on all working sets, then add weight.',
    isTimed: row.isTimed ? true : undefined,
  };
}

function session(id: string, programId: string, name: string, order: number, rows: SeedRow[]): Session {
  const exercises = rows.map((row, index) => planned(row, index + 1));
  const seconds = exercises.reduce(
    (sum, item) => sum + item.workingSets * (item.restSec + 45),
    0,
  );
  return {
    id,
    programId,
    name,
    order,
    estimatedMinutes: Math.round(8 + seconds / 60),
    exercises,
  };
}

const PROGRESSION =
  'Double progression within the rep range: add reps with the same load; when every working set hits the top of the range at the target effort, add the smallest practical jump and drop back to the bottom of the range.';

function fullBodyBeginner(): Program {
  const programId = 'seed-3-day-full-body-beginner';
  return {
    id: programId,
    seedId: '3-day-full-body-beginner',
    name: 'Example: 3-day full body (beginner)',
    phase: 'Build',
    goal: 'muscle',
    startDate: todayIso(),
    weeks: 8,
    daysPerWeek: 3,
    sessionMinutes: 60,
    experience: 'beginner',
    source: 'seed',
    createdAt: new Date().toISOString(),
    rotation: ['Full Body A', 'Full Body B', 'Full Body A'],
    progression: PROGRESSION,
    deloadCriteria: 'Eight-week block, then a light week and a review.',
    whatToLog: [
      'Date, load and unit, reps and RIR for each working set',
      'Pain notes',
      'Bodyweight a few mornings per week',
    ],
    reviewCadence:
      'Every week (quick), and at week 8: what improved, what stalled, recovery, adjustments, next target.',
    notes: [
      'Generic example program. Not personalized. Not medical advice.',
      'Schedule: Mon / Wed / Fri, or any 3 non-consecutive days. 45-60 minutes.',
      'Effort: 3 RIR in weeks 1-2 (learn the movements), 2 RIR in weeks 3-6, 1-2 RIR in weeks 7-8 on the last set.',
      'Warm-up: 3-5 min easy movement, then 1-2 ramp-up sets on the first exercise. Warm-up sets do not count.',
      'Week 1: A, B, A. Week 2: B, A, B. Repeat.',
      'Substitutions: no leg press -> goblet squat or split squat; no cable machines -> dumbbell row or band pulldown; shoulder discomfort overhead -> landmine or incline press, or a machine with neutral grips; back discomfort hinging -> hip thrust or back extension in a pain-free range.',
    ],
    sessions: [
      session('seed-3fb-a', programId, 'Full Body A', 1, [
        {
          exerciseId: 'leg-press',
          sets: 3,
          repMin: 8,
          repMax: 12,
          effortRir: 2,
          restSec: 150,
          cue: 'Controlled depth, lower back stays on pad',
        },
        {
          exerciseId: 'chest-press-machine',
          sets: 3,
          repMin: 8,
          repMax: 12,
          effortRir: 2,
          restSec: 120,
          cue: 'Shoulder blades back and down',
        },
        {
          exerciseId: 'cable-row',
          sets: 3,
          repMin: 8,
          repMax: 12,
          effortRir: 2,
          restSec: 120,
          cue: "Lead with elbows, don't shrug",
        },
        {
          exerciseId: 'dumbbell-romanian-deadlift',
          sets: 2,
          repMin: 10,
          repMax: 12,
          effortRir: 3,
          restSec: 120,
          cue: 'Hips back, flat back, stop where hamstrings stretch',
        },
        {
          exerciseId: 'plank',
          sets: 2,
          repMin: 20,
          repMax: 40,
          effortRir: 3,
          restSec: 60,
          cue: 'Ribs down, glutes tight',
          isTimed: true,
        },
      ]),
      session('seed-3fb-b', programId, 'Full Body B', 2, [
        {
          exerciseId: 'goblet-squat',
          sets: 3,
          repMin: 8,
          repMax: 12,
          effortRir: 2,
          restSec: 120,
          cue: 'Elbows inside knees, chest up',
        },
        {
          exerciseId: 'lat-pulldown',
          sets: 3,
          repMin: 8,
          repMax: 12,
          effortRir: 2,
          restSec: 120,
          cue: 'Pull elbows to ribs',
        },
        {
          exerciseId: 'dumbbell-shoulder-press',
          sets: 3,
          repMin: 8,
          repMax: 12,
          effortRir: 2,
          restSec: 120,
          cue: 'Ribs down, press in a comfortable path',
        },
        {
          exerciseId: 'lying-leg-curl',
          sets: 2,
          repMin: 10,
          repMax: 15,
          effortRir: 1,
          restSec: 90,
          cue: 'Control the lowering',
        },
        {
          exerciseId: 'triceps-pressdown',
          sets: 2,
          repMin: 10,
          repMax: 15,
          effortRir: 1,
          restSec: 90,
          cue: 'Elbows pinned',
        },
      ]),
    ],
  };
}

function upperLower(): Program {
  const programId = 'seed-4-day-upper-lower';
  return {
    id: programId,
    seedId: '4-day-upper-lower',
    name: 'Example: 4-day upper/lower',
    phase: 'Build',
    goal: 'muscle',
    startDate: todayIso(),
    weeks: 6,
    daysPerWeek: 4,
    sessionMinutes: 70,
    experience: 'intermediate',
    source: 'seed',
    createdAt: new Date().toISOString(),
    rotation: ['Upper 1', 'Lower 1', 'Upper 2', 'Lower 2'],
    progression: PROGRESSION,
    deloadCriteria:
      'Six-week block plus a deload week: cut sets about 40% and stay at 4+ RIR.',
    whatToLog: [
      'Date, load and unit, reps and RIR for each working set',
      'Pain notes',
      'Bodyweight a few mornings per week',
    ],
    reviewCadence: 'Weekly check, and a fuller review at the end of the block.',
    notes: [
      'Generic example program. Not personalized. Not medical advice. Assumes a few months of consistent training and no active injuries limiting these movements.',
      'Schedule: Upper, Lower, rest, Upper, Lower (for example Mon/Tue/Thu/Fri). 55-70 minutes.',
      'Effort: 2-3 RIR in week 1, 1-2 RIR by weeks 4-5, and the last set of isolations can reach 0-1 RIR. Week 7 is the deload.',
      'Add a set to a lagging muscle only if recovery is good.',
      'Weekly hard sets per muscle (approx.): chest 5-6, back 8, quads 7-8, hamstrings 7-8, shoulders 5-6, arms 4-6 each.',
    ],
    sessions: [
      session('seed-4ul-upper-1', programId, 'Upper 1', 1, [
        {
          exerciseId: 'incline-dumbbell-press',
          sets: 3,
          repMin: 6,
          repMax: 10,
          effortRir: 1,
          restSec: 150,
          cue: 'Elbows about 45-60 degrees from torso',
        },
        {
          exerciseId: 'chest-supported-row',
          sets: 3,
          repMin: 6,
          repMax: 10,
          effortRir: 1,
          restSec: 150,
          cue: "Squeeze shoulder blades gently, don't shrug",
        },
        {
          exerciseId: 'machine-shoulder-press',
          sets: 2,
          repMin: 8,
          repMax: 12,
          effortRir: 1,
          restSec: 120,
          cue: "Don't flare ribs",
        },
        {
          exerciseId: 'lat-pulldown',
          sets: 2,
          repMin: 8,
          repMax: 12,
          effortRir: 1,
          restSec: 120,
          cue: 'Pull to upper chest',
        },
        {
          exerciseId: 'cable-curl',
          sets: 2,
          repMin: 10,
          repMax: 15,
          effortRir: 0,
          restSec: 90,
          cue: 'Control the lowering',
        },
        {
          exerciseId: 'triceps-pressdown',
          sets: 2,
          repMin: 10,
          repMax: 15,
          effortRir: 0,
          restSec: 90,
          cue: 'Elbows pinned',
        },
      ]),
      session('seed-4ul-lower-1', programId, 'Lower 1', 2, [
        {
          exerciseId: 'leg-press',
          sets: 3,
          repMin: 8,
          repMax: 12,
          effortRir: 1,
          restSec: 150,
          cue: 'Controlled depth',
        },
        {
          exerciseId: 'romanian-deadlift',
          sets: 3,
          repMin: 8,
          repMax: 10,
          effortRir: 2,
          restSec: 150,
          cue: 'Hips back, neutral spine',
        },
        {
          exerciseId: 'leg-extension',
          sets: 2,
          repMin: 10,
          repMax: 15,
          effortRir: 0,
          restSec: 90,
          cue: 'Squeeze at top',
        },
        {
          exerciseId: 'seated-leg-curl',
          sets: 2,
          repMin: 10,
          repMax: 15,
          effortRir: 0,
          restSec: 90,
          cue: 'Slow lowering',
        },
        {
          exerciseId: 'seated-calf-raise',
          sets: 3,
          repMin: 10,
          repMax: 15,
          effortRir: 1,
          restSec: 75,
          cue: 'Full stretch, pause at top',
        },
        {
          exerciseId: 'cable-crunch',
          sets: 2,
          repMin: 10,
          repMax: 15,
          effortRir: 1,
          restSec: 60,
          cue: "Brace, don't yank",
        },
      ]),
      session('seed-4ul-upper-2', programId, 'Upper 2', 3, [
        {
          exerciseId: 'chest-press-machine',
          sets: 3,
          repMin: 10,
          repMax: 15,
          effortRir: 1,
          restSec: 120,
          cue: 'Full stretch, smooth press',
        },
        {
          exerciseId: 'cable-row',
          sets: 3,
          repMin: 10,
          repMax: 15,
          effortRir: 1,
          restSec: 120,
          cue: 'Lead with elbows',
        },
        {
          exerciseId: 'lateral-raise',
          sets: 3,
          repMin: 12,
          repMax: 20,
          effortRir: 0,
          restSec: 75,
          cue: 'Lift to shoulder height, no swinging',
        },
        {
          exerciseId: 'pull-up',
          sets: 2,
          repMin: 6,
          repMax: 10,
          effortRir: 1,
          restSec: 120,
          cue: 'Full hang, controlled',
        },
        {
          exerciseId: 'overhead-triceps-extension',
          sets: 2,
          repMin: 10,
          repMax: 15,
          effortRir: 0,
          restSec: 90,
          cue: 'Stretch under load',
        },
        {
          exerciseId: 'hammer-curl',
          sets: 2,
          repMin: 10,
          repMax: 15,
          effortRir: 0,
          restSec: 90,
          cue: 'Neutral grip',
        },
      ]),
      session('seed-4ul-lower-2', programId, 'Lower 2', 4, [
        {
          exerciseId: 'split-squat',
          sets: 3,
          repMin: 8,
          repMax: 12,
          effortRir: 1,
          restSec: 120,
          cue: 'Torso upright, knee tracks toes',
        },
        {
          exerciseId: 'hip-thrust',
          sets: 3,
          repMin: 10,
          repMax: 15,
          effortRir: 1,
          restSec: 120,
          cue: 'Pause at top',
        },
        {
          exerciseId: 'lying-leg-curl',
          sets: 3,
          repMin: 10,
          repMax: 15,
          effortRir: 0,
          restSec: 90,
          cue: 'Control',
        },
        {
          exerciseId: 'leg-extension',
          sets: 2,
          repMin: 12,
          repMax: 20,
          effortRir: 0,
          restSec: 90,
          cue: 'Control',
        },
        {
          exerciseId: 'standing-calf-raise',
          sets: 3,
          repMin: 10,
          repMax: 15,
          effortRir: 1,
          restSec: 75,
          cue: 'Pause at stretch',
        },
      ]),
    ],
  };
}

export function seedPrograms(): Program[] {
  return [fullBodyBeginner(), upperLower()];
}

export function getSeedProgram(seedId: string): Program | undefined {
  return seedPrograms().find((program) => program.seedId === seedId);
}
