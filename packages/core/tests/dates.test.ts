import { describe, expect, it } from 'vitest';
import {
  addDays,
  compareIso,
  diffDays,
  isIsoDate,
  isoWeekStart,
  weekEnd,
  weeksBetween,
} from '../src/dates.js';
import { newId, slugify } from '../src/ids.js';

describe('dates', () => {
  it('validates ISO dates', () => {
    expect(isIsoDate('2026-01-05')).toBe(true);
    expect(isIsoDate('2026-1-5')).toBe(false);
    expect(isIsoDate('05/01/2026')).toBe(false);
    expect(isIsoDate('')).toBe(false);
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-01-05', 3)).toBe('2026-01-08');
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-05', -5)).toBe('2025-12-31');
  });

  it('measures the day difference', () => {
    expect(diffDays('2026-01-05', '2026-01-08')).toBe(3);
    expect(diffDays('2026-01-08', '2026-01-05')).toBe(-3);
    expect(diffDays('2026-01-05', '2026-01-05')).toBe(0);
  });

  it('finds the Monday that starts the ISO week', () => {
    expect(isoWeekStart('2026-01-05')).toBe('2026-01-05');
    expect(isoWeekStart('2026-01-07')).toBe('2026-01-05');
    expect(isoWeekStart('2026-01-11')).toBe('2026-01-05');
    expect(isoWeekStart('2026-01-12')).toBe('2026-01-12');
  });

  it('finds the Sunday that ends the week', () => {
    expect(weekEnd('2026-01-05')).toBe('2026-01-11');
  });

  it('counts whole weeks between dates', () => {
    expect(weeksBetween('2026-01-05', '2026-01-19')).toBe(2);
    expect(weeksBetween('2026-01-05', '2026-01-11')).toBe(0);
  });

  it('sorts ISO dates', () => {
    expect(compareIso('2026-01-05', '2026-01-06')).toBeLessThan(0);
    expect(compareIso('2026-01-06', '2026-01-05')).toBeGreaterThan(0);
    expect(compareIso('2026-01-05', '2026-01-05')).toBe(0);
  });
});

describe('ids', () => {
  it('creates prefixed unique ids', () => {
    const a = newId('wl');
    const b = newId('wl');
    expect(a).toMatch(/^wl-/);
    expect(a).not.toBe(b);
  });

  it('creates unprefixed ids', () => {
    expect(newId()).not.toContain('-undefined');
    expect(newId().length).toBeGreaterThan(8);
  });

  it('slugifies exercise names', () => {
    expect(slugify('Leg Press (machine)')).toBe('leg-press-machine');
    expect(slugify('45° Back Extension')).toBe('45-back-extension');
    expect(slugify('  Dumbbell   Curl ')).toBe('dumbbell-curl');
  });
});
