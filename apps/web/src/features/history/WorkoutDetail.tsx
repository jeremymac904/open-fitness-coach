import { findExercise } from '@ofc/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Banner, Button, Card, EmptyState, Eyebrow } from '../../components/ui';
import { db } from '../../lib/db';
import { useSettings } from '../../lib/hooks';
import { Link, useRouter } from '../../lib/router';

export function WorkoutDetail({ logId }: { logId: string }) {
  const log = useLiveQuery(() => db.workoutLogs.get(logId), [logId]);
  const sets = useLiveQuery(
    () => db.setLogs.where('workoutLogId').equals(logId).sortBy('setIndex'),
    [logId],
  );
  const settings = useSettings();
  const { navigate } = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!settings || log === undefined || sets === undefined) {
    return <p className="text-sm text-steel">Loading…</p>;
  }
  if (log === null) {
    return (
      <EmptyState
        title="Workout not found"
        description="It may have been deleted on this device."
        action={
          <Link
            to="/history"
            className="inline-flex min-h-11 items-center rounded-lg bg-iron px-4 text-sm font-medium text-chalk"
          >
            Back to history
          </Link>
        }
      />
    );
  }

  const byExercise = new Map<string, typeof sets>();
  for (const set of sets) {
    const list = byExercise.get(set.exerciseId) ?? [];
    list.push(set);
    byExercise.set(set.exerciseId, list);
  }

  const remove = async () => {
    await db.transaction('rw', db.workoutLogs, db.setLogs, async () => {
      await db.setLogs.where('workoutLogId').equals(log.id).delete();
      await db.workoutLogs.delete(log.id);
    });
    navigate('/history');
  };

  return (
    <div className="space-y-4">
      <div>
        <Eyebrow>{log.date}</Eyebrow>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{log.name}</h1>
        {log.durationSec ? (
          <p className="num mt-1 text-sm text-steel">{Math.round(log.durationSec / 60)} minutes</p>
        ) : null}
      </div>

      {log.readiness ? (
        <Card className="space-y-1">
          <Eyebrow>Readiness</Eyebrow>
          <p className="num text-sm">
            {log.readiness.sleep !== undefined ? `sleep ${log.readiness.sleep} h · ` : ''}
            {log.readiness.energy !== undefined ? `energy ${log.readiness.energy}/10 · ` : ''}
            {log.readiness.pain !== undefined ? `pain ${log.readiness.pain}/10` : ''}
          </p>
        </Card>
      ) : null}

      {[...byExercise.entries()].map(([exerciseId, list]) => (
        <Card key={exerciseId} className="space-y-2">
          <h2 className="text-base font-semibold">
            {findExercise(exerciseId)?.name ?? exerciseId}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[26rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-steel">
                  <th className="py-1.5 pr-2 font-medium">Set</th>
                  <th className="px-2 py-1.5 font-medium">Load</th>
                  <th className="px-2 py-1.5 font-medium">Reps</th>
                  <th className="px-2 py-1.5 font-medium">RIR</th>
                  <th className="px-2 py-1.5 font-medium">Pain</th>
                  <th className="py-1.5 pl-2 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((set) => (
                  <tr key={set.id} className={set.completed ? '' : 'text-steel'}>
                    <td className="num py-1.5 pr-2">
                      {set.type === 'warmup' ? 'W' : set.setIndex}
                    </td>
                    <td className="num px-2 py-1.5">
                      {set.load} {set.unit}
                    </td>
                    <td className="num px-2 py-1.5">{set.reps}</td>
                    <td className="num px-2 py-1.5">
                      {set.rir ?? (set.rpe !== undefined ? `RPE ${set.rpe}` : '')}
                    </td>
                    <td className="num px-2 py-1.5">{set.pain0to10 ?? ''}</td>
                    <td className="py-1.5 pl-2 text-xs">
                      {[set.variationNote, set.notes].filter(Boolean).join(' · ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}

      <Card className="space-y-3">
        {!confirmDelete ? (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            Delete this workout
          </Button>
        ) : (
          <div className="space-y-3">
            <Banner tone="caution" title="Delete this workout and its sets?">
              <p>This cannot be undone. Export a backup first if you want to keep it.</p>
            </Banner>
            <div className="flex gap-2">
              <Button variant="danger" onClick={remove}>
                Yes, delete
              </Button>
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
