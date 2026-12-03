import { describe, expect, it } from 'vitest';
import {
  calibrationHint,
  describeEffort,
  effortDelta,
  effortFromSet,
  effortTargetFor,
  explainEffort,
  isEffortValid,
  rirToRpe,
  rpeToRir,
} from '../src/effort.js';

describe('effort: RIR and RPE conversion', () => {
  it('maps RIR to RPE on the 10-point scale', () => {
    expect(rirToRpe(0)).toBe(10);
    expect(rirToRpe(1)).toBe(9);
    expect(rirToRpe(2)).toBe(8);
    expect(rirToRpe(3)).toBe(7);
  });

  it('maps RPE back to RIR', () => {
    expect(rpeToRir(10)).toBe(0);
    expect(rpeToRir(8)).toBe(2);
  });

  it('treats RPE 6 or lower as 4+ reps in reserve', () => {
    expect(rpeToRir(6)).toBe(4);
    expect(rpeToRir(5)).toBe(4);
  });

  it('round-trips', () => {
    for (const rir of [0, 1, 2, 3]) {
      expect(rpeToRir(rirToRpe(rir))).toBe(rir);
    }
  });
});

describe('effort: descriptions', () => {
  it('describes failure, hard, moderate and light efforts', () => {
    expect(describeEffort(0)).toMatch(/failure/i);
    expect(describeEffort(1)).toMatch(/one more/i);
    expect(describeEffort(2)).toMatch(/more in the tank/i);
    expect(describeEffort(3)).toMatch(/moderate/i);
    expect(describeEffort(5)).toMatch(/warm-up|light/i);
  });
});

describe('effort: targets from the knowledge base', () => {
  it('keeps beginners well away from failure', () => {
    expect(effortTargetFor('compound', 'beginner').value).toBe(3);
    expect(effortTargetFor('isolation', 'beginner').value).toBe(2);
  });

  it('uses 1-3 RIR for compounds and 0-2 for isolation', () => {
    expect(effortTargetFor('compound', 'intermediate').value).toBe(2);
    expect(effortTargetFor('compound', 'advanced').value).toBe(1);
    expect(effortTargetFor('isolation', 'intermediate').value).toBe(1);
    expect(effortTargetFor('isolation', 'advanced').value).toBe(1);
  });

  it('uses 4+ RIR in a deload week', () => {
    expect(effortTargetFor('compound', 'advanced', { deload: true }).value).toBe(4);
  });

  it('always returns an RIR target', () => {
    expect(effortTargetFor('core', 'intermediate').type).toBe('RIR');
  });
});

describe('effort: logging helpers', () => {
  it('prefers logged RIR and falls back to RPE', () => {
    expect(effortFromSet({ rir: 2, rpe: 9 })).toBe(2);
    expect(effortFromSet({ rpe: 8 })).toBe(2);
    expect(effortFromSet({})).toBeUndefined();
  });

  it('reports how far logged effort was from the target', () => {
    expect(effortDelta(3, 2)).toBe(1);
    expect(effortDelta(1, 2)).toBe(-1);
    expect(effortDelta(2, 2)).toBe(0);
  });

  it('validates effort ranges', () => {
    expect(isEffortValid({ rir: 0 })).toBe(true);
    expect(isEffortValid({ rir: 10 })).toBe(true);
    expect(isEffortValid({ rpe: 10 })).toBe(true);
    expect(isEffortValid({ rir: 11 })).toBe(false);
    expect(isEffortValid({ rir: -1 })).toBe(false);
    expect(isEffortValid({ rpe: 11 })).toBe(false);
    expect(isEffortValid({ rpe: 0 })).toBe(false);
  });
});

describe('effort: first-time explanation', () => {
  it('explains RIR in plain language including what zero means', () => {
    const text = explainEffort();
    expect(text).toMatch(/reps in reserve/i);
    expect(text).toMatch(/0/);
    expect(text).toMatch(/failure/i);
  });

  it('offers a calibration set on a safe machine', () => {
    expect(calibrationHint()).toMatch(/machine/i);
    expect(calibrationHint()).toMatch(/failure/i);
  });
});
