import {
  EQUIPMENT_PRESETS,
  applySafetyGate,
  equipmentPreset,
  type EquipmentPreset,
  type ExperienceLevel,
  type Goal,
  type Profile,
  type Settings,
  type Voice,
} from '@ofc/core';
import { useEffect, useMemo, useState } from 'react';
import { Banner, Button, Card, Disclaimer, Eyebrow, Field, inputClass } from '../../components/ui';
import { saveProfile } from '../../lib/repo';

/**
 * Intake wizard, following knowledge/assessment-intake.md: a few related
 * questions at a time, never a giant questionnaire, never re-asking something
 * already answered, and never assuming experience, medical status or drug use.
 * The draft is saved on every step so a reload resumes where the person left off.
 */

const STEP_KEY = 'ofc.onboarding.step';

const GOALS: { value: Goal; label: string; hint: string }[] = [
  { value: 'muscle', label: 'Build muscle', hint: 'Size and shape' },
  { value: 'strength', label: 'Get stronger', hint: 'Heavier lifts, fewer reps' },
  { value: 'fat_loss', label: 'Lose fat', hint: 'Keep muscle while losing weight' },
  { value: 'health', label: 'Health and energy', hint: 'Feel better, move more' },
  { value: 'performance', label: 'Performance', hint: 'Sport or event goals' },
  { value: 'recomp', label: 'Recomposition', hint: 'Slow change at a stable weight' },
];

const EXPERIENCE: { value: ExperienceLevel; label: string; hint: string }[] = [
  {
    value: 'beginner',
    label: 'New or returning',
    hint: 'Under about 6 months of consistent lifting',
  },
  { value: 'intermediate', label: 'Consistent', hint: 'About 6 months to a few years' },
  { value: 'advanced', label: 'Experienced', hint: 'Years of consistent, structured training' },
];

const VOICES: { value: Voice; label: string; hint: string }[] = [
  { value: 'calm', label: 'Calm and supportive', hint: 'Patient, reassuring' },
  { value: 'blunt', label: 'Blunt coach', hint: 'Direct, no nonsense, still respectful' },
  { value: 'analytical', label: 'Analytical', hint: 'Data first, explains the reasoning' },
  { value: 'playful', label: 'Playful', hint: 'Light and humorous' },
];

const DAYS = [2, 3, 4, 5, 6];
const MINUTES = [30, 45, 60, 75, 90];

interface StepDef {
  id: string;
  title: string;
  intro: string;
}

const STEPS: StepDef[] = [
  {
    id: 'start',
    title: 'Three questions to start',
    intro:
      'No profile means no plan. Answer these three and we will build from there instead of handing you a generic program.',
  },
  {
    id: 'direction',
    title: 'Where you are heading',
    intro: 'Goals, priorities and how long you have been training.',
  },
  {
    id: 'logistics',
    title: 'What your week looks like',
    intro: 'The plan has to fit your life, not the other way around.',
  },
  {
    id: 'body',
    title: 'Your body and limits',
    intro:
      'Only what changes the plan. Health details stay on this device and you can skip anything you would rather not share.',
  },
  {
    id: 'recovery',
    title: 'Recovery and life load',
    intro:
      'Training is a stressor. Sleep, stress and daily activity decide how much you can recover from.',
  },
  {
    id: 'food',
    title: 'Food, if you want help with it',
    intro: 'Optional. Skip it if you only want training help.',
  },
  {
    id: 'supplements',
    title: 'Supplements and medications',
    intro: 'Optional. Only what matters for coaching.',
  },
  {
    id: 'voice',
    title: 'How you want to be coached',
    intro: 'Voice changes the tone, never the safety rules.',
  },
  { id: 'review', title: 'Here is what I have', intro: 'Fix anything that is wrong, then start.' },
];

type YesNo = 'yes' | 'no' | 'skip';

function emptyProfile(settings: Settings): Profile {
  const now = new Date().toISOString();
  return {
    id: 'profile',
    createdAt: now,
    updatedAt: now,
    units: settings.units,
    primaryGoal: 'muscle',
    goals: ['muscle'],
    experience: 'beginner',
    scheduleDaysPerWeek: 3,
    sessionMinutes: 60,
    equipment: equipmentPreset('full_gym'),
    preferences: { liked: [], disliked: [] },
    limits: [],
    recovery: {},
    supplements: [],
    medications: [],
    flags: {
      minor: false,
      pregnant: false,
      eatingDisorderSigns: false,
      medicalCondition: false,
      clinicianLimits: false,
    },
    voice: settings.voice,
    coachName: settings.coachName,
    remindersOptIn: { training: false, meals: false, hydration: false, meds: false },
    onboarding: { completed: false, skipped: [] },
  };
}

function parseLimits(text: string): Profile['limits'] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line.toLowerCase() !== 'none')
    .map((line) => {
      const separator = line.indexOf(':');
      if (separator === -1) return { area: 'general', note: line };
      return { area: line.slice(0, separator).trim(), note: line.slice(separator + 1).trim() };
    });
}

function Choice({
  selected,
  onSelect,
  label,
  hint,
}: {
  selected: boolean;
  onSelect: () => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
        selected ? 'border-iron bg-iron text-chalk' : 'border-line bg-paper hover:bg-chalk'
      }`}
    >
      <span className="block text-sm font-medium">{label}</span>
      {hint ? (
        <span className={`block text-xs ${selected ? 'text-chalk/80' : 'text-steel'}`}>{hint}</span>
      ) : null}
    </button>
  );
}

function YesNoRow({
  question,
  value,
  onChange,
}: {
  question: string;
  value?: YesNo;
  onChange: (value: YesNo) => void;
}) {
  const options: { value: YesNo; label: string }[] = [
    { value: 'no', label: 'No' },
    { value: 'yes', label: 'Yes' },
    { value: 'skip', label: 'Prefer not to say' },
  ];
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{question}</legend>
      <div className="grid grid-cols-3 gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={value === option.value}
            className={`min-h-11 rounded-lg border px-2 text-xs font-medium transition-colors ${
              value === option.value
                ? 'border-iron bg-iron text-chalk'
                : 'border-line bg-paper hover:bg-chalk'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Onboarding({
  settings,
  existing,
}: {
  settings: Settings;
  existing: Profile | null;
}) {
  const [draft, setDraft] = useState<Profile>(() => existing ?? emptyProfile(settings));
  const [stepIndex, setStepIndex] = useState(() => {
    const saved = Number(window.localStorage.getItem(STEP_KEY));
    return Number.isInteger(saved) && saved >= 0 && saved < STEPS.length ? saved : 0;
  });
  const [trainingText, setTrainingText] = useState(draft.trainingStatus ?? '');
  const [limitsText, setLimitsText] = useState(
    draft.limits.map((limit) => `${limit.area}: ${limit.note}`).join('\n'),
  );
  const [goalChosen, setGoalChosen] = useState(Boolean(existing));
  const [experienceChosen, setExperienceChosen] = useState(Boolean(existing));
  const [logisticsChosen, setLogisticsChosen] = useState(Boolean(existing));
  const [preset, setPreset] = useState<EquipmentPreset>('full_gym');
  const [pregnancy, setPregnancy] = useState<YesNo>();
  const [conditions, setConditions] = useState<YesNo>();
  const [clinicianLimits, setClinicianLimits] = useState<YesNo>();
  const [eatingDisorder, setEatingDisorder] = useState<YesNo>();
  const [acknowledged, setAcknowledged] = useState(false);
  const [saving, setSaving] = useState(false);

  const step = STEPS[stepIndex]!;

  useEffect(() => {
    window.localStorage.setItem(STEP_KEY, String(stepIndex));
  }, [stepIndex]);

  const screeningText = [
    trainingText,
    limitsText,
    draft.whyItMatters ?? '',
    draft.food?.notes ?? '',
  ]
    .filter(Boolean)
    .join(' \n ');
  const gate = useMemo(
    () => applySafetyGate(screeningText, { flags: draft.flags, age: draft.age }),
    [screeningText, draft.flags, draft.age],
  );
  const urgent = gate.assessment.level === 'urgent';
  const minor = draft.age !== undefined && draft.age < 18;

  const update = (patch: Partial<Profile>) =>
    setDraft((current) => ({ ...current, ...patch, updatedAt: new Date().toISOString() }));

  const canAdvance = (): boolean => {
    if (urgent && !acknowledged) return false;
    switch (step.id) {
      case 'start':
        return goalChosen && trainingText.trim().length > 0 && limitsText.trim().length > 0;
      case 'direction':
        return experienceChosen;
      case 'logistics':
        return logisticsChosen;
      case 'body':
        return (
          pregnancy !== undefined &&
          conditions !== undefined &&
          clinicianLimits !== undefined &&
          eatingDisorder !== undefined
        );
      default:
        return true;
    }
  };

  const persist = async (next: Profile) => {
    setSaving(true);
    await saveProfile(next);
    setSaving(false);
  };

  const goNext = async () => {
    let next = draft;
    if (step.id === 'start') {
      next = { ...draft, trainingStatus: trainingText.trim(), limits: parseLimits(limitsText) };
    }
    if (step.id === 'body') {
      next = {
        ...draft,
        flags: {
          ...draft.flags,
          minor,
          pregnant: pregnancy === 'yes',
          medicalCondition: conditions === 'yes',
          clinicianLimits: clinicianLimits === 'yes',
          eatingDisorderSigns: eatingDisorder === 'yes',
        },
      };
    }
    if (next !== draft) {
      setDraft(next);
      await persist(next);
    }
    if (stepIndex < STEPS.length - 1) setStepIndex(stepIndex + 1);
  };

  const finish = async () => {
    const completed: Profile = {
      ...draft,
      limits: draft.limits.length > 0 ? draft.limits : parseLimits(limitsText),
      onboarding: { completed: true, completedAt: new Date().toISOString(), skipped: [] },
      updatedAt: new Date().toISOString(),
    };
    setSaving(true);
    await saveProfile(completed);
    window.localStorage.removeItem(STEP_KEY);
    setSaving(false);
  };

  const finishEarly = async () => {
    const completed: Profile = {
      ...draft,
      trainingStatus: trainingText.trim() || draft.trainingStatus,
      limits: parseLimits(limitsText),
      onboarding: {
        completed: true,
        completedAt: new Date().toISOString(),
        skipped: ['body', 'recovery', 'food', 'supplements', 'voice'],
      },
      updatedAt: new Date().toISOString(),
    };
    setSaving(true);
    await saveProfile(completed);
    window.localStorage.removeItem(STEP_KEY);
    setSaving(false);
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <header className="mb-6">
        <Eyebrow>
          Step {stepIndex + 1} of {STEPS.length}
        </Eyebrow>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{step.title}</h1>
        <p className="mt-2 text-sm text-steel">{step.intro}</p>
        <div className="mt-4 h-1 w-full rounded-full bg-line">
          <div
            className="h-1 rounded-full bg-iron transition-all"
            style={{ width: `${((stepIndex + 1) / STEPS.length) * 100}%` }}
          />
        </div>
      </header>

      <div className="sticky top-0 z-30 -mx-4 mb-4 space-y-3 bg-chalk px-4 py-2 shadow-sm">
        {urgent ? (
          <div>
            <Banner tone="urgent" title="Please read this before continuing">
              <p className="whitespace-pre-line">{gate.reply}</p>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(event) => setAcknowledged(event.target.checked)}
                  className="mt-1 h-4 w-4"
                />
                <span>I have read this and I am not training through it today.</span>
              </label>
            </Banner>
          </div>
        ) : gate.reply ? (
          <div className="mb-4">
            <Banner tone="caution">
              <p className="whitespace-pre-line">{gate.reply}</p>
            </Banner>
          </div>
        ) : null}

        {minor ? (
          <div className="mb-4">
            <Banner tone="caution" title="Under 18">
              <p>
                Strength training is fine and beneficial with good supervision and technique. This
                app will not set calorie deficits or weight-loss targets for you, and it will not
                give information about PEDs or SARMs. Talk with a parent or guardian and a qualified
                coach or clinician.
              </p>
            </Banner>
          </div>
        ) : null}

        {draft.flags.eatingDisorderSigns ? (
          <div className="mb-4">
            <Banner tone="caution" title="Thank you for telling me">
              <p>
                This app will not set calorie deficits, weight targets or tracking plans for you. A
                clinician, therapist or registered dietitian experienced in eating disorders can
                help, and the National Eating Disorders Association
                (https://www.nationaleatingdisorders.org/) is a good place to start. We can keep the
                focus on strength, energy and enjoying training.
              </p>
            </Banner>
          </div>
        ) : null}
      </div>

      <Card className="space-y-5">
        {step.id === 'start' ? (
          <>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">What is your main goal right now?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {GOALS.map((goal) => (
                  <Choice
                    key={goal.value}
                    label={goal.label}
                    hint={goal.hint}
                    selected={goalChosen && draft.primaryGoal === goal.value}
                    onSelect={() => {
                      setGoalChosen(true);
                      update({ primaryGoal: goal.value, goals: [goal.value] });
                    }}
                  />
                ))}
              </div>
            </fieldset>

            <Field
              label="What does your training look like at the moment?"
              hint="Type none if you are not training. Include anything you have been doing consistently."
            >
              <textarea
                className={`${inputClass} min-h-24 py-2`}
                value={trainingText}
                onChange={(event) => setTrainingText(event.target.value)}
                placeholder="Example: 2 gym sessions a week, mostly machines and dumbbells"
              />
            </Field>

            <Field
              label="Any injuries or medical restrictions I should know about?"
              hint="One per line, area first. Type none if there are none."
            >
              <textarea
                className={`${inputClass} min-h-24 py-2`}
                value={limitsText}
                onChange={(event) => setLimitsText(event.target.value)}
                placeholder="Example: lower back: disc irritation, avoid heavy spinal loading"
              />
              <button
                type="button"
                onClick={() => setLimitsText('none')}
                className="mt-2 rounded-lg border border-line px-3 py-1.5 text-xs text-steel hover:bg-chalk"
              >
                No injuries or restrictions
              </button>
            </Field>
          </>
        ) : null}

        {step.id === 'direction' ? (
          <>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">
                How long have you trained consistently?
              </legend>
              <div className="grid gap-2">
                {EXPERIENCE.map((option) => (
                  <Choice
                    key={option.value}
                    label={option.label}
                    hint={option.hint}
                    selected={experienceChosen && draft.experience === option.value}
                    onSelect={() => {
                      setExperienceChosen(true);
                      update({ experience: option.value });
                    }}
                  />
                ))}
              </div>
            </fieldset>

            <Field
              label="Anything else you want to prioritise?"
              hint="Optional. Pick as many as fit."
            >
              <div className="grid gap-2 sm:grid-cols-2">
                {GOALS.map((goal) => {
                  const active = draft.goals.includes(goal.value);
                  return (
                    <Choice
                      key={goal.value}
                      label={goal.label}
                      selected={active}
                      onSelect={() => {
                        const goals = active
                          ? draft.goals.filter((value) => value !== goal.value)
                          : [...draft.goals, goal.value];
                        update({ goals: goals.length > 0 ? goals : [draft.primaryGoal] });
                      }}
                    />
                  );
                })}
              </div>
            </Field>

            <Field label="Timeline or target date" hint="Optional.">
              <input
                className={inputClass}
                value={draft.goalTimeline ?? ''}
                onChange={(event) => update({ goalTimeline: event.target.value })}
                placeholder="Example: 12 weeks, or a wedding in June"
              />
            </Field>

            <Field label="Why does it matter to you?" hint="Optional. Your own words.">
              <textarea
                className={`${inputClass} min-h-20 py-2`}
                value={draft.whyItMatters ?? ''}
                onChange={(event) => update({ whyItMatters: event.target.value })}
              />
            </Field>
          </>
        ) : null}

        {step.id === 'logistics' ? (
          <>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Days per week you can train</legend>
              <div className="grid grid-cols-5 gap-2">
                {DAYS.map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => {
                      setLogisticsChosen(true);
                      update({ scheduleDaysPerWeek: days });
                    }}
                    aria-pressed={logisticsChosen && draft.scheduleDaysPerWeek === days}
                    className={`num min-h-11 rounded-lg border text-sm font-medium ${
                      logisticsChosen && draft.scheduleDaysPerWeek === days
                        ? 'border-iron bg-iron text-chalk'
                        : 'border-line bg-paper hover:bg-chalk'
                    }`}
                  >
                    {days}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Minutes per session</legend>
              <div className="grid grid-cols-5 gap-2">
                {MINUTES.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => {
                      setLogisticsChosen(true);
                      update({ sessionMinutes: minutes });
                    }}
                    aria-pressed={logisticsChosen && draft.sessionMinutes === minutes}
                    className={`num min-h-11 rounded-lg border text-sm font-medium ${
                      logisticsChosen && draft.sessionMinutes === minutes
                        ? 'border-iron bg-iron text-chalk'
                        : 'border-line bg-paper hover:bg-chalk'
                    }`}
                  >
                    {minutes}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Equipment you have access to</legend>
              <div className="grid gap-2">
                {(Object.keys(EQUIPMENT_PRESETS) as EquipmentPreset[]).map((key) => (
                  <Choice
                    key={key}
                    label={EQUIPMENT_PRESETS[key].label}
                    hint={EQUIPMENT_PRESETS[key].description}
                    selected={preset === key && logisticsChosen}
                    onSelect={() => {
                      setLogisticsChosen(true);
                      setPreset(key);
                      update({ equipment: equipmentPreset(key) });
                    }}
                  />
                ))}
              </div>
            </fieldset>
          </>
        ) : null}

        {step.id === 'body' ? (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Age" hint="Optional.">
                <input
                  className={`${inputClass} num`}
                  type="number"
                  inputMode="numeric"
                  value={draft.age ?? ''}
                  onChange={(event) =>
                    update({
                      age: event.target.value === '' ? undefined : Number(event.target.value),
                    })
                  }
                />
              </Field>
              <Field label="Height" hint="Optional.">
                <div className="flex gap-2">
                  <input
                    className={`${inputClass} num`}
                    type="number"
                    inputMode="decimal"
                    value={draft.height?.value ?? ''}
                    onChange={(event) =>
                      update({
                        height:
                          event.target.value === ''
                            ? undefined
                            : {
                                value: Number(event.target.value),
                                unit: draft.height?.unit ?? settings.units.length,
                              },
                      })
                    }
                  />
                  <span className="num self-center text-xs text-steel">
                    {draft.height?.unit ?? settings.units.length}
                  </span>
                </div>
              </Field>
              <Field label="Bodyweight" hint="Optional.">
                <div className="flex gap-2">
                  <input
                    className={`${inputClass} num`}
                    type="number"
                    inputMode="decimal"
                    value={draft.bodyweight?.value ?? ''}
                    onChange={(event) =>
                      update({
                        bodyweight:
                          event.target.value === ''
                            ? undefined
                            : {
                                value: Number(event.target.value),
                                unit: draft.bodyweight?.unit ?? settings.units.weight,
                              },
                      })
                    }
                  />
                  <span className="num self-center text-xs text-steel">
                    {draft.bodyweight?.unit ?? settings.units.weight}
                  </span>
                </div>
              </Field>
            </div>

            <YesNoRow
              question="Are you pregnant or recently postpartum?"
              value={pregnancy}
              onChange={setPregnancy}
            />
            <YesNoRow
              question="Do you have a medical condition that affects training or nutrition?"
              value={conditions}
              onChange={setConditions}
            />
            <YesNoRow
              question="Has a clinician given you limits you should train within?"
              value={clinicianLimits}
              onChange={setClinicianLimits}
            />
            <YesNoRow
              question="Has food or exercise ever felt like something you had to earn, pay back or make up for?"
              value={eatingDisorder}
              onChange={setEatingDisorder}
            />
            <p className="text-xs text-steel">
              Clinician limits always override this app. If you have them, restate them in the
              injuries box on the first step so they are on record.
            </p>
          </>
        ) : null}

        {step.id === 'recovery' ? (
          <>
            <Field label="Typical sleep, hours per night" hint="Optional.">
              <input
                className={`${inputClass} num`}
                type="number"
                inputMode="decimal"
                value={draft.recovery.sleepHours ?? ''}
                onChange={(event) =>
                  update({
                    recovery: {
                      ...draft.recovery,
                      sleepHours:
                        event.target.value === '' ? undefined : Number(event.target.value),
                    },
                  })
                }
              />
            </Field>
            <Field label="Stress, 1-10" hint="Optional. 10 is as high as it gets.">
              <input
                className={`${inputClass} num`}
                type="number"
                inputMode="numeric"
                min={1}
                max={10}
                value={draft.recovery.stress ?? ''}
                onChange={(event) =>
                  update({
                    recovery: {
                      ...draft.recovery,
                      stress: event.target.value === '' ? undefined : Number(event.target.value),
                    },
                  })
                }
              />
            </Field>
            <Field label="Daily activity outside the gym" hint="Optional.">
              <input
                className={inputClass}
                value={draft.recovery.cardio ?? ''}
                onChange={(event) =>
                  update({ recovery: { ...draft.recovery, cardio: event.target.value } })
                }
                placeholder="Example: 8,000 steps, a 20 minute walk at lunch"
              />
            </Field>
          </>
        ) : null}

        {step.id === 'food' ? (
          <>
            <Field label="A typical day of eating" hint="Optional.">
              <textarea
                className={`${inputClass} min-h-24 py-2`}
                value={draft.food?.typicalIntake ?? ''}
                onChange={(event) =>
                  update({ food: { ...draft.food, typicalIntake: event.target.value } })
                }
              />
            </Field>
            <Field label="Recent weight trend" hint="Optional.">
              <div className="grid grid-cols-4 gap-2">
                {(['stable', 'up', 'down', 'unknown'] as const).map((trend) => (
                  <button
                    key={trend}
                    type="button"
                    onClick={() => update({ food: { ...draft.food, weightTrend: trend } })}
                    aria-pressed={draft.food?.weightTrend === trend}
                    className={`min-h-11 rounded-lg border px-2 text-xs font-medium ${
                      draft.food?.weightTrend === trend
                        ? 'border-iron bg-iron text-chalk'
                        : 'border-line bg-paper hover:bg-chalk'
                    }`}
                  >
                    {trend}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Allergies or intolerances" hint="Optional.">
              <input
                className={inputClass}
                value={draft.food?.allergies ?? ''}
                onChange={(event) =>
                  update({ food: { ...draft.food, allergies: event.target.value } })
                }
              />
            </Field>
          </>
        ) : null}

        {step.id === 'supplements' ? (
          <>
            <Field label="Supplements you take now" hint="Optional. Names and amounts.">
              <textarea
                className={`${inputClass} min-h-20 py-2`}
                value={draft.supplements.join('\n')}
                onChange={(event) =>
                  update({
                    supplements: event.target.value
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean),
                  })
                }
              />
            </Field>
            <Field label="Medications relevant to training" hint="Optional. Stays on this device.">
              <textarea
                className={`${inputClass} min-h-20 py-2`}
                value={draft.medications.join('\n')}
                onChange={(event) =>
                  update({
                    medications: event.target.value
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean),
                  })
                }
              />
            </Field>
            <p className="text-xs text-steel">
              Hormone or performance-drug use is never assumed and only matters if you choose to
              share it. This app does not write cycles, doses or injection schedules.
            </p>
          </>
        ) : null}

        {step.id === 'voice' ? (
          <>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Voice</legend>
              <div className="grid gap-2">
                {VOICES.map((voice) => (
                  <Choice
                    key={voice.value}
                    label={voice.label}
                    hint={voice.hint}
                    selected={draft.voice === voice.value}
                    onSelect={() => update({ voice: voice.value })}
                  />
                ))}
              </div>
            </fieldset>
            <Field label="Coach name" hint="What the coach calls itself.">
              <input
                className={inputClass}
                value={draft.coachName}
                onChange={(event) => update({ coachName: event.target.value })}
              />
            </Field>
          </>
        ) : null}

        {step.id === 'review' ? (
          <div className="space-y-3 text-sm">
            <dl className="divide-y divide-line">
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-steel">Main goal</dt>
                <dd className="text-right font-medium">{draft.primaryGoal.replace('_', ' ')}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-steel">Experience</dt>
                <dd className="text-right font-medium">{draft.experience}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-steel">Schedule</dt>
                <dd className="num text-right font-medium">
                  {draft.scheduleDaysPerWeek} days · {draft.sessionMinutes} min
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-steel">Equipment</dt>
                <dd className="text-right font-medium">{preset.replace('_', ' ')}</dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-steel">Limits</dt>
                <dd className="text-right font-medium">
                  {draft.limits.length === 0
                    ? 'none recorded'
                    : draft.limits.map((l) => l.area).join(', ')}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2">
                <dt className="text-steel">Voice</dt>
                <dd className="text-right font-medium">{draft.voice}</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={() => setStepIndex(0)}
              className="text-xs text-steel underline"
            >
              Edit my answers
            </button>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <Button
            variant="secondary"
            onClick={() => setStepIndex(Math.max(0, stepIndex - 1))}
            disabled={stepIndex === 0 || saving}
          >
            Back
          </Button>
          <div className="flex items-center gap-2">
            {stepIndex >= 2 && step.id !== 'review' ? (
              <Button variant="ghost" onClick={finishEarly} disabled={saving}>
                Finish with what I have
              </Button>
            ) : null}
            {step.id === 'review' ? (
              <Button size="lg" onClick={finish} disabled={saving}>
                {saving ? 'Saving…' : 'Save and start'}
              </Button>
            ) : (
              <Button size="lg" onClick={goNext} disabled={!canAdvance() || saving}>
                {saving ? 'Saving…' : 'Next'}
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="mt-6">
        <Disclaimer />
      </div>
    </div>
  );
}
