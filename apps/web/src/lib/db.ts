import Dexie, { type Table } from 'dexie';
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
} from '@ofc/core';

/**
 * Everything lives in IndexedDB on the device. There is no account, no server
 * and no sync: the only way data leaves is an export the person triggers.
 */
export class OfcDatabase extends Dexie {
  profile!: Table<Profile, string>;
  settings!: Table<Settings, string>;
  programs!: Table<Program, string>;
  exercises!: Table<Exercise, string>;
  workoutLogs!: Table<WorkoutLog, string>;
  setLogs!: Table<SetLog, string>;
  bodyLogs!: Table<BodyLog, string>;
  checkIns!: Table<CheckIn, string>;
  adjustments!: Table<Adjustment, string>;
  coachingSummaries!: Table<CoachingSummary, string>;
  chatMessages!: Table<ChatMessage, string>;

  constructor() {
    super('open-fitness-coach');
    this.version(1).stores({
      profile: 'id',
      settings: 'id',
      programs: 'id, startDate, source, seedId',
      exercises: 'id, name, pattern',
      workoutLogs: 'id, date, programId, sessionId',
      setLogs: 'id, workoutLogId, exerciseId, [workoutLogId+exerciseId]',
      bodyLogs: 'id, date',
      checkIns: 'id, date',
      adjustments: 'id, date',
      coachingSummaries: 'id, date',
      chatMessages: 'id, createdAt, role',
    });
  }
}

export const db = new OfcDatabase();

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  units: { weight: 'lb', length: 'in' },
  voice: 'calm',
  coachName: 'Coach',
  promptVariant: 'full',
  restTimer: { enabled: true, autoStart: true, defaultSec: 120 },
};
