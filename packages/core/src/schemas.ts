import { z } from 'zod';

/**
 * Zod schemas for everything the app persists. Types are inferred from these in
 * `types.ts`, so the schema is the single source of truth.
 *
 * Conventions (see docs/build-out-plan.md section 6):
 * - units are always stored with values
 * - dates are ISO (YYYY-MM-DD), timestamps are ISO datetimes
 * - nothing is invented: optional fields stay undefined when unknown
 */

export const WeightUnitSchema = z.enum(['lb', 'kg']);
export const LengthUnitSchema = z.enum(['in', 'cm']);

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected an ISO date (YYYY-MM-DD)');
export const IsoDateTimeSchema = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/,
    'Expected an ISO datetime',
  );

export const GoalSchema = z.enum([
  'muscle',
  'strength',
  'fat_loss',
  'health',
  'performance',
  'recomp',
]);
export const ExperienceLevelSchema = z.enum(['beginner', 'intermediate', 'advanced']);
export const VoiceSchema = z.enum(['calm', 'blunt', 'analytical', 'playful']);
export const SetTypeSchema = z.enum(['warmup', 'working']);
export const EffortTypeSchema = z.enum(['RIR', 'RPE']);

export const EquipmentSchema = z.enum([
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'band',
  'kettlebell',
  'smith',
  'ez_bar',
  'bench',
  'pullup_bar',
  'rack',
  'plates',
]);

export const MuscleSchema = z.enum([
  'chest',
  'back',
  'quads',
  'hamstrings',
  'glutes',
  'shoulders',
  'biceps',
  'triceps',
  'calves',
  'core',
  'forearms',
  'traps',
]);

export const MovementPatternSchema = z.enum([
  'squat',
  'hinge',
  'horizontal_push',
  'vertical_push',
  'horizontal_pull',
  'vertical_pull',
  'quad_isolation',
  'hamstring_isolation',
  'calf',
  'biceps',
  'triceps',
  'shoulder_isolation',
  'core',
  'carry',
  'conditioning',
]);

export const ExerciseCategorySchema = z.enum(['compound', 'isolation', 'core', 'conditioning']);

export const LimitSchema = z.object({
  area: z.string().min(1),
  note: z.string(),
  clinicianLimit: z.string().optional(),
});

export const ProfileSchema = z.object({
  id: z.string().min(1),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  displayName: z.string().optional(),
  units: z.object({ weight: WeightUnitSchema, length: LengthUnitSchema }),
  primaryGoal: GoalSchema,
  goals: z.array(GoalSchema),
  goalTimeline: z.string().optional(),
  whyItMatters: z.string().optional(),
  experience: ExperienceLevelSchema,
  trainingStatus: z.string().optional(),
  scheduleDaysPerWeek: z.number().int().min(1).max(7),
  sessionMinutes: z.number().int().min(15).max(180),
  equipment: z.array(EquipmentSchema),
  preferences: z
    .object({
      liked: z.array(z.string()).default([]),
      disliked: z.array(z.string()).default([]),
      notes: z.string().optional(),
    })
    .default({ liked: [], disliked: [] }),
  limits: z.array(LimitSchema),
  age: z.number().int().min(10).max(110).optional(),
  height: z.object({ value: z.number().positive(), unit: LengthUnitSchema }).optional(),
  bodyweight: z.object({ value: z.number().positive(), unit: WeightUnitSchema }).optional(),
  sex: z.enum(['female', 'male', 'other', 'prefer_not_to_say']).optional(),
  recovery: z.object({
    sleepHours: z.number().min(0).max(16).optional(),
    sleepQuality: z.number().int().min(1).max(10).optional(),
    stress: z.number().int().min(1).max(10).optional(),
    activityLevel: z.enum(['sedentary', 'light', 'moderate', 'high', 'very_high']).optional(),
    cardio: z.string().optional(),
    notes: z.string().optional(),
  }),
  food: z
    .object({
      typicalIntake: z.string().optional(),
      weightTrend: z.enum(['stable', 'up', 'down', 'unknown']).optional(),
      allergies: z.string().optional(),
      notes: z.string().optional(),
    })
    .optional(),
  supplements: z.array(z.string()).default([]),
  medications: z.array(z.string()).default([]),
  flags: z.object({
    minor: z.boolean(),
    pregnant: z.boolean(),
    eatingDisorderSigns: z.boolean(),
    medicalCondition: z.boolean(),
    clinicianLimits: z.boolean(),
  }),
  voice: VoiceSchema,
  coachName: z.string().min(1),
  remindersOptIn: z.object({
    training: z.boolean(),
    meals: z.boolean(),
    hydration: z.boolean(),
    meds: z.boolean(),
  }),
  onboarding: z.object({
    completed: z.boolean(),
    completedAt: IsoDateTimeSchema.optional(),
    skipped: z.array(z.string()).default([]),
  }),
});

export const ExerciseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  aliases: z.array(z.string()).optional(),
  pattern: MovementPatternSchema,
  primaryMuscles: z.array(MuscleSchema).min(1),
  secondaryMuscles: z.array(MuscleSchema).default([]),
  equipment: z.array(EquipmentSchema).min(1),
  category: ExerciseCategorySchema,
  isLowerBody: z.boolean(),
  isTimed: z.boolean().default(false),
  unilateral: z.boolean().default(false),
  defaultRepRange: z.object({ min: z.number().int().min(1), max: z.number().int().min(1) }),
  defaultRestSec: z.number().int().min(0).max(600),
  cues: z.object({
    setup: z.string(),
    execution: z.array(z.string()),
    mistakes: z.array(z.string()),
    romTempo: z.string().optional(),
  }),
  substitutions: z.array(z.string()).default([]),
  avoidTags: z.array(z.string()).default([]),
  preferTags: z.array(z.string()).default([]),
  notes: z.string().optional(),
});

export const EffortTargetSchema = z.object({
  type: EffortTypeSchema,
  value: z.number().min(0).max(10),
});

export const PlannedExerciseSchema = z
  .object({
    exerciseId: z.string().min(1),
    order: z.number().int().min(1),
    workingSets: z.number().int().min(1).max(10),
    repMin: z.number().int().min(1),
    repMax: z.number().int().min(1),
    effortTarget: EffortTargetSchema,
    restSec: z.number().int().min(0).max(600),
    cues: z.array(z.string()),
    substitutions: z.array(z.string()),
    progressionRule: z.string(),
    isTimed: z.boolean().optional(),
    notes: z.string().optional(),
  })
  .refine((planned) => planned.repMin <= planned.repMax, {
    message: 'repMin must be less than or equal to repMax',
    path: ['repMax'],
  });

export const SessionSchema = z.object({
  id: z.string().min(1),
  programId: z.string().min(1),
  name: z.string().min(1),
  order: z.number().int().min(1),
  estimatedMinutes: z.number().min(0),
  exercises: z.array(PlannedExerciseSchema),
});

export const ProgramSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  phase: z.string(),
  goal: GoalSchema,
  startDate: IsoDateSchema,
  weeks: z.number().int().min(1).max(52),
  daysPerWeek: z.number().int().min(1).max(7),
  sessionMinutes: z.number().int().min(15).max(180),
  experience: ExperienceLevelSchema,
  source: z.enum(['generated', 'seed', 'custom']),
  seedId: z.string().optional(),
  createdAt: IsoDateTimeSchema,
  rotation: z.array(z.string()),
  progression: z.string(),
  deloadCriteria: z.string(),
  whatToLog: z.array(z.string()),
  reviewCadence: z.string(),
  notes: z.array(z.string()).optional(),
  sessions: z.array(SessionSchema).min(1),
});

export const WorkoutLogSchema = z.object({
  id: z.string().min(1),
  date: IsoDateSchema,
  name: z.string().min(1),
  sessionId: z.string().optional(),
  programId: z.string().optional(),
  notes: z.string().optional(),
  /** Planned exercise id to the exercise actually used, when the person swapped. */
  exerciseSwaps: z.record(z.string(), z.string()).optional(),
  readiness: z
    .object({
      sleep: z.number().min(0).max(16).optional(),
      energy: z.number().int().min(1).max(10).optional(),
      pain: z.number().int().min(0).max(10).optional(),
      soreness: z.number().int().min(1).max(10).optional(),
    })
    .optional(),
  startedAt: IsoDateTimeSchema.optional(),
  finishedAt: IsoDateTimeSchema.optional(),
  durationSec: z.number().int().min(0).optional(),
});

export const SetLogSchema = z.object({
  id: z.string().min(1),
  workoutLogId: z.string().min(1),
  exerciseId: z.string().min(1),
  variationNote: z.string().optional(),
  setIndex: z.number().int().min(1),
  type: SetTypeSchema,
  load: z.number().min(0),
  unit: WeightUnitSchema,
  reps: z.number().int().min(0),
  rir: z.number().min(0).max(10).optional(),
  rpe: z.number().min(1).max(10).optional(),
  restSec: z.number().int().min(0).max(900).optional(),
  pain0to10: z.number().int().min(0).max(10).optional(),
  notes: z.string().optional(),
  completed: z.boolean(),
  completedAt: IsoDateTimeSchema.optional(),
});

export const BodyLogSchema = z.object({
  id: z.string().min(1),
  date: IsoDateSchema,
  weight: z.number().positive(),
  unit: WeightUnitSchema,
  conditions: z.string().optional(),
  notes: z.string().optional(),
});

export const CheckInSchema = z.object({
  id: z.string().min(1),
  date: IsoDateSchema,
  energy: z.number().int().min(1).max(10).optional(),
  mood: z.number().int().min(1).max(10).optional(),
  sleep: z.number().int().min(1).max(10).optional(),
  stress: z.number().int().min(1).max(10).optional(),
  motivation: z.number().int().min(1).max(10).optional(),
  sleepHours: z.number().min(0).max(16).optional(),
  trainedToday: z.boolean().optional(),
  painNotes: z.string().optional(),
  winOfTheDay: z.string().optional(),
  notes: z.string().optional(),
});

export const AdjustmentSchema = z.object({
  id: z.string().min(1),
  date: IsoDateSchema,
  area: z.string().min(1),
  change: z.string().min(1),
  reason: z.string(),
  reviewDate: IsoDateSchema.optional(),
});

export const CoachingSummarySchema = z.object({
  id: z.string().min(1),
  date: IsoDateSchema,
  text: z.string(),
});

export const CoachModeSchema = z.enum(['general', 'live_session', 'weekly_review']);

export const ChatMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string(),
  createdAt: IsoDateTimeSchema,
  mode: CoachModeSchema.optional(),
  safetyLevel: z.enum(['none', 'caution', 'urgent']).optional(),
  retrievedDocs: z.array(z.string()).optional(),
});

export const SettingsSchema = z.object({
  id: z.literal('settings'),
  units: z.object({ weight: WeightUnitSchema, length: LengthUnitSchema }),
  voice: VoiceSchema,
  coachName: z.string().min(1),
  promptVariant: z.enum(['full', 'compact']),
  ai: z
    .object({
      provider: z.enum(['openai_compatible', 'anthropic']).optional(),
      baseUrl: z.string().optional(),
      model: z.string().optional(),
    })
    .optional(),
  restTimer: z.object({
    enabled: z.boolean(),
    autoStart: z.boolean(),
    defaultSec: z.number().int().min(15).max(600),
  }),
  activeProgramId: z.string().optional(),
  lastDeloadDate: IsoDateSchema.optional(),
  installPromptDismissed: z.boolean().optional(),
});
