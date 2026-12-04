import {
  parseWorkoutTracker,
  trackerRowsToLogs,
  type Backup,
  type BackupInput,
  type CsvIssue,
  type Profile,
  type Settings,
} from '@ofc/core';
import { DEFAULT_SETTINGS, db } from './db';

export async function ensureSettings(): Promise<Settings> {
  const existing = await db.settings.get('settings');
  if (existing) return existing;
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function saveSettings(settings: Settings): Promise<void> {
  await db.settings.put(settings);
}

export async function getProfile(): Promise<Profile | undefined> {
  return db.profile.get('profile');
}

export async function saveProfile(profile: Profile): Promise<void> {
  await db.profile.put({ ...profile, id: 'profile' });
}

export async function exportAll(): Promise<BackupInput> {
  const [
    profile,
    settings,
    programs,
    exercises,
    workoutLogs,
    setLogs,
    bodyLogs,
    checkIns,
    adjustments,
    coachingSummaries,
    chatMessages,
  ] = await Promise.all([
    db.profile.get('profile'),
    db.settings.get('settings'),
    db.programs.toArray(),
    db.exercises.toArray(),
    db.workoutLogs.toArray(),
    db.setLogs.toArray(),
    db.bodyLogs.toArray(),
    db.checkIns.toArray(),
    db.adjustments.toArray(),
    db.coachingSummaries.toArray(),
    db.chatMessages.toArray(),
  ]);
  return {
    profile,
    settings,
    programs,
    exercises,
    workoutLogs,
    setLogs,
    bodyLogs,
    checkIns,
    adjustments,
    coachingSummaries,
    chatMessages,
  };
}

export async function importTrackerCsv(
  text: string,
): Promise<{ workoutLogs: number; setLogs: number; createdExercises: number; issues: CsvIssue[] }> {
  const parsed = parseWorkoutTracker(text);
  const custom = await db.exercises.toArray();
  const result = trackerRowsToLogs(parsed.rows, { customExercises: custom });
  await db.transaction('rw', db.workoutLogs, db.setLogs, db.exercises, async () => {
    if (result.createdExercises.length > 0) await db.exercises.bulkPut(result.createdExercises);
    await db.workoutLogs.bulkPut(result.workoutLogs);
    await db.setLogs.bulkPut(result.setLogs);
  });
  return {
    workoutLogs: result.workoutLogs.length,
    setLogs: result.setLogs.length,
    createdExercises: result.createdExercises.length,
    issues: [...parsed.issues, ...result.issues],
  };
}

export async function importBackup(
  backup: Backup,
): Promise<{ programs: number; workouts: number; sets: number }> {
  await db.transaction(
    'rw',
    [
      db.profile,
      db.settings,
      db.programs,
      db.exercises,
      db.workoutLogs,
      db.setLogs,
      db.bodyLogs,
      db.checkIns,
      db.adjustments,
      db.coachingSummaries,
      db.chatMessages,
    ],
    async () => {
      await Promise.all([
        db.profile.clear(),
        db.settings.clear(),
        db.programs.clear(),
        db.exercises.clear(),
        db.workoutLogs.clear(),
        db.setLogs.clear(),
        db.bodyLogs.clear(),
        db.checkIns.clear(),
        db.adjustments.clear(),
        db.coachingSummaries.clear(),
        db.chatMessages.clear(),
      ]);
      if (backup.profile) await db.profile.put({ ...backup.profile, id: 'profile' });
      if (backup.settings) await db.settings.put({ ...backup.settings, id: 'settings' });
      await db.programs.bulkPut(backup.programs);
      await db.exercises.bulkPut(backup.exercises);
      await db.workoutLogs.bulkPut(backup.workoutLogs);
      await db.setLogs.bulkPut(backup.setLogs);
      await db.bodyLogs.bulkPut(backup.bodyLogs);
      await db.checkIns.bulkPut(backup.checkIns);
      await db.adjustments.bulkPut(backup.adjustments);
      await db.coachingSummaries.bulkPut(backup.coachingSummaries);
      await db.chatMessages.bulkPut(backup.chatMessages);
    },
  );
  return {
    programs: backup.programs.length,
    workouts: backup.workoutLogs.length,
    sets: backup.setLogs.length,
  };
}

export async function wipeAllData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.profile,
      db.settings,
      db.programs,
      db.exercises,
      db.workoutLogs,
      db.setLogs,
      db.bodyLogs,
      db.checkIns,
      db.adjustments,
      db.coachingSummaries,
      db.chatMessages,
    ],
    async () => {
      await Promise.all([
        db.profile.clear(),
        db.settings.clear(),
        db.programs.clear(),
        db.exercises.clear(),
        db.workoutLogs.clear(),
        db.setLogs.clear(),
        db.bodyLogs.clear(),
        db.checkIns.clear(),
        db.adjustments.clear(),
        db.coachingSummaries.clear(),
        db.chatMessages.clear(),
      ]);
    },
  );
}
