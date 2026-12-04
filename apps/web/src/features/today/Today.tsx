import { useLiveQuery } from 'dexie-react-hooks';
import { EXERCISES, findExercise, newId, todayIso } from '@ofc/core';
import { useState } from 'react';
import { Button, Card, EmptyState, Eyebrow } from '../../components/ui';
import { db } from '../../lib/db';
import { useActiveProgram } from '../../lib/hooks';
import { formatEffortTarget, formatRepTarget, formatRest, nextSession } from '../../lib/program';
import { Link, useRouter } from '../../lib/router';

function weekdayLabel(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  return parsed.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}

export function Today() {
  const program = useActiveProgram();
  const { navigate } = useRouter();
  const [starting, setStarting] = useState(false);
  const completed = useLiveQuery(
    async () => (program ? db.workoutLogs.where('programId').equals(program.id).count() : 0),
    [program?.id],
  );

  if (program === undefined || completed === undefined) {
    return <p className="text-sm text-steel">Loading…</p>;
  }

  if (program === null) {
    return (
      <div className="space-y-4">
        <div>
          <Eyebrow>{weekdayLabel(todayIso())}</Eyebrow>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Today</h1>
        </div>
        <EmptyState
          title="No program yet"
          description="Generate a program from your profile, or start from one of the two example programs."
          action={
            <Link
              to="/program"
              className="inline-flex min-h-11 items-center rounded-lg bg-iron px-4 text-sm font-medium text-chalk"
            >
              Build a program
            </Link>
          }
        />
      </div>
    );
  }

  const session = nextSession(program, completed);
  const today = todayIso();

  const startSession = async () => {
    if (!session) return;
    setStarting(true);
    const logId = newId('wl');
    await db.workoutLogs.put({
      id: logId,
      date: today,
      name: session.name,
      sessionId: session.id,
      programId: program.id,
      startedAt: new Date().toISOString(),
    });
    setStarting(false);
    navigate(`/workout/${logId}`);
  };

  return (
    <div className="space-y-4">
      <div>
        <Eyebrow>
          {weekdayLabel(today)} · {today}
        </Eyebrow>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{session?.name ?? 'Today'}</h1>
        <p className="mt-1 text-sm text-steel">
          {program.name} · about {session?.estimatedMinutes ?? 0} minutes
        </p>
      </div>

      {session ? (
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Eyebrow>Planned work</Eyebrow>
            <span className="num text-xs text-steel">{session.exercises.length} exercises</span>
          </div>
          <ul className="divide-y divide-line">
            {session.exercises.map((planned) => {
              const exercise = findExercise(planned.exerciseId) ?? EXERCISES[0];
              return (
                <li
                  key={planned.exerciseId}
                  className="flex items-baseline justify-between gap-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium">{exercise?.name ?? planned.exerciseId}</p>
                    <p className="text-xs text-steel">{planned.cues[0] ?? ''}</p>
                  </div>
                  <p className="num shrink-0 text-right text-xs text-steel">
                    {planned.workingSets} ×{' '}
                    {formatRepTarget(planned.repMin, planned.repMax, planned.isTimed)}
                    <br />
                    {formatEffortTarget(planned.effortTarget)} · {formatRest(planned.restSec)}
                  </p>
                </li>
              );
            })}
          </ul>
          <Button size="lg" className="w-full" onClick={startSession} disabled={starting}>
            {starting ? 'Starting…' : 'Start this session'}
          </Button>
        </Card>
      ) : (
        <EmptyState title="No session planned" description="This program has no sessions yet." />
      )}
    </div>
  );
}
