import { describe, expect, it } from 'vitest';
import {
  convertLoad,
  defaultIncrement,
  formatLoad,
  incrementOptions,
  roundToIncrement,
} from '../src/units.js';

describe('units: conversion', () => {
  it('converts lb to kg', () => {
    expect(convertLoad(100, 'lb', 'kg')).toBeCloseTo(45.36, 2);
  });

  it('converts kg to lb', () => {
    expect(convertLoad(60, 'kg', 'lb')).toBeCloseTo(132.28, 2);
  });

  it('round-trips within a tenth of a pound', () => {
    const kg = convertLoad(225, 'lb', 'kg');
    expect(convertLoad(kg, 'kg', 'lb')).toBeCloseTo(225, 1);
  });

  it('is the identity for the same unit', () => {
    expect(convertLoad(135, 'lb', 'lb')).toBe(135);
    expect(convertLoad(60, 'kg', 'kg')).toBe(60);
  });
});

describe('units: load jumps', () => {
  it('uses the documented jump ranges from the knowledge base', () => {
    expect(incrementOptions('lb', 'upper')).toEqual({ min: 2.5, max: 5 });
    expect(incrementOptions('lb', 'lower')).toEqual({ min: 5, max: 10 });
    expect(incrementOptions('kg', 'upper')).toEqual({ min: 1, max: 2.5 });
    expect(incrementOptions('kg', 'lower')).toEqual({ min: 2.5, max: 5 });
  });

  it('defaults to the smallest practical jump', () => {
    expect(defaultIncrement('lb', 'upper')).toBe(2.5);
    expect(defaultIncrement('lb', 'lower')).toBe(5);
    expect(defaultIncrement('kg', 'upper')).toBe(1);
    expect(defaultIncrement('kg', 'lower')).toBe(2.5);
  });
});

describe('units: rounding', () => {
  it('rounds to the nearest increment', () => {
    expect(roundToIncrement(152.4, 'lb', 'upper')).toBe(152.5);
    expect(roundToIncrement(152.6, 'lb', 'upper')).toBe(152.5);
    expect(roundToIncrement(147.4, 'lb', 'lower')).toBe(145);
    expect(roundToIncrement(101.3, 'kg', 'upper')).toBe(101);
  });

  it('can round up so a jump never lands under the target', () => {
    expect(roundToIncrement(151.2, 'lb', 'upper', { mode: 'up' })).toBe(152.5);
  });

  it('can round down for warm-up loads', () => {
    expect(roundToIncrement(151.2, 'lb', 'upper', { mode: 'down' })).toBe(150);
  });

  it('accepts an explicit step', () => {
    expect(roundToIncrement(153, 'lb', 'upper', { step: 5 })).toBe(155);
  });

  it('does not introduce floating point drift', () => {
    expect(roundToIncrement(100.0000001, 'lb', 'upper', { step: 2.5 })).toBe(100);
    expect(roundToIncrement(102.5, 'lb', 'upper', { step: 2.5 })).toBe(102.5);
  });
});

describe('units: display', () => {
  it('formats whole and fractional loads with the unit', () => {
    expect(formatLoad(135, 'lb')).toBe('135 lb');
    expect(formatLoad(152.5, 'lb')).toBe('152.5 lb');
    expect(formatLoad(60.25, 'kg')).toBe('60.25 kg');
  });
});
