import { generateProgram, type Goal } from '@ofc/core';
import { useState } from 'react';
import { Banner, Button, Card, EmptyState, Eyebrow } from '../../components/ui';
import { db } from '../../lib/db';
import { useProfile, useSettings } from '../../lib/hooks';
import { saveSettings } from '../../lib/repo';
import { Link, useRouter } from '../../lib/router';

const SPLITS = [
  {
    value: 'auto',
    label: 'Let the rules decide',
    hint: 'Full body, upper/lower or push/pull/legs from your days',
  },
  { value: 'full_body', label: 'Full body', hint: 'Every session trains the whole body' },
  {
    value: 'upper_lower',
    label: 'Upper/lower',
    hint: 'Upper and lower days, plus a full-body day at 3 days',
  },
  { value: 'ppl', label: 'Push/pull/legs', hint: 'Five or six days a week' },
] as const;

const GOALS: { value: Goal; label: string }[] = [
  { value: 'muscle', label: 'Build muscle' },
  { value: 'strength', label: 'Get stronger' },
  { value: 'fat_loss', label: 'Lose fat' },
  { value: 'health', label: 'Health and energy' },
  { value: 'performance', label: 'Performance' },
  { value: 'recomp', label: 'Recomposition' },
];

export function GeneratorScreen() {
  const profile = useProfile();
  const settings = useSettings();
  const { navigate } = useRouter();
  const [split, setSplit] = useState<(typeof SPLITS)[number]['value']>('auto');
  const [goal, setGoal] = useState<Goal | undefined>();
  const [weeks, setWeeks] = useState<number | undefined>();
  const [busy, setBusy] = useState(false);

  if (!profile || !settings) return <p className="text-sm text-steel">Loading…</p>;

  if (!profile.onboarding.completed) {
    return (
      <EmptyState
        title="Finish the intake first"
        description="The generator needs a profile: no assessment, no plan."
      />
    );
  }

  const generate = async () => {
    setBusy(true);
    const program = generateProgram(profile, {
      split,
      goal,
      weeks,
      startDate: new Date().toISOString().slice(0, 10),
    });
    await db.programs.put(program);
    await saveSettings({ ...settings, activeProgramId: program.id });
    setBusy(false);
    navigate(`/program/${program.id}`);
  };

  return (
    <div className="space-y-5">
      <div>
        <Eyebrow>Program generator</Eyebrow>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Build from your profile</h1>
        <p className="mt-2 text-sm text-steel">
          Rules only, no AI. The generator picks a split from your days, chooses exercises that fit
          your equipment and limits, starts volume at the low end of the range for your level, and
          keeps sessions inside your time budget.
        </p>
      </div>

      <Card className="space-y-2">
        <Eyebrow>Your profile</Eyebrow>
        <dl className="divide-y divide-line text-sm">
          <div className="flex justify-between gap-4 py-2">
            <dt className="text-steel">Goal</dt>
            <dd className="font-medium">{profile.primaryGoal.replace('_', ' ')}</dd>
          </div>
          <div className="flex justify-between gap-4 py-2">
            <dt className="text-steel">Experience</dt>
            <dd className="font-medium">{profile.experience}</dd>
          </div>
          <div className="flex justify-between gap-4 py-2">
            <dt className="text-steel">Schedule</dt>
            <dd className="num font-medium">
              {profile.scheduleDaysPerWeek} days · {profile.sessionMinutes} min
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2">
            <dt className="text-steel">Limits</dt>
            <dd className="font-medium">
              {profile.limits.length === 0
                ? 'none recorded'
                : profile.limits.map((limit) => limit.area).join(', ')}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-steel">
          Change any of this in{' '}
          <Link to="/settings" className="underline">
            Settings
          </Link>{' '}
          or by re-running the intake.
        </p>
      </Card>

      <Card className="space-y-3">
        <Eyebrow>Split</Eyebrow>
        <div className="grid gap-2">
          {SPLITS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSplit(option.value)}
              aria-pressed={split === option.value}
              className={`rounded-lg border px-3 py-2.5 text-left ${
                split === option.value
                  ? 'border-iron bg-iron text-chalk'
                  : 'border-line bg-paper hover:bg-chalk'
              }`}
            >
              <span className="block text-sm font-medium">{option.label}</span>
              <span
                className={`block text-xs ${split === option.value ? 'text-chalk/80' : 'text-steel'}`}
              >
                {option.hint}
              </span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="space-y-3">
        <Eyebrow>Goal for this block</Eyebrow>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {GOALS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setGoal(goal === option.value ? undefined : option.value)}
              aria-pressed={goal === option.value}
              className={`min-h-11 rounded-lg border px-2 text-sm ${
                goal === option.value
                  ? 'border-iron bg-iron text-chalk'
                  : 'border-line bg-paper hover:bg-chalk'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-steel">
          Leave unset to use your profile goal. Strength blocks use heavier rep ranges on main
          lifts.
        </p>
      </Card>

      <Card className="space-y-3">
        <Eyebrow>Block length</Eyebrow>
        <div className="grid grid-cols-4 gap-2">
          {[4, 6, 8, 12].map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setWeeks(weeks === option ? undefined : option)}
              aria-pressed={weeks === option}
              className={`num min-h-11 rounded-lg border text-sm ${
                weeks === option
                  ? 'border-iron bg-iron text-chalk'
                  : 'border-line bg-paper hover:bg-chalk'
              }`}
            >
              {option} wk
            </button>
          ))}
        </div>
      </Card>

      <Banner tone="info">
        <p>
          Week 1 is calibration: find working weights you can do for the bottom of the rep range at
          the target effort. Nothing here is medical advice.
        </p>
      </Banner>

      <Button size="lg" className="w-full" onClick={generate} disabled={busy}>
        {busy ? 'Generating…' : 'Generate and make active'}
      </Button>
    </div>
  );
}
