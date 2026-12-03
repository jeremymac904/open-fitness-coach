import { z } from 'zod';
import {
  AdjustmentSchema,
  BodyLogSchema,
  ChatMessageSchema,
  CheckInSchema,
  CoachingSummarySchema,
  ExerciseSchema,
  ProfileSchema,
  ProgramSchema,
  SetLogSchema,
  SettingsSchema,
  WorkoutLogSchema,
} from './schemas.js';
import type {
  Adjustment,
  BodyLog,
  ChatMessage,
  CheckIn,
  CoachingSummary,
  Exercise,
  Profile,
  Program,
  SetLog,
  Settings,
  WorkoutLog,
} from './types.js';

/**
 * Full JSON backup. Everything the person has lives in this file, in open
 * schemas. API keys are deliberately not part of it: they are stored separately
 * on the device and never exported.
 */

export const BACKUP_VERSION = 1;

export interface BackupInput {
  profile?: Profile;
  settings?: Settings;
  programs: Program[];
  exercises: Exercise[];
  workoutLogs: WorkoutLog[];
  setLogs: SetLog[];
  bodyLogs: BodyLog[];
  checkIns: CheckIn[];
  adjustments: Adjustment[];
  coachingSummaries: CoachingSummary[];
  chatMessages: ChatMessage[];
}

export interface Backup extends BackupInput {
  version: number;
  app: 'open-fitness-coach';
  exportedAt: string;
}

const BackupSchema = z.object({
  version: z.number().int(),
  app: z.literal('open-fitness-coach'),
  exportedAt: z.string().min(1),
  profile: ProfileSchema.optional(),
  settings: SettingsSchema.optional(),
  programs: z.array(ProgramSchema),
  exercises: z.array(ExerciseSchema),
  workoutLogs: z.array(WorkoutLogSchema),
  setLogs: z.array(SetLogSchema),
  bodyLogs: z.array(BodyLogSchema),
  checkIns: z.array(CheckInSchema),
  adjustments: z.array(AdjustmentSchema),
  coachingSummaries: z.array(CoachingSummarySchema),
  chatMessages: z.array(ChatMessageSchema),
});

export function createBackup(input: BackupInput, opts: { exportedAt?: string } = {}): Backup {
  return {
    version: BACKUP_VERSION,
    app: 'open-fitness-coach',
    exportedAt: opts.exportedAt ?? new Date().toISOString(),
    profile: input.profile,
    settings: input.settings,
    programs: input.programs,
    exercises: input.exercises,
    workoutLogs: input.workoutLogs,
    setLogs: input.setLogs,
    bodyLogs: input.bodyLogs,
    checkIns: input.checkIns,
    adjustments: input.adjustments,
    coachingSummaries: input.coachingSummaries,
    chatMessages: input.chatMessages,
  };
}

export function serializeBackup(backup: Backup): string {
  return JSON.stringify(backup, null, 2);
}

export type ParseBackupResult = { ok: true; backup: Backup } | { ok: false; errors: string[] };

export function parseBackup(text: string): ParseBackupResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['The file is not valid JSON.'] };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: ['The file does not contain a backup object.'] };
  }
  const version = (raw as { version?: unknown }).version;
  if (typeof version !== 'number' || version > BACKUP_VERSION) {
    return {
      ok: false,
      errors: [
        `Unsupported backup version: ${String(version)}. This app reads version ${BACKUP_VERSION}.`,
      ],
    };
  }
  const parsed = BackupSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map(
        (issue) => `${issue.path.join('.') || 'backup'}: ${issue.message}`,
      ),
    };
  }
  return { ok: true, backup: parsed.data as Backup };
}
