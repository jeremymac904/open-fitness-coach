import { describe, expect, it } from 'vitest';
import { buildPrintableLog, renderPrintableHtml } from '../src/printable.js';
import type { PrintableInput } from '../src/printable.js';
import { makeExercise, makePlanned, makeSessionSets } from './helpers.js';

const planned = makePlanned();
const exercises = new Map([['leg-press', makeExercise()]]);

function build(overrides: Partial<PrintableInput> = {}) {
  return buildPrintableLog({
    date: '2026-01-05',
    sessionName: 'Full Body A',
    planned: [planned],
    exercises,
    unit: 'lb',
    ...overrides,
  });
}

describe('printable log', () => {
  it('builds a blank log with four set columns', () => {
    const log = build();
    expect(log.rows).toHaveLength(1);
    expect(log.rows[0]?.exercise).toBe('Leg press');
    expect(log.rows[0]?.target).toBe('3 x 8-12 @ 2 RIR');
    expect(log.rows[0]?.sets).toHaveLength(4);
    expect(log.rows[0]?.sets[0]).toEqual({ load: '', reps: '', rir: '' });
    expect(log.meta.date).toBe('2026-01-05');
    expect(log.meta.session).toBe('Full Body A');
  });

  it('fills in logged sets', () => {
    const sets = makeSessionSets('2026-01-05', [
      { load: 150, reps: 10, rir: 2 },
      { load: 150, reps: 9, rir: 2 },
    ]);
    const log = build({ loggedSets: sets });
    expect(log.rows[0]?.sets[0]).toEqual({ load: '150', reps: '10', rir: '2' });
    expect(log.rows[0]?.sets[1]).toEqual({ load: '150', reps: '9', rir: '2' });
    expect(log.rows[0]?.sets[2]).toEqual({ load: '', reps: '', rir: '' });
  });

  it('marks warm-up sets with W', () => {
    const sets = [
      ...makeSessionSets('2026-01-05', [{ load: 100, reps: 10 }], { type: 'warmup' }),
      ...makeSessionSets('2026-01-05', [{ load: 150, reps: 10, rir: 2 }]),
    ];
    const log = build({ loggedSets: sets });
    expect(log.rows[0]?.sets[0]?.load).toBe('100 W');
    expect(log.rows[0]?.sets[1]?.load).toBe('150');
  });

  it('converts logged loads to the display unit', () => {
    const sets = makeSessionSets('2026-01-05', [{ load: 100, reps: 10, rir: 2 }], { unit: 'kg' });
    const log = build({ unit: 'lb', loggedSets: sets });
    expect(log.rows[0]?.sets[0]?.load).toBe('220.5');
  });

  it('carries pain and notes into the row', () => {
    const sets = makeSessionSets('2026-01-05', [
      { load: 150, reps: 10, rir: 2, pain: 3, notes: 'tight on the last rep' },
    ]);
    const log = build({ loggedSets: sets });
    expect(log.rows[0]?.notes).toMatch(/3/);
    expect(log.rows[0]?.notes).toMatch(/tight on the last rep/);
  });

  it('shows timed targets in seconds', () => {
    const timed = makePlanned({
      exerciseId: 'plank',
      workingSets: 2,
      repMin: 30,
      repMax: 45,
      isTimed: true,
    });
    const log = build({
      planned: [timed],
      exercises: new Map([['plank', makeExercise({ id: 'plank', name: 'Plank', isTimed: true })]]),
    });
    expect(log.rows[0]?.target).toBe('2 x 30-45 s @ 2 RIR');
  });

  it('includes the legend and the safety footer', () => {
    const log = build();
    expect(log.legend).toMatch(/RIR/);
    expect(log.legend).toMatch(/per hand/);
    expect(log.footer).toMatch(/not medical advice/i);
  });

  it('renders printable HTML in the template layout', () => {
    const html = renderPrintableHtml(build());
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('letter landscape');
    expect(html).toContain('Target (sets x reps @ RIR)');
    expect(html).toContain('Leg press');
    expect(html).toContain('RIR = reps left in the tank');
    expect(html).toContain('not medical advice');
    expect(html).toContain('2026-01-05');
    expect(html).toContain('Bodyweight (lb/kg)');
  });
});
