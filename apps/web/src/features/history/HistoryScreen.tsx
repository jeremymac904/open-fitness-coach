import { findExercise } from '@ofc/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { Card, EmptyState, Eyebrow } from '../../components/ui';
import { db } from '../../lib/db';
import { useSettings } from '../../lib/hooks';
import { Link } from '../../lib/router';

export function HistoryScreen() {
  const logs = useLiveQuery(() => db.workoutLogs.orderBy('date').reverse().toArray(), []);
  const sets = useLiveQuery(() => db.setLogs.toArray(), []);
  const settings = useSettings();

  if (!logs || !sets || !settings) return <p className="text-sm text-steel">Loading…</p>;

  if (logs.length === 0) {
    return (
      <div className="space-y-4">
        <div>
          <Eyebrow>Log</Eyebrow>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">History</h1>
        </div>
        <EmptyState
          title="No workouts logged yet"
          description="Start a session from Today and it will show up here."
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <Eyebrow>Log</Eyebrow>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">History</h1>
        <p className="num mt-1 text-sm text-steel">{logs.length} workouts</p>
      </div>

      <ul className="space-y-3">
        {logs.map((log) => {
          const logSets = sets.filter((set) => set.workoutLogId === log.id);
          const working = logSets.filter((set) => set.type === 'working' && set.completed);
          const volume = working.reduce((sum, set) => sum + set.load * set.reps, 0);
          const exercises = new Set(working.map((set) => set.exerciseId));
          return (
            <li key={log.id}>
              <Link to={`/history/${log.id}`} className="block">
                <Card className="transition-colors hover:bg-chalk">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-base font-semibold">{log.name}</p>
                      <p className="num mt-0.5 text-xs text-steel">{log.date}</p>
                    </div>
                    <div className="num text-right text-xs text-steel">
                      <p>{working.length} working sets</p>
                      <p>
                        {exercises.size} exercises · {Math.round(volume).toLocaleString()}{' '}
                        {settings.units.weight}
                      </p>
                    </div>
                  </div>
                  {working.length > 0 ? (
                    <p className="mt-2 text-xs text-steel">
                      {[...exercises]
                        .slice(0, 4)
                        .map((id) => findExercise(id)?.name ?? id)
                        .join(' · ')}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-steel">No working sets logged</p>
                  )}
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
