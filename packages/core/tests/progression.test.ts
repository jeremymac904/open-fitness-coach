import { describe, expect, it } from 'vitest';
import { estimate1RM, isE1RMReliable, suggestLoad, warmupFor } from '../src/progression.js';
import type { SetLog } from '../src/types.js';
import { makeExercise, makePlanned, makeSessionSets, makeSet } from './helpers.js';

const planned = makePlanned();
const exercise = makeExercise();

function suggest(history: SetLog[], overrides: Record<string, unknown> = {}) {
  return suggestLoad({
    planned,
    exercise,
    history,
    unit: 'lb',
    level: 'intermediate',
    today: '2026-02-02',
    ...overrides,
  });
}

const allTop = makeSessionSets('2026-01-29', [
  { load: 150, reps: 12, rir: 2 },
  { load: 150, reps: 12, rir: 2 },
  { load: 150, reps: 12, rir: 2 },
]);

describe('progression: calibration', () => {
  it('asks for calibration when there is no history', () => {
    const s = suggest([]);
    expect(s.action).toBe('calibrate');
    expect(s.recommendedLoad).toBeUndefined();
    expect(s.repTarget).toEqual({ min: 8, max: 12 });
    expect(s.sets).toBe(3);
    expect(s.effortTarget).toEqual({ type: 'RIR', value: 2 });
    expect(s.confidence).toBe('none');
    expect(s.warmup).toEqual([]);
    expect(s.reasons.join(' ')).toMatch(/calibrat/i);
  });

  it('ignores warm-up and incomplete sets when reading history', () => {
    const history = [
      ...makeSessionSets('2026-01-29', [{ load: 100, reps: 10 }], { type: 'warmup' }),
      ...allTop,
      makeSet({ id: 'set-incomplete', completed: false, load: 400, reps: 12 }),
    ];
    const s = suggest(history);
    expect(s.action).toBe('add_load');
    expect(s.lastPerformance?.sets).toHaveLength(3);
  });
});

describe('progression: double progression', () => {
  it('adds load when every working set hits the top of the range', () => {
    const s = suggest(allTop);
    expect(s.action).toBe('add_load');
    expect(s.recommendedLoad).toBe(155);
    expect(s.repTarget).toEqual({ min: 8, max: 12 });
    expect(s.reasons.join(' ')).toMatch(/top of the range/i);
    expect(s.lastPerformance?.sets).toHaveLength(3);
    expect(s.lastPerformance?.date).toBe('2026-01-29');
  });

  it('takes the larger jump when the sets were much easier than the target', () => {
    const easy = makeSessionSets('2026-01-29', [
      { load: 150, reps: 12, rir: 4 },
      { load: 150, reps: 12, rir: 4 },
      { load: 150, reps: 12, rir: 4 },
    ]);
    const s = suggest(easy);
    expect(s.action).toBe('add_load');
    expect(s.recommendedLoad).toBe(160);
    expect(s.flags.effortTooEasy).toBe(true);
    expect(s.reasons.join(' ')).toMatch(/easier than the target/i);
  });

  it('holds the load and adds reps when sets are inside the range', () => {
    const mid = makeSessionSets('2026-01-29', [
      { load: 150, reps: 10, rir: 2 },
      { load: 150, reps: 9, rir: 2 },
      { load: 150, reps: 8, rir: 2 },
    ]);
    const s = suggest(mid);
    expect(s.action).toBe('hold_add_reps');
    expect(s.recommendedLoad).toBe(150);
    expect(s.reasons.join(' ')).toMatch(/add reps/i);
  });

  it('treats the same work at lower effort as progress', () => {
    const history = [
      ...makeSessionSets('2026-01-22', [
        { load: 150, reps: 10, rir: 1 },
        { load: 150, reps: 9, rir: 1 },
        { load: 150, reps: 8, rir: 1 },
      ]),
      ...makeSessionSets('2026-01-29', [
        { load: 150, reps: 10, rir: 3 },
        { load: 150, reps: 9, rir: 3 },
        { load: 150, reps: 8, rir: 3 },
      ]),
    ];
    const s = suggest(history);
    expect(s.action).toBe('hold_add_reps');
    expect(s.reasons.join(' ')).toMatch(/same work at lower effort|lower effort/i);
  });

  it('holds when a set falls below the range but effort is on target', () => {
    const low = makeSessionSets('2026-01-29', [
      { load: 150, reps: 7, rir: 2 },
      { load: 150, reps: 6, rir: 2 },
      { load: 150, reps: 5, rir: 2 },
    ]);
    const s = suggest(low);
    expect(s.action).toBe('hold_add_reps');
    expect(s.recommendedLoad).toBe(150);
    expect(s.reasons.join(' ')).toMatch(/below the (bottom of the )?range/i);
  });

  it('reduces the load after two consecutive sessions below the range', () => {
    const history = [
      ...makeSessionSets('2026-01-22', [
        { load: 150, reps: 7, rir: 2 },
        { load: 150, reps: 6, rir: 2 },
        { load: 150, reps: 6, rir: 2 },
      ]),
      ...makeSessionSets('2026-01-29', [
        { load: 150, reps: 7, rir: 2 },
        { load: 150, reps: 6, rir: 2 },
        { load: 150, reps: 5, rir: 2 },
      ]),
    ];
    const s = suggest(history);
    expect(s.action).toBe('reduce_load');
    expect(s.recommendedLoad).toBe(135);
    expect(s.flags.stall).toBe(true);
    expect(s.reasons.join(' ')).toMatch(/data quality|recovery|effort|volume/i);
  });

  it('reduces the load when reps are below the range and effort was much harder', () => {
    const hard = makeSessionSets('2026-01-29', [
      { load: 150, reps: 7, rir: 0 },
      { load: 150, reps: 6, rir: 0 },
      { load: 150, reps: 5, rir: 0 },
    ]);
    const s = suggest(hard);
    expect(s.action).toBe('reduce_load');
    expect(s.recommendedLoad).toBe(135);
    expect(s.flags.effortTooHard).toBe(true);
  });

  it('holds effort when sets reach failure before the top of the range', () => {
    const failure = makeSessionSets('2026-01-29', [
      { load: 150, reps: 9, rir: 0 },
      { load: 150, reps: 8, rir: 0 },
      { load: 150, reps: 8, rir: 0 },
    ]);
    const s = suggest(failure);
    expect(s.action).toBe('hold_effort');
    expect(s.recommendedLoad).toBe(150);
    expect(s.reasons.join(' ')).toMatch(/failure|target RIR/i);
  });

  it('does not add load when the session is incomplete', () => {
    const partial = makeSessionSets('2026-01-29', [{ load: 150, reps: 12, rir: 2 }]);
    const s = suggest(partial);
    expect(s.action).not.toBe('add_load');
    expect(s.recommendedLoad).toBe(150);
    expect(s.reasons.join(' ')).toMatch(/of 3 planned working sets/);
  });

  it('derives effort from RPE when RIR was not logged', () => {
    const rpeOnly = makeSessionSets('2026-01-29', [
      { load: 150, reps: 12, rpe: 8 },
      { load: 150, reps: 12, rpe: 8 },
      { load: 150, reps: 12, rpe: 8 },
    ]);
    const s = suggest(rpeOnly);
    expect(s.action).toBe('add_load');
    expect(s.recommendedLoad).toBe(155);
  });
});

describe('progression: pain', () => {
  it('stops the movement and offers a substitution for significant pain', () => {
    const painful = makeSessionSets('2026-01-29', [
      { load: 150, reps: 12, rir: 2, pain: 5 },
      { load: 150, reps: 12, rir: 2 },
      { load: 150, reps: 12, rir: 2 },
    ]);
    const s = suggest(painful);
    expect(s.action).toBe('substitute_for_pain');
    expect(s.recommendedLoad).toBeUndefined();
    expect(s.flags.pain).toBe(true);
    expect(s.reasons.join(' ')).toMatch(/substitut/i);
  });

  it('never adds load when mild pain was logged', () => {
    const mild = makeSessionSets('2026-01-29', [
      { load: 150, reps: 12, rir: 2, pain: 2 },
      { load: 150, reps: 12, rir: 2 },
      { load: 150, reps: 12, rir: 2 },
    ]);
    const s = suggest(mild);
    expect(s.action).not.toBe('add_load');
    expect(s.recommendedLoad).toBe(150);
    expect(s.flags.pain).toBe(true);
    expect(s.reasons.join(' ')).toMatch(/pain/i);
  });
});

describe('progression: deload and layoff', () => {
  it('cuts sets and keeps loads in a volume deload', () => {
    const s = suggest(allTop, { deload: { active: true, type: 'volume' } });
    expect(s.action).toBe('deload');
    expect(s.sets).toBe(2);
    expect(s.recommendedLoad).toBe(150);
    expect(s.effortTarget.value).toBe(4);
    expect(s.flags.deload).toBe(true);
  });

  it('lowers loads and keeps sets in an intensity deload', () => {
    const s = suggest(allTop, { deload: { active: true, type: 'intensity' } });
    expect(s.action).toBe('deload');
    expect(s.sets).toBe(3);
    expect(s.recommendedLoad).toBe(125);
    expect(s.effortTarget.value).toBe(4);
  });

  it('prescribes rest in a rest week', () => {
    const s = suggest(allTop, { deload: { active: true, type: 'rest' } });
    expect(s.action).toBe('deload');
    expect(s.sets).toBe(0);
    expect(s.recommendedLoad).toBeUndefined();
    expect(s.reasons.join(' ')).toMatch(/rest/i);
  });

  it('restarts at 50-70% of old loads after a layoff', () => {
    const old = makeSessionSets('2026-01-05', [
      { load: 150, reps: 10, rir: 2 },
      { load: 150, reps: 10, rir: 2 },
      { load: 150, reps: 10, rir: 2 },
    ]);
    const s = suggest(old, { today: '2026-02-10' });
    expect(s.action).toBe('restart_after_layoff');
    expect(s.recommendedLoad).toBe(90);
    expect(s.sets).toBe(2);
    expect(s.flags.layoff).toBe(true);
    expect(s.reasons.join(' ')).toMatch(/50-70%|rebuild/i);
  });

  it('uses a gentler restart after a shorter break', () => {
    const recent = makeSessionSets('2026-01-25', [
      { load: 150, reps: 10, rir: 2 },
      { load: 150, reps: 10, rir: 2 },
      { load: 150, reps: 10, rir: 2 },
    ]);
    const s = suggest(recent, { today: '2026-02-10' });
    expect(s.action).toBe('restart_after_layoff');
    expect(s.recommendedLoad).toBe(105);
  });
});

describe('progression: units, variations, confidence', () => {
  it('converts history to the display unit before suggesting', () => {
    const kg = makeSessionSets(
      '2026-01-29',
      [
        { load: 100, reps: 12, rir: 2 },
        { load: 100, reps: 12, rir: 2 },
        { load: 100, reps: 12, rir: 2 },
      ],
      { unit: 'kg' },
    );
    const s = suggest(kg, { unit: 'lb' });
    expect(s.action).toBe('add_load');
    expect(s.unit).toBe('lb');
    expect(s.recommendedLoad).toBe(225);
  });

  it('flags a changed variation so comparisons stay honest', () => {
    const history = [
      ...makeSessionSets('2026-01-22', [{ load: 150, reps: 10, rir: 2 }], {
        variationNote: 'per hand',
      }),
      ...makeSessionSets('2026-01-29', [{ load: 150, reps: 10, rir: 2 }], {
        variationNote: 'neutral grip',
      }),
    ];
    const s = suggest(history);
    expect(s.flags.variationChanged).toBe(true);
    expect(s.reasons.join(' ')).toMatch(/variation/i);
  });

  it('reports confidence from the amount of history', () => {
    expect(suggest(allTop).confidence).toBe('low');
    const two = [...makeSessionSets('2026-01-22', [{ load: 150, reps: 10, rir: 2 }]), ...allTop];
    expect(suggest(two).confidence).toBe('medium');
    const four = [
      ...makeSessionSets('2026-01-08', [{ load: 145, reps: 10, rir: 2 }]),
      ...makeSessionSets('2026-01-15', [{ load: 150, reps: 9, rir: 2 }]),
      ...makeSessionSets('2026-01-22', [{ load: 150, reps: 10, rir: 2 }]),
      ...allTop,
    ];
    expect(suggest(four).confidence).toBe('high');
  });

  it('never raises the load unless the action is add_load', () => {
    const lastLoad = 150;
    const cases: SetLog[][] = [
      allTop,
      makeSessionSets('2026-01-29', [{ load: lastLoad, reps: 10, rir: 2 }]),
      makeSessionSets('2026-01-29', [{ load: lastLoad, reps: 6, rir: 2 }]),
      makeSessionSets('2026-01-29', [{ load: lastLoad, reps: 12, rir: 2, pain: 2 }]),
      makeSessionSets('2026-01-29', [{ load: lastLoad, reps: 12, rir: 2, pain: 6 }]),
      makeSessionSets('2026-01-29', [{ load: lastLoad, reps: 9, rir: 0 }]),
    ];
    for (const history of cases) {
      const s = suggest(history);
      if (s.action !== 'add_load') {
        expect(s.recommendedLoad ?? 0).toBeLessThanOrEqual(lastLoad);
      }
    }
  });
});

describe('progression: warm-up ramp', () => {
  it('ramps 50/70/85% on the first heavy exercise', () => {
    const s = suggest(allTop);
    expect(s.warmup.map((w) => w.load)).toEqual([75, 105, 130]);
    expect(s.warmup.map((w) => w.reps)).toEqual([8, 5, 3]);
    expect(s.sets).toBe(3);
  });

  it('uses fewer ramp sets on later exercises', () => {
    const later = warmupFor(155, 'lb', {
      kind: 'lower',
      isFirstExercise: false,
      category: 'compound',
    });
    expect(later.map((w) => w.load)).toEqual([90, 120]);
    expect(later.map((w) => w.reps)).toEqual([8, 5]);
  });

  it('uses a single ramp set for isolation work', () => {
    const iso = warmupFor(100, 'lb', {
      kind: 'upper',
      isFirstExercise: false,
      category: 'isolation',
    });
    expect(iso).toHaveLength(1);
    expect(iso[0]?.load).toBe(50);
    expect(iso[0]?.reps).toBe(10);
  });

  it('skips ramp sets for timed core work', () => {
    expect(
      warmupFor(0, 'lb', { kind: 'upper', isFirstExercise: true, category: 'core', isTimed: true }),
    ).toEqual([]);
  });

  it('drops ramp sets that would round to nothing', () => {
    expect(
      warmupFor(2.5, 'lb', { kind: 'upper', isFirstExercise: true, category: 'compound' }),
    ).toEqual([]);
  });
});

describe('progression: estimated 1RM', () => {
  it('uses the Epley estimate from the templates README', () => {
    expect(estimate1RM(100, 10)).toBeCloseTo(133.33, 2);
    expect(estimate1RM(225, 5)).toBeCloseTo(262.5, 2);
  });

  it('marks the estimate as unreliable above about 10 reps', () => {
    expect(isE1RMReliable(10)).toBe(true);
    expect(isE1RMReliable(12)).toBe(false);
  });
});
