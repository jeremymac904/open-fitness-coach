import { describe, expect, it } from 'vitest';
import { BACKUP_VERSION, createBackup, parseBackup, serializeBackup } from '../src/backup.js';
import type { BackupInput } from '../src/backup.js';
import { getSeedProgram } from '../src/programs/seeds.js';
import type { Settings } from '../src/types.js';
import { makeProfile, makeSessionSets, makeSet, makeWorkoutLog } from './helpers.js';

const settings: Settings = {
  id: 'settings',
  units: { weight: 'lb', length: 'in' },
  voice: 'calm',
  coachName: 'Coach',
  promptVariant: 'full',
  ai: { provider: 'openai_compatible', baseUrl: 'https://api.example.com', model: 'example-model' },
  restTimer: { enabled: true, autoStart: true, defaultSec: 120 },
};

const input: BackupInput = {
  profile: makeProfile(),
  settings,
  programs: [getSeedProgram('3-day-full-body-beginner')!],
  exercises: [],
  workoutLogs: [makeWorkoutLog({ id: 'wl-1', date: '2026-01-05' })],
  setLogs: makeSessionSets('2026-01-05', [{ load: 150, reps: 10, rir: 2 }], {
    workoutLogId: 'wl-1',
  }),
  bodyLogs: [{ id: 'b1', date: '2026-01-05', weight: 175, unit: 'lb' }],
  checkIns: [{ id: 'c1', date: '2026-01-05', energy: 7 }],
  adjustments: [],
  coachingSummaries: [],
  chatMessages: [],
};

describe('backup', () => {
  it('marks the file with the app and version', () => {
    const backup = createBackup(input, { exportedAt: '2026-02-01T00:00:00.000Z' });
    expect(backup.app).toBe('open-fitness-coach');
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(backup.exportedAt).toBe('2026-02-01T00:00:00.000Z');
  });

  it('round-trips a full backup', () => {
    const backup = createBackup(input, { exportedAt: '2026-02-01T00:00:00.000Z' });
    const parsed = parseBackup(serializeBackup(backup));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.backup).toEqual(backup);
  });

  it('never contains an API key', () => {
    const text = serializeBackup(createBackup(input));
    expect(text).not.toMatch(/api[_-]?key/i);
    expect(text).not.toMatch(/sk-[A-Za-z0-9]/);
  });

  it('rejects a backup from a newer version', () => {
    const backup = createBackup(input);
    const parsed = parseBackup(JSON.stringify({ ...backup, version: BACKUP_VERSION + 1 }));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors.join(' ')).toMatch(/version/i);
  });

  it('rejects invalid records instead of importing them', () => {
    const backup = createBackup(input);
    const broken = { ...backup, setLogs: [{ ...makeSet(), load: -5 }] };
    const parsed = parseBackup(JSON.stringify(broken));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors.join(' ')).toMatch(/setLogs|load/i);
  });

  it('rejects text that is not JSON', () => {
    const parsed = parseBackup('not json at all');
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors.length).toBeGreaterThan(0);
  });

  it('rejects a backup that is missing collections', () => {
    const backup = createBackup(input);
    const { setLogs, ...missing } = backup;
    expect(setLogs.length).toBeGreaterThan(0);
    const parsed = parseBackup(JSON.stringify(missing));
    expect(parsed.ok).toBe(false);
  });
});
