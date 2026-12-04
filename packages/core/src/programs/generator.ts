import { todayIso } from '../dates.js';
import { effortTargetFor } from '../effort.js';
import { newId } from '../ids.js';
import { volumeLandmarks } from '../volume.js';
import type {
  Exercise,
  ExperienceLevel,
  Goal,
  MovementPattern,
  Muscle,
  PlannedExercise,
  Profile,
  Program,
  Session,
} from '../types.js';
import { EXERCISES, EXERCISES_BY_PATTERN, findExercise, limitRulesFor, type LimitRules } from './exercises.js';

/**
 * Rule-based program generator.
 *
 * It follows knowledge/training/programming-principles.md: choose a split from
 * days per week, pick exercises that fit the equipment and limits, start at the
 * low end of the volume range, keep sessions inside the time budget, and state
 * progression, deload and logging rules explicitly. No AI is involved.
 */

export interface GenerateOptions {
  startDate?: string;
  createdAt?: string;
  weeks?: number;
  split?: 'auto' | 'full_body' | 'upper_lower' | 'ppl';
  goal?: Goal;
}

type Role = 'main' | 'secondary' | 'accessory';

interface SlotTemplate {
  pattern: MovementPattern;
  role: Role;
  sets: number;
  priority: number;
  repRange?: { min: number; max: number };
}

interface SessionTemplate {
  name: string;
  slots: SlotTemplate[];
}

export interface SplitTemplate {
  id: string;
  name: string;
  daysPerWeek: number;
  sessions: SessionTemplate[];
  rotation: string[];
  rotationNote?: string;
}

interface DraftSlot {
  pattern: MovementPattern;
  role: Role;
  priority: number;
  sets: number;
  exercise: Exercise;
  repRange: { min: number; max: number };
  restSec: number;
}

interface DraftSession {
  name: string;
  slots: DraftSlot[];
}

const WORK_SECONDS_PER_SET = 45;
const WARMUP_MINUTES = 8;
const MIN_EXERCISES_PER_SESSION = 2;
const MAX_SETS: Record<Role, number> = { main: 5, secondary: 5, accessory: 4 };
const MIN_SETS: Record<Role, number> = { main: 2, secondary: 2, accessory: 1 };
const ROLE_RANK: Record<Role, number> = { accessory: 0, secondary: 1, main: 2 };

const FULL_BODY_A: SessionTemplate = {
  name: 'Full Body A',
  slots: [
    { pattern: 'squat', role: 'main', sets: 3, priority: 1 },
    { pattern: 'horizontal_push', role: 'main', sets: 3, priority: 2 },
    { pattern: 'horizontal_pull', role: 'main', sets: 3, priority: 3 },
    { pattern: 'hinge', role: 'secondary', sets: 3, priority: 4 },
    { pattern: 'core', role: 'accessory', sets: 2, priority: 6 },
  ],
};

const FULL_BODY_B: SessionTemplate = {
  name: 'Full Body B',
  slots: [
    { pattern: 'squat', role: 'main', sets: 3, priority: 1 },
    { pattern: 'vertical_pull', role: 'main', sets: 3, priority: 2 },
    { pattern: 'vertical_push', role: 'main', sets: 3, priority: 3 },
    { pattern: 'hamstring_isolation', role: 'secondary', sets: 3, priority: 4 },
    { pattern: 'triceps', role: 'accessory', sets: 2, priority: 5 },
    { pattern: 'shoulder_isolation', role: 'accessory', sets: 2, priority: 6 },
  ],
};

const FULL_BODY_C: SessionTemplate = {
  name: 'Full Body C',
  slots: [
    { pattern: 'hinge', role: 'main', sets: 3, priority: 1 },
    { pattern: 'horizontal_push', role: 'secondary', sets: 3, priority: 2 },
    { pattern: 'horizontal_pull', role: 'secondary', sets: 3, priority: 3 },
    { pattern: 'quad_isolation', role: 'accessory', sets: 2, priority: 4 },
    { pattern: 'biceps', role: 'accessory', sets: 2, priority: 5 },
    { pattern: 'core', role: 'accessory', sets: 2, priority: 6 },
  ],
};

const UPPER_HEAVY: SessionTemplate = {
  name: 'Upper 1',
  slots: [
    { pattern: 'horizontal_push', role: 'main', sets: 3, priority: 1, repRange: { min: 6, max: 10 } },
    { pattern: 'horizontal_pull', role: 'main', sets: 3, priority: 2, repRange: { min: 6, max: 10 } },
    { pattern: 'vertical_push', role: 'secondary', sets: 2, priority: 3, repRange: { min: 8, max: 12 } },
    { pattern: 'vertical_pull', role: 'secondary', sets: 2, priority: 4, repRange: { min: 8, max: 12 } },
    { pattern: 'biceps', role: 'accessory', sets: 2, priority: 5 },
    { pattern: 'triceps', role: 'accessory', sets: 2, priority: 6 },
  ],
};

const LOWER_HEAVY: SessionTemplate = {
  name: 'Lower 1',
  slots: [
    { pattern: 'squat', role: 'main', sets: 3, priority: 1, repRange: { min: 8, max: 12 } },
    { pattern: 'hinge', role: 'main', sets: 3, priority: 2, repRange: { min: 8, max: 10 } },
    { pattern: 'quad_isolation', role: 'accessory', sets: 2, priority: 3 },
    { pattern: 'hamstring_isolation', role: 'accessory', sets: 2, priority: 4 },
    { pattern: 'calf', role: 'accessory', sets: 3, priority: 5 },
    { pattern: 'core', role: 'accessory', sets: 2, priority: 6 },
  ],
};

const UPPER_VOLUME: SessionTemplate = {
  name: 'Upper 2',
  slots: [
    { pattern: 'horizontal_push', role: 'secondary', sets: 3, priority: 1, repRange: { min: 10, max: 15 } },
    { pattern: 'horizontal_pull', role: 'secondary', sets: 3, priority: 2, repRange: { min: 10, max: 15 } },
    { pattern: 'shoulder_isolation', role: 'accessory', sets: 3, priority: 3, repRange: { min: 12, max: 20 } },
    { pattern: 'vertical_pull', role: 'secondary', sets: 2, priority: 4, repRange: { min: 6, max: 10 } },
    { pattern: 'triceps', role: 'accessory', sets: 2, priority: 5 },
    { pattern: 'biceps', role: 'accessory', sets: 2, priority: 6 },
  ],
};

const LOWER_VOLUME: SessionTemplate = {
  name: 'Lower 2',
  slots: [
    { pattern: 'squat', role: 'main', sets: 3, priority: 1, repRange: { min: 8, max: 12 } },
    { pattern: 'hinge', role: 'secondary', sets: 3, priority: 2, repRange: { min: 10, max: 15 } },
    { pattern: 'hamstring_isolation', role: 'accessory', sets: 3, priority: 3 },
    { pattern: 'quad_isolation', role: 'accessory', sets: 2, priority: 4, repRange: { min: 12, max: 20 } },
    { pattern: 'calf', role: 'accessory', sets: 3, priority: 5 },
  ],
};

const PUSH: SessionTemplate = {
  name: 'Push',
  slots: [
    { pattern: 'horizontal_push', role: 'main', sets: 3, priority: 1 },
    { pattern: 'vertical_push', role: 'main', sets: 3, priority: 2 },
    { pattern: 'shoulder_isolation', role: 'accessory', sets: 3, priority: 3, repRange: { min: 12, max: 20 } },
    { pattern: 'triceps', role: 'accessory', sets: 3, priority: 4 },
  ],
};

const PULL: SessionTemplate = {
  name: 'Pull',
  slots: [
    { pattern: 'horizontal_pull', role: 'main', sets: 3, priority: 1 },
    { pattern: 'vertical_pull', role: 'main', sets: 3, priority: 2 },
    { pattern: 'biceps', role: 'accessory', sets: 3, priority: 3 },
    { pattern: 'core', role: 'accessory', sets: 2, priority: 4 },
  ],
};

const LEGS: SessionTemplate = {
  name: 'Legs',
  slots: [
    { pattern: 'squat', role: 'main', sets: 3, priority: 1 },
    { pattern: 'hinge', role: 'main', sets: 3, priority: 2 },
    { pattern: 'quad_isolation', role: 'accessory', sets: 2, priority: 3 },
    { pattern: 'hamstring_isolation', role: 'accessory', sets: 2, priority: 4 },
    { pattern: 'calf', role: 'accessory', sets: 3, priority: 5 },
    { pattern: 'core', role: 'accessory', sets: 2, priority: 6 },
  ],
};

function rename(template: SessionTemplate, name: string): SessionTemplate {
  return { ...template, name };
}

function fullBody3(level: ExperienceLevel): SplitTemplate {
  if (level === 'beginner') {
    return {
      id: 'full_body_3',
      name: 'full body',
      daysPerWeek: 3,
      sessions: [FULL_BODY_A, FULL_BODY_B],
      rotation: ['Full Body A', 'Full Body B', 'Full Body A'],
      rotationNote: 'Week 1: A, B, A. Week 2: B, A, B. Repeat, so each session gets equal time.',
    };
  }
  return {
    id: 'full_body_3',
    name: 'full body',
    daysPerWeek: 3,
    sessions: [FULL_BODY_A, FULL_BODY_B, FULL_BODY_C],
    rotation: ['Full Body A', 'Full Body B', 'Full Body C'],
  };
}

const FULL_BODY_2: SplitTemplate = {
  id: 'full_body_2',
  name: 'full body',
  daysPerWeek: 2,
  sessions: [FULL_BODY_A, FULL_BODY_B],
  rotation: ['Full Body A', 'Full Body B'],
};

const UPPER_LOWER_3: SplitTemplate = {
  id: 'upper_lower_3',
  name: 'upper/lower/full',
  daysPerWeek: 3,
  sessions: [
    rename(UPPER_HEAVY, 'Upper'),
    rename(LOWER_HEAVY, 'Lower'),
    {
      name: 'Full',
      slots: [
        { pattern: 'squat', role: 'main', sets: 3, priority: 1 },
        { pattern: 'horizontal_push', role: 'main', sets: 3, priority: 2 },
        { pattern: 'horizontal_pull', role: 'main', sets: 3, priority: 3 },
        { pattern: 'shoulder_isolation', role: 'accessory', sets: 2, priority: 4 },
        { pattern: 'core', role: 'accessory', sets: 2, priority: 5 },
      ],
    },
  ],
  rotation: ['Upper', 'Lower', 'Full'],
};

const UPPER_LOWER_4: SplitTemplate = {
  id: 'upper_lower_4',
  name: 'upper/lower',
  daysPerWeek: 4,
  sessions: [UPPER_HEAVY, LOWER_HEAVY, UPPER_VOLUME, LOWER_VOLUME],
  rotation: ['Upper 1', 'Lower 1', 'Upper 2', 'Lower 2'],
};

const PPL_5: SplitTemplate = {
  id: 'ppl_5',
  name: 'push/pull/legs hybrid',
  daysPerWeek: 5,
  sessions: [PUSH, PULL, LEGS, rename(UPPER_HEAVY, 'Upper'), rename(LOWER_HEAVY, 'Lower')],
  rotation: ['Push', 'Pull', 'Legs', 'Upper', 'Lower'],
  rotationNote: 'Five days is a lot of volume. Only keep it if recovery and schedule allow.',
};

const PPL_6: SplitTemplate = {
  id: 'ppl_6',
  name: 'push/pull/legs',
  daysPerWeek: 6,
  sessions: [
    rename(PUSH, 'Push A'),
    rename(PULL, 'Pull A'),
    rename(LEGS, 'Legs A'),
    rename(UPPER_VOLUME, 'Push B'),
    rename(PULL, 'Pull B'),
    rename(LOWER_VOLUME, 'Legs B'),
  ],
  rotation: ['Push A', 'Pull A', 'Legs A', 'Push B', 'Pull B', 'Legs B'],
  rotationNote: 'Six days is only for people who recover well and keep the effort honest.',
};

export function chooseSplit(
  profile: Profile,
  preferred: GenerateOptions['split'] = 'auto',
): SplitTemplate {
  const days = Math.min(6, Math.max(2, profile.scheduleDaysPerWeek));
  if (preferred === 'upper_lower') return days <= 3 ? UPPER_LOWER_3 : UPPER_LOWER_4;
  if (preferred === 'ppl') return days >= 6 ? PPL_6 : PPL_5;
  if (preferred === 'full_body') return days <= 2 ? FULL_BODY_2 : fullBody3(profile.experience);
  if (days === 2) return FULL_BODY_2;
  if (days === 3) return fullBody3(profile.experience);
  if (days === 4) return UPPER_LOWER_4;
  if (days === 5) return PPL_5;
  return PPL_6;
}

export function estimateSessionMinutes(exercises: PlannedExercise[]): number {
  const seconds = exercises.reduce(
    (sum, planned) => sum + planned.workingSets * (planned.restSec + WORK_SECONDS_PER_SET),
    0,
  );
  return Math.round(WARMUP_MINUTES + seconds / 60);
}

function estimateDraftMinutes(slots: DraftSlot[]): number {
  const seconds = slots.reduce(
    (sum, slot) => sum + slot.sets * (slot.restSec + WORK_SECONDS_PER_SET),
    0,
  );
  return Math.round(WARMUP_MINUTES + seconds / 60);
}

function repRangeFor(
  template: SlotTemplate,
  exercise: Exercise,
  level: ExperienceLevel,
  goal: Goal,
): { min: number; max: number } {
  if (template.repRange) return template.repRange;
  if (exercise.isTimed) return { min: 30, max: 45 };
  if (exercise.category === 'core') return { min: 10, max: 15 };
  if (template.role === 'main') {
    if (goal === 'strength') return level === 'beginner' ? { min: 6, max: 8 } : { min: 4, max: 6 };
    return level === 'beginner' ? { min: 8, max: 12 } : { min: 6, max: 10 };
  }
  if (template.role === 'secondary') return { min: 8, max: 12 };
  if (template.pattern === 'shoulder_isolation' || template.pattern === 'calf') {
    return { min: 12, max: 20 };
  }
  return { min: 10, max: 15 };
}

function restFor(template: SlotTemplate, exercise: Exercise): number {
  if (template.role === 'main' && exercise.category === 'compound') {
    return Math.max(exercise.defaultRestSec, 150);
  }
  if (template.role === 'accessory') return Math.min(exercise.defaultRestSec, 120);
  return exercise.defaultRestSec;
}

function fitsEquipment(exercise: Exercise, available: string[]): boolean {
  return exercise.equipment.every((tag) => available.includes(tag));
}

function scoreExercise(
  exercise: Exercise,
  role: Role,
  profile: Profile,
  rules: LimitRules,
  goal: Goal,
  usedInProgram: Set<string>,
  usedInSession: Set<string>,
): number {
  let score = 10;
  const primary = exercise.equipment[0];
  const level = profile.experience;
  if (level === 'beginner') {
    if (primary === 'machine' || primary === 'cable') score += 3;
    else if (primary === 'dumbbell') score += 2;
    else if (primary === 'bodyweight') score += 1;
    else if (primary === 'barbell' || primary === 'kettlebell') score -= 1;
  } else if (level === 'intermediate') {
    if (primary === 'machine' || primary === 'cable' || primary === 'dumbbell') score += 2;
    else if (primary === 'barbell') score += 1;
  } else {
    if (primary === 'barbell' || primary === 'dumbbell') score += 2;
    else if (primary === 'machine' || primary === 'cable') score += 1;
  }
  if (exercise.avoidTags.includes('skill_heavy')) {
    score -= level === 'beginner' ? 5 : level === 'intermediate' ? 2 : 0;
  }
  for (const tag of rules.preferTags) {
    if (exercise.preferTags.includes(tag)) score += 2;
  }
  if (exercise.category === 'compound' && role === 'main') score += 2;
  if (exercise.category === 'isolation' && role === 'accessory') score += 1;
  if (goal === 'strength' && role === 'main' && exercise.equipment.includes('barbell')) score += 2;
  if (!usedInProgram.has(exercise.id)) score += 3;
  if (usedInSession.has(exercise.id)) score -= 100;
  const liked = profile.preferences.liked.map((name) => name.toLowerCase());
  if (liked.includes(exercise.name.toLowerCase())) score += 5;
  return score;
}

function selectExercise(
  template: SlotTemplate,
  profile: Profile,
  rules: LimitRules,
  goal: Goal,
  usedInProgram: Set<string>,
  usedInSession: Set<string>,
): Exercise | undefined {
  const disliked = profile.preferences.disliked.map((name) => name.toLowerCase());
  const candidates = (EXERCISES_BY_PATTERN.get(template.pattern) ?? []).filter(
    (exercise) =>
      fitsEquipment(exercise, profile.equipment) &&
      !exercise.avoidTags.some((tag) => rules.avoidTags.includes(tag)) &&
      !disliked.includes(exercise.name.toLowerCase()),
  );
  if (candidates.length === 0) return undefined;
  const scored = candidates.map((exercise) => ({
    exercise,
    score: scoreExercise(
      exercise,
      template.role,
      profile,
      rules,
      goal,
      usedInProgram,
      usedInSession,
    ),
  }));
  scored.sort((a, b) => b.score - a.score || a.exercise.id.localeCompare(b.exercise.id));
  return scored[0]!.exercise;
}

function substitutionsFor(exercise: Exercise, profile: Profile, rules: LimitRules): string[] {
  const candidates = (EXERCISES_BY_PATTERN.get(exercise.pattern) ?? []).filter(
    (option) =>
      option.id !== exercise.id &&
      fitsEquipment(option, profile.equipment) &&
      !option.avoidTags.some((tag) => rules.avoidTags.includes(tag)),
  );
  return candidates
    .map((option) => ({
      option,
      score:
        (option.equipment[0] === 'machine' || option.equipment[0] === 'cable' ? 2 : 0) +
        (option.preferTags.includes('supported') ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score || a.option.id.localeCompare(b.option.id))
    .slice(0, 3)
    .map((entry) => entry.option.id);
}

function notesFor(exercise: Exercise): string | undefined {
  const parts: string[] = [];
  if (exercise.equipment.includes('dumbbell')) parts.push('Log dumbbell weight per hand.');
  if (exercise.unilateral) parts.push('Per side.');
  if (exercise.isTimed) parts.push('Timed hold: log seconds.');
  return parts.length > 0 ? parts.join(' ') : undefined;
}

function weeklyFromDrafts(drafts: DraftSession[], rotation: string[]): Map<Muscle, number> {
  const times = new Map<string, number>();
  for (const name of rotation) times.set(name, (times.get(name) ?? 0) + 1);
  const weekly = new Map<Muscle, number>();
  for (const draft of drafts) {
    const count = times.get(draft.name) ?? 1;
    for (const slot of draft.slots) {
      for (const muscle of slot.exercise.primaryMuscles) {
        weekly.set(muscle, (weekly.get(muscle) ?? 0) + slot.sets * count);
      }
    }
  }
  return weekly;
}

interface Candidate {
  session: DraftSession;
  slot: DraftSlot;
  times: number;
}

function collectCandidates(
  drafts: DraftSession[],
  rotation: string[],
  muscle: Muscle,
  predicate: (slot: DraftSlot) => boolean,
): Candidate[] {
  const out: Candidate[] = [];
  for (const session of drafts) {
    const times = rotation.filter((name) => name === session.name).length || 1;
    for (const slot of session.slots) {
      if (!slot.exercise.primaryMuscles.includes(muscle)) continue;
      if (!predicate(slot)) continue;
      out.push({ session, slot, times });
    }
  }
  out.sort(
    (a, b) =>
      ROLE_RANK[a.slot.role] - ROLE_RANK[b.slot.role] ||
      b.times - a.times ||
      a.slot.priority - b.slot.priority,
  );
  return out;
}

/**
 * Nudge sets toward the starting volume range for the level: add a set for the
 * muscle that is furthest below the range, and take one set off a muscle that is
 * above it. It never drops a main lift below two sets.
 */
function balanceVolume(
  drafts: DraftSession[],
  rotation: string[],
  level: ExperienceLevel,
  budget: number,
): void {
  const { min, max } = volumeLandmarks(level);

  for (let pass = 0; pass < 8; pass += 1) {
    const weekly = weeklyFromDrafts(drafts, rotation);
    let target: Muscle | undefined;
    let deficit = 0;
    for (const [muscle, sets] of weekly) {
      const gap = min - sets;
      if (gap > deficit) {
        deficit = gap;
        target = muscle;
      }
    }
    if (!target) break;
    const candidates = collectCandidates(
      drafts,
      rotation,
      target,
      (slot) => slot.sets < MAX_SETS[slot.role],
    );
    const fitting = candidates.find(
      (candidate) =>
        estimateDraftMinutes(candidate.session.slots) +
          Math.ceil((candidate.slot.restSec + WORK_SECONDS_PER_SET) / 60) <=
        budget,
    );
    if (!fitting) break;
    fitting.slot.sets += 1;
  }

  const weekly = weeklyFromDrafts(drafts, rotation);
  for (const [muscle, sets] of weekly) {
    if (sets <= max) continue;
    const candidates = collectCandidates(
      drafts,
      rotation,
      muscle,
      (slot) => slot.sets > MIN_SETS[slot.role],
    );
    const chosen = candidates[0];
    if (chosen) chosen.slot.sets -= 1;
  }
}

function trimToBudget(session: DraftSession, budget: number): string[] {
  const notes: string[] = [];
  const accessories = session.slots
    .filter((slot) => slot.role === 'accessory')
    .sort((a, b) => b.priority - a.priority);
  for (const slot of accessories) {
    if (estimateDraftMinutes(session.slots) <= budget) break;
    if (session.slots.length <= MIN_EXERCISES_PER_SESSION) break;
    session.slots.splice(session.slots.indexOf(slot), 1);
  }
  if (estimateDraftMinutes(session.slots) <= budget) return notes;
  for (const slot of session.slots) {
    if (slot.role === 'secondary' && slot.sets > 2) slot.sets = 2;
  }
  if (estimateDraftMinutes(session.slots) <= budget) return notes;
  for (const slot of session.slots) {
    if (slot.role === 'main' && slot.sets > 2) slot.sets = 2;
  }
  const finalMinutes = estimateDraftMinutes(session.slots);
  if (finalMinutes > budget) {
    notes.push(
      `${session.name} runs about ${finalMinutes} minutes, which is over your ${budget}-minute budget. Consider fewer days per week or a shorter warm-up.`,
    );
  }
  return notes;
}

function formatWeekly(weekly: Partial<Record<Muscle, number>>): string {
  const entries = Object.entries(weekly)
    .filter(([, sets]) => (sets ?? 0) > 0)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  if (entries.length === 0) return 'none yet';
  return entries.map(([muscle, sets]) => `${muscle} ${sets}`).join(', ');
}

function toExerciseMap(
  exercises: Map<string, Exercise> | Exercise[],
): Map<string, Exercise> {
  return exercises instanceof Map ? exercises : new Map(exercises.map((e) => [e.id, e]));
}

/** Direct hard sets per muscle per week, following the program's rotation. */
export function programWeeklyVolume(
  program: Program,
  exercises: Map<string, Exercise> | Exercise[],
): Partial<Record<Muscle, number>> {
  const map = toExerciseMap(exercises);
  const times = new Map<string, number>();
  for (const name of program.rotation) times.set(name, (times.get(name) ?? 0) + 1);
  const weekly = new Map<Muscle, number>();
  for (const session of program.sessions) {
    const count = times.get(session.name) ?? 1;
    for (const planned of session.exercises) {
      const exercise = map.get(planned.exerciseId) ?? findExercise(planned.exerciseId);
      if (!exercise) continue;
      for (const muscle of exercise.primaryMuscles) {
        weekly.set(muscle, (weekly.get(muscle) ?? 0) + planned.workingSets * count);
      }
    }
  }
  return Object.fromEntries(weekly) as Partial<Record<Muscle, number>>;
}

export function generateProgram(profile: Profile, options: GenerateOptions = {}): Program {
  const split = chooseSplit(profile, options.split ?? 'auto');
  const rules = limitRulesFor(profile.limits);
  const goal = options.goal ?? profile.primaryGoal;
  const level = profile.experience;
  const budget = profile.sessionMinutes;
  const usedInProgram = new Set<string>();
  const skipped: MovementPattern[] = [];

  const drafts: DraftSession[] = split.sessions.map((template) => {
    const usedInSession = new Set<string>();
    const slots: DraftSlot[] = [];
    for (const slotTemplate of template.slots) {
      const exercise = selectExercise(
        slotTemplate,
        profile,
        rules,
        goal,
        usedInProgram,
        usedInSession,
      );
      if (!exercise) {
        skipped.push(slotTemplate.pattern);
        continue;
      }
      usedInSession.add(exercise.id);
      usedInProgram.add(exercise.id);
      slots.push({
        pattern: slotTemplate.pattern,
        role: slotTemplate.role,
        priority: slotTemplate.priority,
        sets: slotTemplate.sets,
        exercise,
        repRange: repRangeFor(slotTemplate, exercise, level, goal),
        restSec: restFor(slotTemplate, exercise),
      });
    }
    return { name: template.name, slots };
  });

  balanceVolume(drafts, split.rotation, level, budget);
  const trimNotes: string[] = [];
  for (const draft of drafts) trimNotes.push(...trimToBudget(draft, budget));

  const programId = newId('program');
  const sessions: Session[] = drafts.map((draft, index) => {
    const exercises: PlannedExercise[] = draft.slots.map((slot, slotIndex) => ({
      exerciseId: slot.exercise.id,
      order: slotIndex + 1,
      workingSets: slot.sets,
      repMin: slot.repRange.min,
      repMax: slot.repRange.max,
      effortTarget: effortTargetFor(slot.exercise.category, level),
      restSec: slot.restSec,
      cues: slot.exercise.cues.execution.slice(0, 2),
      substitutions: substitutionsFor(slot.exercise, profile, rules),
      progressionRule: slot.exercise.isTimed
        ? 'Add about 5 seconds per week while the last set still feels clean.'
        : 'Double progression: add reps with the same load; when every working set hits the top of the range at the target effort, add the smallest practical jump and drop back to the bottom of the range.',
      isTimed: slot.exercise.isTimed ? true : undefined,
      notes: notesFor(slot.exercise),
    }));
    return {
      id: newId('session'),
      programId,
      name: draft.name,
      order: index + 1,
      estimatedMinutes: estimateSessionMinutes(exercises),
      exercises,
    };
  });

  const program: Program = {
    id: programId,
    name: `${split.daysPerWeek}-day ${split.name} (${level})`,
    phase: 'Build',
    goal,
    startDate: options.startDate ?? todayIso(),
    weeks: options.weeks ?? (level === 'beginner' ? 8 : 6),
    daysPerWeek: split.daysPerWeek,
    sessionMinutes: profile.sessionMinutes,
    experience: level,
    source: 'generated',
    createdAt: options.createdAt ?? new Date().toISOString(),
    rotation: split.rotation,
    progression:
      'Double progression within the rep range: add reps with the same load; when every working set hits the top of the range at the target effort, add the smallest practical jump and drop back to the bottom of the range.',
    deloadCriteria:
      'Deload when performance falls for 2+ sessions on lifts that were progressing, together with poor recovery, rising effort or a pain cluster. One bad session is not a reason to deload.',
    whatToLog: [
      'Date',
      'Load and unit for every set',
      'Reps and RIR for every working set',
      'Pain 0-10 and notes',
      'Bodyweight a few mornings per week',
    ],
    reviewCadence: 'Quick check weekly; fuller review every 4-6 weeks or at the end of the block.',
    notes: [],
    sessions,
  };

  const weekly = programWeeklyVolume(program, EXERCISES);
  program.notes = [
    'Week 1 is calibration: find working weights you can do for the bottom of the rep range at the target effort. Do not start aggressively.',
    'Warm-up: 3-5 minutes of easy movement, then ramp-up sets on the first exercise (about 50%, 70% and 85% of the working weight). Warm-up sets are not counted as working sets.',
    'Effort: stay about 1 RIR easier than the table for the first two weeks while you learn the movements, then use the targets shown.',
    `Weekly hard sets per muscle (direct): ${formatWeekly(weekly)}.`,
    ...(split.rotationNote ? [split.rotationNote] : []),
    ...rules.notes,
    ...trimNotes,
    ...(skipped.length > 0
      ? [
          `No ${[...new Set(skipped)].join(', ')} option matched your equipment, so those slots were left out.`,
        ]
      : []),
  ];

  return program;
}
