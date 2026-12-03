import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ProgramSchema } from '../src/schemas.js';
import {
  EXERCISES,
  EXERCISES_BY_PATTERN,
  equipmentPreset,
  findExercise,
  limitRulesFor,
} from '../src/programs/exercises.js';
import {
  chooseSplit,
  estimateSessionMinutes,
  generateProgram,
  programWeeklyVolume,
} from '../src/programs/generator.js';
import { programToMarkdown, renderSessionTable } from '../src/programs/markdown.js';
import { getSeedProgram, seedPrograms } from '../src/programs/seeds.js';
import type { Exercise, MovementPattern, Muscle, Program } from '../src/types.js';
import { makeProfile } from './helpers.js';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..');

const MAIN_PATTERNS: MovementPattern[] = [
  'squat',
  'hinge',
  'horizontal_push',
  'vertical_push',
  'horizontal_pull',
  'vertical_pull',
];

const fullGym = makeProfile({
  equipment: equipmentPreset('full_gym'),
  scheduleDaysPerWeek: 3,
  sessionMinutes: 60,
  experience: 'beginner',
});

function generate(overrides: Parameters<typeof makeProfile>[0] = {}, options = {}) {
  return generateProgram(makeProfile({ ...fullGym, ...overrides }), {
    startDate: '2026-01-05',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...options,
  });
}

function plannedExercises(
  program: Program,
): { exercise: Exercise; planned: Program['sessions'][number]['exercises'][number] }[] {
  const out: { exercise: Exercise; planned: Program['sessions'][number]['exercises'][number] }[] =
    [];
  for (const session of program.sessions) {
    for (const planned of session.exercises) {
      const exercise = findExercise(planned.exerciseId);
      expect(exercise, `unknown exercise ${planned.exerciseId}`).toBeDefined();
      out.push({ exercise: exercise!, planned });
    }
  }
  return out;
}

describe('exercise library', () => {
  it('has unique ids and valid references', () => {
    const ids = EXERCISES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const exercise of EXERCISES) {
      for (const sub of exercise.substitutions) {
        expect(findExercise(sub), `${exercise.id} -> ${sub}`).toBeDefined();
      }
      expect(exercise.primaryMuscles.length).toBeGreaterThan(0);
      expect(exercise.defaultRepRange.min).toBeLessThanOrEqual(exercise.defaultRepRange.max);
      expect(exercise.cues.setup.length).toBeGreaterThan(0);
      expect(exercise.cues.execution.length).toBeGreaterThan(0);
      expect(exercise.equipment.length).toBeGreaterThan(0);
    }
  });

  it('covers every movement pattern in the knowledge base menu', () => {
    const patterns: MovementPattern[] = [
      ...MAIN_PATTERNS,
      'quad_isolation',
      'hamstring_isolation',
      'calf',
      'biceps',
      'triceps',
      'shoulder_isolation',
      'core',
    ];
    for (const pattern of patterns) {
      expect(EXERCISES_BY_PATTERN.get(pattern)?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it('lets every equipment preset train every main pattern', () => {
    const presets = [
      'full_gym',
      'home_gym',
      'dumbbells_only',
      'bodyweight_only',
      'bands_only',
    ] as const;
    for (const preset of presets) {
      const available = equipmentPreset(preset);
      for (const pattern of MAIN_PATTERNS) {
        const options = (EXERCISES_BY_PATTERN.get(pattern) ?? []).filter((exercise) =>
          exercise.equipment.every((tag) => available.includes(tag)),
        );
        expect(options.length, `${preset} has no ${pattern}`).toBeGreaterThan(0);
      }
    }
  });

  it('maps limits to avoid and prefer tags', () => {
    const rules = limitRulesFor([{ area: 'low_back', note: 'disc irritation' }]);
    expect(rules.avoidTags).toContain('spinal_load');
    expect(rules.preferTags).toContain('supported');
    expect(rules.notes.join(' ')).toMatch(/back/i);
    expect(limitRulesFor([]).avoidTags).toEqual([]);
  });
});

describe('program generator: choosing a split', () => {
  it('uses full body for 2 and 3 days', () => {
    expect(chooseSplit(makeProfile({ scheduleDaysPerWeek: 2 })).id).toBe('full_body_2');
    expect(chooseSplit(makeProfile({ scheduleDaysPerWeek: 3, experience: 'beginner' })).id).toBe(
      'full_body_3',
    );
  });

  it('uses upper/lower for 4 days', () => {
    expect(chooseSplit(makeProfile({ scheduleDaysPerWeek: 4 })).id).toBe('upper_lower_4');
  });

  it('uses push/pull/legs for 5 and 6 days', () => {
    expect(chooseSplit(makeProfile({ scheduleDaysPerWeek: 5 })).id).toBe('ppl_5');
    expect(chooseSplit(makeProfile({ scheduleDaysPerWeek: 6 })).id).toBe('ppl_6');
  });

  it('honours an explicit split choice', () => {
    expect(chooseSplit(makeProfile({ scheduleDaysPerWeek: 3 }), 'upper_lower').id).toBe(
      'upper_lower_3',
    );
  });
});

describe('program generator: output', () => {
  it('produces a valid program with the requested number of days', () => {
    const program = generate();
    expect(ProgramSchema.safeParse(program).success).toBe(true);
    expect(program.source).toBe('generated');
    expect(program.daysPerWeek).toBe(3);
    expect(program.rotation).toHaveLength(3);
    expect(program.sessions.length).toBeGreaterThanOrEqual(2);
    expect(program.startDate).toBe('2026-01-05');
  });

  it('names upper and lower sessions for a 4-day program', () => {
    const program = generate({ scheduleDaysPerWeek: 4, experience: 'intermediate' });
    expect(program.sessions.map((s) => s.name)).toEqual([
      'Upper 1',
      'Lower 1',
      'Upper 2',
      'Lower 2',
    ]);
    expect(program.rotation).toHaveLength(4);
  });

  it('builds 5 and 6 day programs', () => {
    const five = generate({ scheduleDaysPerWeek: 5, experience: 'advanced' });
    expect(five.sessions).toHaveLength(5);
    expect(five.sessions.map((s) => s.name)).toEqual(['Push', 'Pull', 'Legs', 'Upper', 'Lower']);
    const six = generate({ scheduleDaysPerWeek: 6, experience: 'advanced' });
    expect(six.sessions).toHaveLength(6);
  });

  it('is deterministic for the same profile', () => {
    const a = generate();
    const b = generate();
    expect(a.sessions.map((s) => s.exercises.map((e) => e.exerciseId))).toEqual(
      b.sessions.map((s) => s.exercises.map((e) => e.exerciseId)),
    );
  });

  it('never repeats an exercise inside a session', () => {
    for (const days of [2, 3, 4, 5, 6]) {
      const program = generate({ scheduleDaysPerWeek: days, experience: 'intermediate' });
      for (const session of program.sessions) {
        const ids = session.exercises.map((e) => e.exerciseId);
        expect(new Set(ids).size).toBe(ids.length);
      }
    }
  });

  it('only uses equipment the person has', () => {
    const profile = makeProfile({
      equipment: equipmentPreset('dumbbells_only'),
      scheduleDaysPerWeek: 3,
      experience: 'beginner',
    });
    const program = generateProgram(profile, { startDate: '2026-01-05' });
    for (const { exercise } of plannedExercises(program)) {
      expect(exercise.equipment.every((tag) => profile.equipment.includes(tag))).toBe(true);
    }
  });

  it('avoids spinal loading for a low-back limit', () => {
    const program = generate({ limits: [{ area: 'low_back', note: 'disc irritation' }] });
    for (const { exercise } of plannedExercises(program)) {
      expect(exercise.avoidTags).not.toContain('spinal_load');
    }
    expect(program.notes?.join(' ')).toMatch(/back/i);
  });

  it('avoids overhead pressing for a shoulder limit', () => {
    const program = generate({ limits: [{ area: 'shoulder', note: 'pain overhead' }] });
    for (const { exercise } of plannedExercises(program)) {
      expect(exercise.avoidTags).not.toContain('overhead');
    }
  });

  it('avoids deep knee flexion for a knee limit', () => {
    const program = generate({ limits: [{ area: 'knee', note: 'pain in deep flexion' }] });
    for (const { exercise } of plannedExercises(program)) {
      expect(exercise.avoidTags).not.toContain('deep_knee_flexion');
    }
  });

  it('never schedules a disliked exercise', () => {
    const program = generate({
      preferences: { liked: [], disliked: ['Leg press', 'Lat pulldown'] },
    });
    for (const { exercise } of plannedExercises(program)) {
      expect(['Leg press', 'Lat pulldown']).not.toContain(exercise.name);
    }
  });

  it('offers like-for-like substitutions that fit the equipment', () => {
    const program = generate();
    for (const { exercise, planned } of plannedExercises(program)) {
      expect(planned.substitutions.length).toBeGreaterThan(0);
      for (const subId of planned.substitutions) {
        const sub = findExercise(subId);
        expect(sub).toBeDefined();
        expect(sub!.pattern).toBe(exercise.pattern);
        expect(sub!.equipment.every((tag) => fullGym.equipment.includes(tag))).toBe(true);
        expect(subId).not.toBe(planned.exerciseId);
      }
    }
  });

  it('never offers a substitution that needs equipment the person lacks', () => {
    const profile = makeProfile({ equipment: equipmentPreset('dumbbells_only') });
    const program = generateProgram(profile, { startDate: '2026-01-05' });
    for (const { exercise, planned } of plannedExercises(program)) {
      for (const subId of planned.substitutions) {
        const sub = findExercise(subId)!;
        expect(sub.pattern).toBe(exercise.pattern);
        expect(sub.equipment.every((tag) => profile.equipment.includes(tag))).toBe(true);
      }
    }
  });

  it('keeps sessions inside the time budget', () => {
    const program = generate({ sessionMinutes: 45 });
    for (const session of program.sessions) {
      expect(session.estimatedMinutes).toBeLessThanOrEqual(45);
      expect(session.exercises.length).toBeGreaterThanOrEqual(2);
    }
    expect(estimateSessionMinutes(program.sessions[0]!.exercises)).toBe(
      program.sessions[0]!.estimatedMinutes,
    );
  });

  it('keeps weekly volume near the starting range for the level', () => {
    const program = generate();
    const weekly = programWeeklyVolume(program, EXERCISES);
    for (const muscle of ['chest', 'back', 'quads', 'hamstrings'] as Muscle[]) {
      expect(weekly[muscle] ?? 0, muscle).toBeGreaterThanOrEqual(6);
    }
    for (const [muscle, sets] of Object.entries(weekly)) {
      expect(sets, muscle).toBeLessThanOrEqual(12);
    }
    expect(program.notes?.join(' ')).toMatch(/hard sets per muscle/i);
  });

  it('starts beginners away from failure', () => {
    const program = generate({ experience: 'beginner' });
    for (const { exercise, planned } of plannedExercises(program)) {
      if (exercise.category === 'compound') {
        expect(planned.effortTarget).toEqual({ type: 'RIR', value: 3 });
      }
    }
  });

  it('includes warm-up, progression, deload, logging and review guidance', () => {
    const program = generate();
    expect(program.progression).toMatch(/double progression/i);
    expect(program.deloadCriteria).toMatch(/2\+ sessions|cluster/i);
    expect(program.whatToLog.join(' ')).toMatch(/RIR/);
    expect(program.notes?.join(' ')).toMatch(/warm-up/i);
    expect(program.reviewCadence).toMatch(/week/i);
  });

  it('flags the first week as calibration', () => {
    expect(generate().notes?.join(' ')).toMatch(/calibration/i);
  });
});

describe('seed programs', () => {
  const seeds = seedPrograms();

  it('returns the two example programs from programs/', () => {
    expect(seeds).toHaveLength(2);
    expect(seeds.map((s) => s.seedId)).toEqual(['3-day-full-body-beginner', '4-day-upper-lower']);
    for (const seed of seeds) {
      expect(ProgramSchema.safeParse(seed).success).toBe(true);
      expect(seed.source).toBe('seed');
      expect(seed.name).toMatch(/example/i);
    }
  });

  it('uses library exercises', () => {
    for (const seed of seeds) {
      for (const { exercise } of plannedExercises(seed)) {
        expect(exercise.id).toBeTruthy();
      }
    }
  });

  it('can be fetched by id', () => {
    expect(getSeedProgram('4-day-upper-lower')?.daysPerWeek).toBe(4);
    expect(getSeedProgram('nope')).toBeUndefined();
  });
});

interface ParsedRow {
  exercise: string;
  sets: number;
  reps: { min: number; max: number };
  effort?: { min: number; max: number };
  rest: { min: number; max: number };
  cue: string;
}

function parseMarkdownTables(markdown: string): { heading: string; rows: ParsedRow[] }[] {
  const tables: { heading: string; rows: ParsedRow[] }[] = [];
  let heading = '';
  let rows: ParsedRow[] = [];
  for (const line of markdown.split('\n')) {
    const headingMatch = line.match(/^##\s+(.*)$/);
    if (headingMatch) {
      if (rows.length > 0) tables.push({ heading, rows });
      heading = headingMatch[1]!.trim();
      rows = [];
      continue;
    }
    if (!line.startsWith('|')) continue;
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.every((cell) => /^-+$/.test(cell))) continue;
    if (cells[0]?.toLowerCase() === 'exercise') continue;
    const repsMatch = cells[2]!.match(/(\d+)\s*-\s*(\d+)/);
    const restMatch = cells[4]!.match(/(\d+)(?:\s*-\s*(\d+))?\s*(min|s)/i);
    const effortMatch = cells[3]!.match(/(\d+)(?:\s*-\s*(\d+))?\s*RIR/i);
    if (!repsMatch || !restMatch) continue;
    const restUnit = restMatch[3]!.toLowerCase() === 'min' ? 60 : 1;
    rows.push({
      exercise: cells[0]!,
      sets: Number(cells[1]),
      reps: { min: Number(repsMatch[1]), max: Number(repsMatch[2]) },
      effort: effortMatch
        ? {
            min: Number(effortMatch[1]),
            max: effortMatch[2] ? Number(effortMatch[2]) : Number(effortMatch[1]),
          }
        : undefined,
      rest: {
        min: Number(restMatch[1]) * restUnit,
        max: restMatch[2] ? Number(restMatch[2]) * restUnit : Number(restMatch[1]) * restUnit,
      },
      cue: cells[5] ?? '',
    });
  }
  if (rows.length > 0) tables.push({ heading, rows });
  return tables;
}

function normalizeText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s*\([^)]*\)/g, '')
    .split(' or ')[0]!
    .replace(/\s+/g, ' ')
    .trim();
}

function expectSeedMatchesMarkdown(seed: Program, file: string): void {
  const markdown = readFileSync(join(repoRoot, 'programs', file), 'utf8');
  const tables = parseMarkdownTables(markdown);
  expect(tables.length).toBe(seed.sessions.length);
  seed.sessions.forEach((session, index) => {
    const table = tables[index]!;
    expect(session.exercises).toHaveLength(table.rows.length);
    session.exercises.forEach((planned, rowIndex) => {
      const row = table.rows[rowIndex]!;
      const exercise = findExercise(planned.exerciseId)!;
      const names = [exercise.name, ...(exercise.aliases ?? [])].map(normalizeName);
      expect(names).toContain(normalizeName(row.exercise));
      expect(planned.workingSets).toBe(row.sets);
      expect(planned.repMin).toBe(row.reps.min);
      expect(planned.repMax).toBe(row.reps.max);
      expect(planned.restSec).toBeGreaterThanOrEqual(row.rest.min);
      expect(planned.restSec).toBeLessThanOrEqual(row.rest.max);
      expect(normalizeText(planned.cues[0] ?? '')).toBe(normalizeText(row.cue));
      if (row.effort) {
        expect(planned.effortTarget.value).toBeGreaterThanOrEqual(row.effort.min);
        expect(planned.effortTarget.value).toBeLessThanOrEqual(row.effort.max);
      }
    });
  });
}

describe('seed programs match the markdown in programs/', () => {
  it('3-day full body beginner', () => {
    const seed = getSeedProgram('3-day-full-body-beginner')!;
    expectSeedMatchesMarkdown(seed, '3-day-full-body-beginner.md');
    expect(seed.weeks).toBe(8);
    expect(seed.daysPerWeek).toBe(3);
    expect(seed.experience).toBe('beginner');
  });

  it('4-day upper/lower', () => {
    const seed = getSeedProgram('4-day-upper-lower')!;
    expectSeedMatchesMarkdown(seed, '4-day-upper-lower.md');
    expect(seed.weeks).toBe(6);
    expect(seed.daysPerWeek).toBe(4);
    expect(seed.experience).toBe('intermediate');
  });
});

describe('program markdown', () => {
  const seed = getSeedProgram('3-day-full-body-beginner')!;

  it('uses the workout table format from the knowledge base', () => {
    const markdown = programToMarkdown(seed, EXERCISES);
    expect(markdown).toContain('| Exercise | Working sets | Reps | RIR/RPE | Rest | Key cue |');
    expect(markdown).toContain('| Leg press | 3 | 8-12 |');
    expect(markdown).toMatch(/warm-up/i);
    expect(markdown).toMatch(/what to log/i);
    expect(markdown).toMatch(/not medical advice/i);
  });

  it('renders every session and substitution', () => {
    const markdown = programToMarkdown(seed, EXERCISES);
    for (const session of seed.sessions) {
      expect(markdown).toContain(`## ${session.name}`);
    }
    expect(markdown).toMatch(/Goblet squat/);
  });

  it('renders a single session table', () => {
    const table = renderSessionTable(seed.sessions[0]!, EXERCISES);
    expect(table.split('\n').filter((line) => line.startsWith('|')).length).toBe(
      seed.sessions[0]!.exercises.length + 2,
    );
  });
});
