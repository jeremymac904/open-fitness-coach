import type { WeightUnit } from './types.js';

/** lb/kg conversion, load jumps and rounding. Every load in the app carries its unit. */

export const LB_PER_KG = 2.2046226218;

export type IncrementKind = 'upper' | 'lower';

export function convertLoad(value: number, from: WeightUnit, to: WeightUnit): number {
  if (from === to) return value;
  return from === 'lb' ? value / LB_PER_KG : value * LB_PER_KG;
}

/**
 * Smallest practical jumps from knowledge/training/progression.md:
 * 2.5-5 lb or 1-2.5 kg for upper body and isolation, 5-10 lb or 2.5-5 kg for
 * big lower-body lifts and machines with large stacks.
 */
export function incrementOptions(
  unit: WeightUnit,
  kind: IncrementKind,
): { min: number; max: number } {
  if (unit === 'lb') {
    return kind === 'upper' ? { min: 2.5, max: 5 } : { min: 5, max: 10 };
  }
  return kind === 'upper' ? { min: 1, max: 2.5 } : { min: 2.5, max: 5 };
}

export function defaultIncrement(unit: WeightUnit, kind: IncrementKind): number {
  return incrementOptions(unit, kind).min;
}

export interface RoundOptions {
  step?: number;
  mode?: 'nearest' | 'up' | 'down';
}

export function roundToIncrement(
  value: number,
  unit: WeightUnit,
  kind: IncrementKind,
  opts: RoundOptions = {},
): number {
  const step = opts.step ?? defaultIncrement(unit, kind);
  if (!(step > 0)) return value;
  const mode = opts.mode ?? 'nearest';
  const raw = value / step;
  const steps =
    mode === 'up'
      ? Math.ceil(raw - 1e-9)
      : mode === 'down'
        ? Math.floor(raw + 1e-9)
        : Math.round(raw);
  return Math.round(steps * step * 1000) / 1000;
}

export function formatLoad(value: number, unit: WeightUnit): string {
  const rounded = Math.round(value * 100) / 100;
  return `${String(rounded)} ${unit}`;
}
