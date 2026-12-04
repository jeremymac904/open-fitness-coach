import { useLiveQuery } from 'dexie-react-hooks';
import type { Profile, Program, Settings } from '@ofc/core';
import { db } from './db';
import { getProfile } from './repo';

export function useSettings(): Settings | undefined {
  // Read only: liveQuery runs the querier in a read-only transaction, so the
  // default row is seeded once at startup by ensureSettings() in App.
  return useLiveQuery(() => db.settings.get('settings'), []);
}

/** undefined while loading, null when there is no profile yet. */
export function useProfile(): Profile | null | undefined {
  return useLiveQuery(async () => (await getProfile()) ?? null, []);
}

export function usePrograms(): Program[] | undefined {
  return useLiveQuery(() => db.programs.orderBy('startDate').reverse().toArray(), []);
}

export function useActiveProgram(): Program | null | undefined {
  const settings = useSettings();
  return useLiveQuery(async () => {
    if (!settings?.activeProgramId) return null;
    return (await db.programs.get(settings.activeProgramId)) ?? null;
  }, [settings?.activeProgramId]);
}
