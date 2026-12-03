import type { BackupInput, Profile, Settings } from '@ofc/core';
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
