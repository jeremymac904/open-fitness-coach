import type { z } from 'zod';
import type * as S from './schemas.js';

/** Domain types, inferred from the zod schemas so they cannot drift. */
export type WeightUnit = z.infer<typeof S.WeightUnitSchema>;
export type LengthUnit = z.infer<typeof S.LengthUnitSchema>;
export type Goal = z.infer<typeof S.GoalSchema>;
export type ExperienceLevel = z.infer<typeof S.ExperienceLevelSchema>;
export type Voice = z.infer<typeof S.VoiceSchema>;
export type SetType = z.infer<typeof S.SetTypeSchema>;
export type EffortType = z.infer<typeof S.EffortTypeSchema>;
export type Equipment = z.infer<typeof S.EquipmentSchema>;
export type Muscle = z.infer<typeof S.MuscleSchema>;
export type MovementPattern = z.infer<typeof S.MovementPatternSchema>;
export type ExerciseCategory = z.infer<typeof S.ExerciseCategorySchema>;
export type CoachMode = z.infer<typeof S.CoachModeSchema>;

export type Limit = z.infer<typeof S.LimitSchema>;
export type Profile = z.infer<typeof S.ProfileSchema>;
export type Exercise = z.infer<typeof S.ExerciseSchema>;
export type EffortTarget = z.infer<typeof S.EffortTargetSchema>;
export type PlannedExercise = z.infer<typeof S.PlannedExerciseSchema>;
export type Session = z.infer<typeof S.SessionSchema>;
export type Program = z.infer<typeof S.ProgramSchema>;
export type WorkoutLog = z.infer<typeof S.WorkoutLogSchema>;
export type SetLog = z.infer<typeof S.SetLogSchema>;
export type BodyLog = z.infer<typeof S.BodyLogSchema>;
export type CheckIn = z.infer<typeof S.CheckInSchema>;
export type Adjustment = z.infer<typeof S.AdjustmentSchema>;
export type CoachingSummary = z.infer<typeof S.CoachingSummarySchema>;
export type ChatMessage = z.infer<typeof S.ChatMessageSchema>;
export type Settings = z.infer<typeof S.SettingsSchema>;

/** Engine input shapes (not persisted). */
export interface ExerciseFatigueSession {
  date: string;
  load: number;
  reps: number[];
  avgRir?: number;
  painMax?: number;
  unit: WeightUnit;
}

export interface ExerciseFatigueHistory {
  exerciseId: string;
  sessions: ExerciseFatigueSession[];
}
