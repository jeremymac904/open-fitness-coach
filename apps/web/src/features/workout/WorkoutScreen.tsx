import {
  effortTargetFor,
  exerciseSeries,
  findExercise,
  lastPerformance,
  newId,
  suggestLoad,
  type Exercise,
  type PlannedExercise,
  type Profile,
  type Program,
  type Session,
  type SetLog,
  type WeightUnit,
  type WorkoutLog,
} from '@ofc/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Banner, Button, Card, EmptyState, Eyebrow, NumberStepper } from '../../components/ui';
import { db } from '../../lib/db';
import { useProfile, useSettings } from '../../lib/hooks';
import { formatRepTarget } from '../../lib/program';
import { Link, useRouter } from '../../lib/router';
import { useAppStore } from '../../state/store';
import { ExerciseCard } from './ExerciseCard';
import { RestTimer } from './RestTimer';

function planFor(
  exerciseId: string,
  session: Session | undefined,
  profile: Profile,
): PlannedExercise | undefined {
  const planned = session?.exercises.find((item) => item.exerciseId === exerciseId);
  if (planned) return planned;
  const exercise = findExercise(exerciseId);
  if (!exercise) return undefined;
  return {
    exerciseId,
    order: 99,
    workingSets: 3,
    repMin: exercise.defaultRepRange.min,
    repMax: exercise.defaultRepRange.max,
    effortTarget: effortTargetFor(exercise.category, profile.experience),
    restSec: exercise.defaultRestSec,
    cues: exercise.cues.execution.slice(0, 2),
    substitutions: exercise.substitutions,
    progressionRule: 'Double progression: top of range on all sets, then add weight.',
    isTimed: exercise.isTimed ? true : undefined,
  };
}

function buildSummary({
  sets,
  allSets,
  allLogs,
  session,
  profile,
  unit,
  today,
}: {
  sets: SetLog[];
  allSets: SetLog[];
  allLogs: WorkoutLog[];
  session: Session | undefined;
  profile: Profile;
  unit: WeightUnit;
  today: string;
}) {
  const completedSets = sets.filter((set) => set.completed && set.type === 'working');
  const byExercise = new Map<string, SetLog[]>();
  for (const set of completedSets) {
    const list = byExercise.get(set.exerciseId) ?? [];
    list.push(set);
    byExercise.set(set.exerciseId, list);
  }

  const done = [...byExercise.entries()].map(([exerciseId, list]) => ({
    name: findExercise(exerciseId)?.name ?? exerciseId,
    detail: list.map((set) => `${set.load}×${set.reps}`).join(', '),
    sets: list.length,
  }));

  const concerns: string[] = [];
  for (const [exerciseId, list] of byExercise) {
    const worst = list.reduce((max, set) => Math.max(max, set.pain0to10 ?? 0), 0);
    if (worst >= 4) {
      concerns.push(`${findExercise(exerciseId)?.name ?? exerciseId}: pain ${worst}/10 logged`);
    }
  }

  const improved: string[] = [];
  const next: string[] = [];
  for (const [exerciseId] of byExercise) {
    const exercise = findExercise(exerciseId);
    const planned = planFor(exerciseId, session, profile);
    if (!exercise || !planned) continue;
    const series = exerciseSeries(allSets, allLogs, exerciseId, unit, {
      isTimed: exercise.isTimed,
    });
    const last = series.at(-1);
    const previous = series.at(-2);
    if (last && previous && (last.topLoad > previous.topLoad || last.e1RM > previous.e1RM * 1.01)) {
      improved.push(`${exercise.name}: ${previous.topLoad} → ${last.topLoad} ${unit} top load`);
    }
    const suggestion = suggestLoad({
      planned,
      exercise,
      history: allSets,
      workoutLogs: allLogs,
      unit,
      level: profile.experience,
      today,
    });
    const load =
      suggestion.recommendedLoad !== undefined
        ? `${suggestion.recommendedLoad} ${unit}`
        : 'find a working weight';
    next.push(
      `${exercise.name}: ${load} for ${suggestion.sets} × ${formatRepTarget(suggestion.repTarget.min, suggestion.repTarget.max, planned.isTimed)}`,
    );
  }

  return { done, concerns, improved, next, totalSets: completedSets.length };
}

export function WorkoutScreen({ logId }: { logId: string }) {
  const { navigate } = useRouter();
  const settings = useSettings();
  const profile = useProfile();
  const startRest = useAppStore((state) => state.startRest);
  const setActiveWorkout = useAppStore((state) => state.setActiveWorkout);
  const [showReadiness, setShowReadiness] = useState(false);
  const [finished, setFinished] = useState(false);
  const created = useRef(false);

  const log = useLiveQuery(() => db.workoutLogs.get(logId), [logId]);
  const sets = useLiveQuery(
    () => db.setLogs.where('workoutLogId').equals(logId).sortBy('setIndex'),
    [logId],
  );
  const allSets = useLiveQuery(() => db.setLogs.toArray(), []);
  const allLogs = useLiveQuery(() => db.workoutLogs.toArray(), []);
  const program = useLiveQuery<Program | undefined>(
    async () => (log?.programId ? db.programs.get(log.programId) : undefined),
    [log?.programId],
  );
  const session = useMemo<Session | undefined>(
    () => program?.sessions.find((item) => item.id === log?.sessionId),
    [program, log?.sessionId],
  );

  useEffect(() => {
    setActiveWorkout(logId);
    return () => setActiveWorkout(undefined);
  }, [logId, setActiveWorkout]);

  const unit = settings?.units.weight ?? 'lb';

  const suggestionFor = (planned: PlannedExercise, exercise: Exercise) =>
    suggestLoad({
      planned,
      exercise,
      history: allSets ?? [],
      workoutLogs: allLogs ?? [],
      unit,
      level: profile?.experience ?? 'intermediate',
      today: log?.date ?? new Date().toISOString().slice(0, 10),
    });

  // Pre-create the planned working sets once, so logging is just filling in reps.
  useEffect(() => {
    if (created.current) return;
    if (!log || !session || !profile || !settings || !allSets || !allLogs) return;
    created.current = true;
    void (async () => {
      const existing = await db.setLogs.where('workoutLogId').equals(log.id).toArray();
      const rows: SetLog[] = [];
      for (const planned of session.exercises) {
        const exerciseId = log.exerciseSwaps?.[planned.exerciseId] ?? planned.exerciseId;
        if (existing.some((set) => set.exerciseId === exerciseId)) continue;
        const exercise = findExercise(exerciseId);
        if (!exercise) continue;
        const suggestion = suggestionFor(planned, exercise);
        for (let index = 1; index <= planned.workingSets; index += 1) {
          rows.push({
            id: newId('set'),
            workoutLogId: log.id,
            exerciseId,
            setIndex: index,
            type: 'working',
            load: suggestion.recommendedLoad ?? 0,
            unit,
            reps: 0,
            completed: false,
          });
        }
      }
      if (rows.length > 0) await db.setLogs.bulkPut(rows);
    })();
  }, [log, session, profile, settings, allSets, allLogs, unit]);

  if (!settings || !profile || log === undefined || sets === undefined) {
    return <p className="text-sm text-steel">Loading…</p>;
  }
  if (log === null) {
    return (
      <EmptyState
        title="Workout not found"
        description="It may have been deleted on this device."
        action={
          <Link
            to="/today"
            className="inline-flex min-h-11 items-center rounded-lg bg-iron px-4 text-sm font-medium text-chalk"
          >
            Back to Today
          </Link>
        }
      />
    );
  }

  const workoutLog: WorkoutLog = log;

  const cards = session
    ? session.exercises
        .map((planned) => {
          const exerciseId = workoutLog.exerciseSwaps?.[planned.exerciseId] ?? planned.exerciseId;
          const exercise = findExercise(exerciseId);
          const cardPlan = planFor(exerciseId, session, profile) ?? planned;
          return exercise ? { planned: cardPlan, exercise, exerciseId } : undefined;
        })
        .filter(
          (card): card is { planned: PlannedExercise; exercise: Exercise; exerciseId: string } =>
            Boolean(card),
        )
    : [];

  const changeSet = async (setId: string, patch: Partial<SetLog>) => {
    const current = sets.find((set) => set.id === setId);
    if (!current) return;
    await db.setLogs.put({ ...current, ...patch });
  };

  const deleteSet = async (setId: string) => {
    await db.setLogs.delete(setId);
  };

  const toggleComplete = async (set: SetLog) => {
    const completed = !set.completed;
    await db.setLogs.put({
      ...set,
      completed,
      completedAt: completed ? new Date().toISOString() : undefined,
    });
    if (completed && settings.restTimer.enabled && settings.restTimer.autoStart) {
      const planned = planFor(set.exerciseId, session, profile);
      startRest(planned?.restSec ?? settings.restTimer.defaultSec);
    }
  };

  const addSet = async (exerciseId: string, type: 'warmup' | 'working', load = 0, reps = 0) => {
    const existing = sets.filter((set) => set.exerciseId === exerciseId);
    const nextIndex = existing.reduce((max, set) => Math.max(max, set.setIndex), 0) + 1;
    await db.setLogs.put({
      id: newId('set'),
      workoutLogId: workoutLog.id,
      exerciseId,
      setIndex: nextIndex,
      type,
      load,
      unit,
      reps,
      completed: false,
    });
  };

  const addWarmups = async (planned: PlannedExercise, exercise: Exercise) => {
    const suggestion = suggestionFor(planned, exercise);
    for (const warmup of suggestion.warmup) {
      await addSet(exercise.id, 'warmup', warmup.load, warmup.reps);
    }
  };

  const swap = async (plannedExerciseId: string, fromId: string, toId: string) => {
    if (fromId === toId) return;
    const swaps = { ...(workoutLog.exerciseSwaps ?? {}), [plannedExerciseId]: toId };
    await db.workoutLogs.put({ ...workoutLog, exerciseSwaps: swaps });
    const affected = sets.filter((set) => set.exerciseId === fromId);
    const fromName = findExercise(fromId)?.name ?? fromId;
    for (const set of affected) {
      await db.setLogs.put({
        ...set,
        exerciseId: toId,
        variationNote: set.variationNote ?? `Swapped from ${fromName}`,
      });
    }
  };

  const finish = async () => {
    await db.workoutLogs.put({
      ...workoutLog,
      finishedAt: new Date().toISOString(),
      durationSec: workoutLog.startedAt
        ? Math.round((Date.now() - Date.parse(workoutLog.startedAt)) / 1000)
        : undefined,
    });
    setFinished(true);
  };

  const summary = buildSummary({
    sets,
    allSets: allSets ?? [],
    allLogs: allLogs ?? [],
    session,
    profile,
    unit,
    today: log.date,
  });

  if (finished) {
    return (
      <div className="space-y-4">
        <div>
          <Eyebrow>Session complete</Eyebrow>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{workoutLog.name}</h1>
          <p className="num mt-1 text-sm text-steel">{summary.totalSets} working sets logged</p>
        </div>

        <Card className="space-y-2">
          <Eyebrow>Done</Eyebrow>
          {summary.done.length === 0 ? (
            <p className="text-sm text-steel">No working sets were logged.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {summary.done.map((item) => (
                <li key={item.name}>
                  <span className="font-medium">{item.name}</span>{' '}
                  <span className="num text-steel">
                    {item.sets} sets: {item.detail}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {summary.improved.length > 0 ? (
          <Card className="space-y-2">
            <Eyebrow>Improved</Eyebrow>
            <ul className="space-y-1 text-sm">
              {summary.improved.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </Card>
        ) : null}

        {summary.concerns.length > 0 ? (
          <Banner tone="caution" title="Concerns">
            <ul className="space-y-1">
              {summary.concerns.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p>
              Pain that is sharp, persistent or worsening deserves a clinician check. Stop the
              movement that provokes it rather than testing it repeatedly.
            </p>
          </Banner>
        ) : null}

        <Card className="space-y-2">
          <Eyebrow>Next time</Eyebrow>
          <ul className="space-y-1 text-sm">
            {summary.next.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Card>

        <div className="flex gap-2">
          <Button onClick={() => navigate('/today')}>Done</Button>
          <Button variant="secondary" onClick={() => navigate(`/history/${workoutLog.id}`)}>
            View the log
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Eyebrow>{workoutLog.date}</Eyebrow>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{workoutLog.name}</h1>
        </div>
        <Button onClick={finish}>Finish</Button>
      </div>

      <Card className="space-y-3">
        <button
          type="button"
          onClick={() => setShowReadiness(!showReadiness)}
          className="flex w-full items-center justify-between text-left"
        >
          <span className="text-sm font-medium">Readiness check</span>
          <span className="text-xs text-steel">{showReadiness ? 'Hide' : 'Optional'}</span>
        </button>
        {showReadiness ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <NumberStepper
              label="Sleep (h)"
              value={workoutLog.readiness?.sleep ?? 7}
              onChange={(value) =>
                db.workoutLogs.put({
                  ...workoutLog,
                  readiness: { ...workoutLog.readiness, sleep: value },
                })
              }
              step={0.5}
              max={16}
            />
            <NumberStepper
              label="Energy 1-10"
              value={workoutLog.readiness?.energy ?? 7}
              onChange={(value) =>
                db.workoutLogs.put({
                  ...workoutLog,
                  readiness: { ...workoutLog.readiness, energy: Math.round(value) },
                })
              }
              step={1}
              min={1}
              max={10}
            />
            <NumberStepper
              label="Pain 0-10"
              value={workoutLog.readiness?.pain ?? 0}
              onChange={(value) =>
                db.workoutLogs.put({
                  ...workoutLog,
                  readiness: { ...workoutLog.readiness, pain: Math.round(value) },
                })
              }
              step={1}
              max={10}
            />
          </div>
        ) : null}
      </Card>

      {cards.length === 0 ? (
        <EmptyState
          title="No planned exercises"
          description="This workout was started without a program session. You can still add sets from the program screen."
        />
      ) : (
        cards.map((card) => {
          const cardSets = sets.filter((set) => set.exerciseId === card.exerciseId);
          const suggestion = suggestionFor(card.planned, card.exercise);
          const last = lastPerformance(allSets ?? [], allLogs ?? [], card.exerciseId, unit);
          const plannedId =
            session?.exercises.find((item) => item.exerciseId === card.exerciseId)?.exerciseId ??
            card.exerciseId;
          return (
            <ExerciseCard
              key={card.exerciseId}
              planned={card.planned}
              exercise={card.exercise}
              sets={cardSets}
              unit={unit}
              suggestion={suggestion}
              lastPerformance={last}
              onChangeSet={changeSet}
              onDeleteSet={deleteSet}
              onToggleComplete={toggleComplete}
              onAddSet={(type) => addSet(card.exerciseId, type, suggestion.recommendedLoad ?? 0, 0)}
              onAddWarmups={() => addWarmups(card.planned, card.exercise)}
              onSwap={(toId) => swap(plannedId, card.exerciseId, toId)}
            />
          );
        })
      )}

      <RestTimer />
    </div>
  );
}
