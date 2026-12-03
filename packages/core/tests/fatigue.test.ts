import { describe, expect, it } from 'vitest';
import { assessFatigue, defaultDeloadCadence } from '../src/fatigue.js';
import type { CheckIn, ExerciseFatigueHistory } from '../src/types.js';

function history(
  exerciseId: string,
  sessions: { date: string; load: number; reps: number[]; avgRir?: number; painMax?: number }[],
): ExerciseFatigueHistory {
  return { exerciseId, sessions: sessions.map((s) => ({ ...s, unit: 'lb' as const })) };
}

const progressing = history('leg-press', [
  { date: '2026-01-05', load: 150, reps: [10, 9, 8], avgRir: 2 },
  { date: '2026-01-08', load: 150, reps: [11, 10, 9], avgRir: 2 },
  { date: '2026-01-12', load: 150, reps: [12, 11, 10], avgRir: 2 },
]);

const decliningTwice = history('leg-press', [
  { date: '2026-01-05', load: 150, reps: [10, 9, 8], avgRir: 2 },
  { date: '2026-01-08', load: 150, reps: [12, 11, 10], avgRir: 2 },
  { date: '2026-01-12', load: 150, reps: [11, 10, 9], avgRir: 2 },
  { date: '2026-01-15', load: 150, reps: [10, 9, 8], avgRir: 2 },
  { date: '2026-01-19', load: 150, reps: [9, 8, 7], avgRir: 2 },
]);

function checkIn(date: string, overrides: Partial<CheckIn> = {}): CheckIn {
  return { id: `ci-${date}`, date, ...overrides };
}

function assess(overrides: Record<string, unknown> = {}) {
  return assessFatigue({
    histories: [progressing],
    checkIns: [],
    today: '2026-01-20',
    level: 'intermediate',
    ...overrides,
  });
}

describe('fatigue: one bad session is not a deload', () => {
  it('does not deload after a single bad session', () => {
    const oneBad = history('leg-press', [
      { date: '2026-01-05', load: 150, reps: [10, 9, 8], avgRir: 2 },
      { date: '2026-01-08', load: 150, reps: [12, 11, 10], avgRir: 2 },
      { date: '2026-01-12', load: 150, reps: [9, 8, 7], avgRir: 2 },
    ]);
    const result = assess({ histories: [oneBad] });
    expect(result.recommendation).not.toBe('deload');
    expect(result.recommendation).not.toBe('rest_week');
    expect(result.performanceDeclineSessions).toBe(1);
    expect(result.summary).toMatch(/one bad session|single/i);
  });

  it('reports no concern when performance is progressing', () => {
    const result = assess();
    expect(result.recommendation).toBe('none');
    expect(result.signals).toEqual([]);
  });
});

describe('fatigue: cluster rule', () => {
  it('deloads when performance falls for 2+ sessions and recovery is poor', () => {
    const result = assess({
      histories: [decliningTwice],
      checkIns: [
        checkIn('2026-01-18', { sleepHours: 5.5 }),
        checkIn('2026-01-19', { sleepHours: 5.2 }),
      ],
    });
    expect(result.recommendation).toBe('deload');
    expect(result.performanceDeclineSessions).toBeGreaterThanOrEqual(2);
    expect(result.signals.map((s) => s.id)).toContain('performance_decline');
    expect(result.signals.map((s) => s.id)).toContain('recovery_poor');
    expect(result.deload?.type).toBe('volume');
    expect(result.deload?.setsMultiplier).toBe(0.6);
    expect(result.deload?.loadMultiplier).toBe(1);
    expect(result.deload?.effortRir).toBe(4);
    expect(result.deload?.durationWeeks).toBe(1);
  });

  it('manages fatigue without a full deload when decline has no other signal', () => {
    const result = assess({ histories: [decliningTwice] });
    expect(result.recommendation).toBe('manage_fatigue');
    expect(result.reasons.join(' ')).toMatch(/drop one set|cut failure|rest day/i);
  });

  it('only monitors when recovery is poor but performance is fine', () => {
    const result = assess({
      checkIns: [
        checkIn('2026-01-18', { sleepHours: 5.5, stress: 8 }),
        checkIn('2026-01-19', { sleepHours: 5.0, stress: 8 }),
      ],
    });
    expect(result.recommendation).toBe('monitor');
    expect(result.reasons.join(' ')).toMatch(/one bad night|not a reason to deload/i);
  });

  it('deloads when effort creeps up for the same loads alongside decline', () => {
    const creeping = history('leg-press', [
      { date: '2026-01-05', load: 150, reps: [10, 9, 8], avgRir: 3 },
      { date: '2026-01-08', load: 150, reps: [12, 11, 10], avgRir: 3 },
      { date: '2026-01-12', load: 150, reps: [11, 10, 9], avgRir: 2 },
      { date: '2026-01-15', load: 150, reps: [10, 9, 8], avgRir: 1 },
      { date: '2026-01-19', load: 150, reps: [9, 8, 7], avgRir: 0 },
    ]);
    const result = assess({ histories: [creeping] });
    expect(result.signals.map((s) => s.id)).toContain('effort_creep');
    expect(result.recommendation).toBe('deload');
  });

  it('uses an intensity deload when a pain cluster is present', () => {
    const painful = history('leg-press', [
      { date: '2026-01-05', load: 150, reps: [10, 9, 8], avgRir: 2 },
      { date: '2026-01-08', load: 150, reps: [12, 11, 10], avgRir: 2 },
      { date: '2026-01-12', load: 150, reps: [11, 10, 9], avgRir: 2, painMax: 5 },
      { date: '2026-01-15', load: 150, reps: [10, 9, 8], avgRir: 2, painMax: 4 },
      { date: '2026-01-19', load: 150, reps: [9, 8, 7], avgRir: 2 },
    ]);
    const result = assess({ histories: [painful] });
    expect(result.signals.map((s) => s.id)).toContain('pain_cluster');
    expect(result.recommendation).toBe('deload');
    expect(result.deload?.type).toBe('intensity');
    expect(result.deload?.loadMultiplier).toBe(0.85);
    expect(result.deload?.setsMultiplier).toBe(1);
  });

  it('deloads after repeated decline on two lifts even without recovery data', () => {
    const other = history('chest-press', [
      { date: '2026-01-05', load: 90, reps: [10, 9, 8], avgRir: 2 },
      { date: '2026-01-08', load: 90, reps: [12, 11, 10], avgRir: 2 },
      { date: '2026-01-12', load: 90, reps: [11, 10, 9], avgRir: 2 },
      { date: '2026-01-15', load: 90, reps: [10, 9, 8], avgRir: 2 },
      { date: '2026-01-19', load: 90, reps: [9, 8, 7], avgRir: 2 },
      { date: '2026-01-20', load: 90, reps: [8, 7, 6], avgRir: 2 },
    ]);
    const longer = history('leg-press', [
      { date: '2026-01-05', load: 150, reps: [10, 9, 8], avgRir: 2 },
      { date: '2026-01-08', load: 150, reps: [12, 11, 10], avgRir: 2 },
      { date: '2026-01-12', load: 150, reps: [11, 10, 9], avgRir: 2 },
      { date: '2026-01-15', load: 150, reps: [10, 9, 8], avgRir: 2 },
      { date: '2026-01-19', load: 150, reps: [9, 8, 7], avgRir: 2 },
      { date: '2026-01-20', load: 150, reps: [8, 7, 6], avgRir: 2 },
    ]);
    const result = assess({ histories: [longer, other] });
    expect(result.recommendation).toBe('deload');
    expect(result.affectedExercises.length).toBeGreaterThanOrEqual(2);
  });

  it('ignores decline on a lift that never progressed', () => {
    const flat = history('leg-press', [
      { date: '2026-01-05', load: 150, reps: [10, 9, 8], avgRir: 2 },
      { date: '2026-01-08', load: 150, reps: [9, 8, 7], avgRir: 2 },
      { date: '2026-01-12', load: 150, reps: [8, 7, 6], avgRir: 2 },
    ]);
    const result = assess({ histories: [flat] });
    expect(result.performanceDeclineSessions).toBe(0);
  });
});

describe('fatigue: illness and planned deloads', () => {
  it('recommends a rest week when the person is ill', () => {
    const result = assess({ illness: true });
    expect(result.recommendation).toBe('rest_week');
    expect(result.reasons.join(' ')).toMatch(/fever|rest/i);
  });

  it('flags a planned deload as routine, not a failure', () => {
    const result = assess({ weeksSinceLastDeload: 6, plannedDeloadEveryWeeks: 6 });
    expect(result.recommendation).toBe('none');
    expect(result.plannedDeloadDue).toBe(true);
    expect(result.summary).toMatch(/planned/i);
  });

  it('defaults the cadence by experience level', () => {
    expect(defaultDeloadCadence('beginner')).toBe(8);
    expect(defaultDeloadCadence('intermediate')).toBe(6);
    expect(defaultDeloadCadence('advanced')).toBe(5);
  });
});
