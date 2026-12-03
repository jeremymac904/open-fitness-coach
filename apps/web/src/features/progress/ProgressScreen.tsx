import {
  EXERCISES,
  assessFatigue,
  buildFatigueHistories,
  buildWeeklyReview,
  exerciseSeries,
  findExercise,
  isoWeekStart,
  personalBests,
  todayIso,
  volumeGuidance,
  volumeLandmarks,
  volumeStatus,
  weeklyVolume,
  weeksBetween,
  type Exercise,
} from '@ofc/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { Banner, Card, EmptyState, Eyebrow, inputClass } from '../../components/ui';
import { db } from '../../lib/db';
import { useActiveProgram, useProfile, useSettings } from '../../lib/hooks';
import { TrendChart } from './TrendChart';

export function ProgressScreen() {
  const settings = useSettings();
  const profile = useProfile();
  const program = useActiveProgram();
  const logs = useLiveQuery(() => db.workoutLogs.orderBy('date').toArray(), []);
  const sets = useLiveQuery(() => db.setLogs.toArray(), []);
  const custom = useLiveQuery(() => db.exercises.toArray(), []);
  const checkIns = useLiveQuery(() => db.checkIns.toArray(), []);
  const [selected, setSelected] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const exercises = useMemo<Exercise[]>(() => [...EXERCISES, ...(custom ?? [])], [custom]);
  const unit = settings?.units.weight ?? 'lb';
  const today = todayIso();

  const loggedExerciseIds = useMemo(() => {
    const ids = new Set<string>();
    for (const set of sets ?? []) {
      if (set.type === 'working' && set.completed) ids.add(set.exerciseId);
    }
    return [...ids];
  }, [sets]);

  if (!settings || !profile || !logs || !sets || checkIns === undefined) {
    return <p className="text-sm text-steel">Loading…</p>;
  }

  if (loggedExerciseIds.length === 0) {
    return (
      <div className="space-y-4">
        <div>
          <Eyebrow>Trends</Eyebrow>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Progress</h1>
        </div>
        <EmptyState
          title="Nothing to chart yet"
          description="Log a couple of sessions and load, rep and volume trends will appear here."
        />
      </div>
    );
  }

  const activeId = selected || loggedExerciseIds[0]!;
  const activeExercise = findExercise(activeId) ?? exercises.find((e) => e.id === activeId);
  const series = exerciseSeries(sets, logs, activeId, unit, { isTimed: activeExercise?.isTimed });
  const bests = personalBests(series);

  const week = weeklyVolume(sets, exercises, isoWeekStart(today), { workoutLogs: logs });
  const landmarks = volumeLandmarks(profile.experience);

  const fatigue = assessFatigue({
    histories: buildFatigueHistories(sets, logs, unit),
    checkIns,
    today,
    level: profile.experience,
    weeksSinceLastDeload: settings.lastDeloadDate
      ? weeksBetween(settings.lastDeloadDate, today)
      : undefined,
  });

  const review = buildWeeklyReview({
    today,
    profile,
    program: program ?? undefined,
    exercises,
    workoutLogs: logs,
    setLogs: sets,
    checkIns,
    unit,
  });

  const copyReview = async () => {
    try {
      await navigator.clipboard.writeText(review.markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <Eyebrow>Trends</Eyebrow>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Progress</h1>
      </div>

      <Card className="space-y-4">
        <label className="block space-y-1">
          <span className="block text-sm font-medium">Exercise</span>
          <select
            className={inputClass}
            value={activeId}
            onChange={(event) => setSelected(event.target.value)}
          >
            {loggedExerciseIds.map((id) => (
              <option key={id} value={id}>
                {findExercise(id)?.name ?? id}
              </option>
            ))}
          </select>
        </label>

        <TrendChart
          points={series.map((point) => ({ date: point.date, value: point.topLoad }))}
          label="Top load"
          unit={` ${unit}`}
        />
        <TrendChart
          points={series.map((point) => ({ date: point.date, value: point.repsAtTopLoad }))}
          label="Reps at top load"
        />
        {activeExercise?.isTimed ? null : (
          <TrendChart
            points={series.map((point) => ({ date: point.date, value: Math.round(point.e1RM) }))}
            label="Estimated 1RM"
            unit={` ${unit}`}
          />
        )}

        <dl className="grid grid-cols-2 gap-3 border-t border-line pt-3 text-sm">
          <div>
            <dt className="text-xs text-steel">Heaviest load</dt>
            <dd className="num font-medium">
              {bests.heaviestLoad ?? '—'} {unit}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-steel">Best estimated 1RM</dt>
            <dd className="num font-medium">
              {bests.bestE1RM ? Math.round(bests.bestE1RM) : '—'} {unit}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-steel">
          The 1RM is an estimate and is not reliable above about 10 reps.
        </p>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-baseline justify-between">
          <Eyebrow>This week</Eyebrow>
          <span className="num text-xs text-steel">
            {week.weekStart} to {week.weekEnd}
          </span>
        </div>
        <p className="num text-sm">
          {week.totalWorkingSets} working sets · range for {profile.experience}: {landmarks.min}-
          {landmarks.max} per muscle
        </p>
        {week.byMuscle.length === 0 ? (
          <p className="text-sm text-steel">No working sets logged this week.</p>
        ) : (
          <ul className="space-y-2">
            {week.byMuscle.map((entry) => {
              const status = volumeStatus(entry.weightedSets, profile.experience);
              const width = Math.min(100, (entry.weightedSets / (landmarks.max * 1.5)) * 100);
              return (
                <li key={entry.muscle} className="space-y-1">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="capitalize">{entry.muscle}</span>
                    <span className="num text-xs text-steel">
                      {entry.directSets} direct
                      {entry.indirectSets > 0 ? ` + ${entry.indirectSets} indirect` : ''}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-line">
                    <div
                      className={`h-1.5 rounded-full ${
                        status === 'above'
                          ? 'bg-signal'
                          : status === 'below'
                            ? 'bg-steel'
                            : 'bg-rest'
                      }`}
                      style={{ width: `${width}%` }}
                    />
                  </div>
                  <p className="text-xs text-steel">{volumeGuidance(status, profile.experience)}</p>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="space-y-3">
        <Eyebrow>Fatigue and deloads</Eyebrow>
        <p className="text-sm">{fatigue.summary}</p>
        {fatigue.signals.length > 0 ? (
          <ul className="space-y-1 text-xs text-steel">
            {fatigue.signals.map((signal) => (
              <li key={signal.id}>
                <span className="font-medium text-iron">{signal.label}:</span> {signal.detail}
              </li>
            ))}
          </ul>
        ) : null}
        {fatigue.deload ? (
          <Banner tone="caution" title="Suggested deload">
            <ul className="space-y-1">
              {fatigue.deload.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Banner>
        ) : null}
      </Card>

      <Card className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <Eyebrow>Weekly review</Eyebrow>
          <button type="button" onClick={copyReview} className="text-xs text-steel underline">
            {copied ? 'Copied' : 'Copy as markdown'}
          </button>
        </div>
        <p className="num text-xs text-steel">
          {review.sessionsCompleted} sessions in the last 4 weeks
          {review.sessionsPlanned ? ` of about ${review.sessionsPlanned} planned` : ''}
        </p>
        {review.sections.map((section) => (
          <div key={section.title} className="space-y-1">
            <h2 className="text-sm font-semibold">{section.title}</h2>
            {section.items.length === 0 ? (
              <p className="text-xs text-steel">Nothing to report.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {review.dataGaps.length > 0 ? (
          <div className="space-y-1 border-t border-line pt-3">
            <p className="text-xs font-medium text-steel">Data gaps</p>
            <ul className="space-y-1 text-xs text-steel">
              {review.dataGaps.map((gap) => (
                <li key={gap}>{gap}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
