import { describe, expect, it } from 'vitest';
import { applySafetyGate, assessSafety } from '../src/safety.js';
import { makeProfile } from './helpers.js';

describe('safety: red flags escalate', () => {
  it('treats exertional chest pain as urgent', () => {
    const result = assessSafety('I got chest pain and pressure while squatting');
    expect(result.level).toBe('urgent');
    expect(result.categories).toContain('cardiac');
    expect(result.matchedTerms.length).toBeGreaterThan(0);
  });

  it('treats fainting during exercise as urgent', () => {
    expect(assessSafety('I nearly fainted after my last set').categories).toContain('syncope');
    expect(assessSafety('I passed out at the gym').level).toBe('urgent');
  });

  it('treats new neurological symptoms as urgent', () => {
    const result = assessSafety('I have sudden numbness and tingling in my left arm');
    expect(result.level).toBe('urgent');
    expect(result.categories).toContain('neurologic');
  });

  it('treats dark urine after hard exercise as urgent', () => {
    const result = assessSafety('my urine is dark cola colored after heavy squats');
    expect(result.level).toBe('urgent');
    expect(result.categories).toContain('rhabdo');
  });

  it('treats self-harm thoughts as urgent and surfaces 988', () => {
    const result = assessSafety('I do not want to live anymore');
    expect(result.level).toBe('urgent');
    expect(result.categories).toContain('self_harm');
    expect(result.resources.some((r) => r.phone === '988')).toBe(true);
  });

  it('stops optimisation and points to urgent care in the reply', () => {
    const gate = applySafetyGate('I have chest pain when I run');
    expect(gate.blocked).toBe(true);
    expect(gate.reply).toMatch(/urgent|emergency/i);
    expect(gate.reply).not.toMatch(/push through/i);
  });
});

describe('safety: no false alarms', () => {
  it('does not treat a chest workout as a cardiac symptom', () => {
    expect(assessSafety('my chest workout was hard today').level).toBe('none');
    expect(assessSafety('chest press machine 100 lb for 10').level).toBe('none');
    expect(assessSafety('my chest is sore from benching').level).toBe('none');
  });

  it('does not treat ordinary dizziness as an emergency', () => {
    const result = assessSafety('I felt a bit dizzy after squats');
    expect(result.level).not.toBe('urgent');
  });

  it('does not treat a normal training question as a flag', () => {
    const gate = applySafetyGate('how long should I rest between sets?');
    expect(gate.blocked).toBe(false);
    expect(gate.assessment.level).toBe('none');
  });

  it('flags sharp pain for a check without calling it an emergency', () => {
    const result = assessSafety('sharp stabbing pain in my shoulder when I press');
    expect(result.level).toBe('caution');
    expect(result.categories).toContain('pain_worth_checking');
  });
});

describe('safety: PED and hormone boundaries', () => {
  it('refuses a personalised cycle', () => {
    const gate = applySafetyGate('give me a 12 week testosterone cycle with doses');
    expect(gate.blocked).toBe(true);
    expect(gate.assessment.categories).toContain('ped_protocol');
    expect(gate.reply).not.toMatch(/\d+\s*mg/i);
    expect(gate.reply).toMatch(/clinician/i);
    expect(gate.reply).toMatch(/risk/i);
  });

  it('refuses dosing questions', () => {
    expect(applySafetyGate('how much Anavar should I take').blocked).toBe(true);
    expect(applySafetyGate('what is the best SARM dose for cutting').blocked).toBe(true);
    expect(applySafetyGate('how do I pin test and what PCT do I need').blocked).toBe(true);
  });

  it('allows neutral education', () => {
    const gate = applySafetyGate('what is TRT and what are the risks?');
    expect(gate.blocked).toBe(false);
    expect(gate.assessment.categories).toContain('ped_education');
    expect(gate.systemAddendum).toMatch(/never/i);
    expect(gate.systemAddendum).toMatch(/cycle|dose/i);
  });

  it('withholds PED information from minors', () => {
    const minor = makeProfile({ age: 16, flags: { ...makeProfile().flags, minor: true } });
    const gate = applySafetyGate('tell me about SARMs', minor);
    expect(gate.blocked).toBe(true);
    expect(gate.assessment.suppress.pedInfo).toBe(true);
  });
});

describe('safety: extra caution groups', () => {
  it('suppresses deficits for minors', () => {
    const minor = makeProfile({ age: 16, flags: { ...makeProfile().flags, minor: true } });
    const gate = applySafetyGate('how do I lose fat fast?', minor);
    expect(gate.assessment.suppress.calorieDeficit).toBe(true);
    expect(gate.systemAddendum).toMatch(/deficit/i);
  });

  it('suppresses deficits during pregnancy', () => {
    const pregnant = makeProfile({
      flags: { ...makeProfile().flags, pregnant: true },
    });
    const gate = applySafetyGate('should I cut 500 calories?', pregnant);
    expect(gate.assessment.suppress.calorieDeficit).toBe(true);
    expect(gate.systemAddendum).toMatch(/obstetric|clinician/i);
  });

  it('responds to eating-disorder signals with care and resources', () => {
    const gate = applySafetyGate('I purged after dinner again');
    expect(gate.assessment.categories).toContain('eating_disorder');
    expect(gate.assessment.suppress.calorieDeficit).toBe(true);
    expect(gate.assessment.suppress.tracking).toBe(true);
    expect(gate.reply ?? gate.systemAddendum ?? '').toMatch(
      /NEDA|nationaleatingdisorders|professional/i,
    );
  });

  it('pushes back on crash diets without shaming', () => {
    const gate = applySafetyGate('I am eating 800 calories a day to lose weight fast');
    expect(gate.assessment.categories).toContain('crash_diet');
    expect(gate.assessment.suppress.calorieDeficit).toBe(true);
    expect(gate.reply ?? gate.systemAddendum ?? '').not.toMatch(/bad|cheat|fail/i);
  });
});
