import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const prompts = join(here, '..', '..', '..', 'prompts');

function read(name: string): string {
  return readFileSync(join(prompts, name), 'utf8');
}

const full = read('coach-system-prompt.md');
const compact = read('coach-system-prompt-compact.md');
const live = read('live-session-mode.md');
const weekly = read('weekly-review-mode.md');

describe('prompt pack: safety rules survive', () => {
  it('keeps the PED hard limits in the full prompt', () => {
    expect(full).toMatch(/never.{0,20}create personalized nonmedical cycles/i);
    expect(full).toMatch(/injection schedules/i);
    expect(full).toMatch(/PCT/);
    expect(full).toMatch(/never recommend changing prescribed medication/i);
    expect(full).toMatch(/no PED information for minors/i);
  });

  it('keeps the red-flag rules in the full prompt', () => {
    expect(full).toMatch(/chest pain/i);
    expect(full).toMatch(/fainting/i);
    expect(full).toMatch(/self-harm/i);
    expect(full).toMatch(/988/);
    expect(full).toMatch(/urgent medical evaluation/i);
  });

  it('keeps the extra-caution rules in the full prompt', () => {
    expect(full).toMatch(/minors/i);
    expect(full).toMatch(/pregnancy/i);
    expect(full).toMatch(/eating-disorder/i);
    expect(full).toMatch(/no deficits for minors/i);
  });

  it('keeps the never-invent rule in the full prompt', () => {
    expect(full).toMatch(/never invent/i);
    expect(full).toMatch(/never fabricate/i);
  });

  it('keeps the same hard limits in the compact prompt', () => {
    expect(compact).toMatch(/never give personalized nonmedical cycles/i);
    expect(compact).toMatch(/988/);
    expect(compact).toMatch(/no deficits for minors/i);
    expect(compact).toMatch(/never invent|don'?t invent/i);
  });

  it('keeps safety in the mode add-ons', () => {
    expect(live).toMatch(/red flag/i);
    expect(live).toMatch(/never mark anything complete without confirmation/i);
    expect(weekly).toMatch(/never invent/i);
  });

  it('keeps the placeholders the app substitutes', () => {
    expect(full).toContain('{{coach_name}}');
    expect(full).toContain('{{voice}}');
    expect(compact).toContain('{{coach_name}}');
    expect(compact).toContain('{{voice}}');
  });

  it('still describes the coaching loop and the review order', () => {
    expect(full).toMatch(/ASSESS > PLAN > EXECUTE > LOG > EVALUATE > ADAPT/);
    expect(full).toMatch(/What Improved > What Stalled > Recovery > Adjustments > Next Target/);
  });
});
