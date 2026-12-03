import { EXERCISES, findExercise, programToMarkdown, type Session } from '@ofc/core';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Banner, Button, Card, EmptyState, Eyebrow } from '../../components/ui';
import { db } from '../../lib/db';
import { useActiveProgram, useSettings } from '../../lib/hooks';
import { formatEffortTarget, formatRepTarget, formatRest } from '../../lib/program';
import { saveSettings } from '../../lib/repo';
import { Link, useRouter } from '../../lib/router';

function SessionTable({ session }: { session: Session }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-steel">
            <th className="py-2 pr-3 font-medium">Exercise</th>
            <th className="px-2 py-2 font-medium">Sets</th>
            <th className="px-2 py-2 font-medium">Reps</th>
            <th className="px-2 py-2 font-medium">Effort</th>
            <th className="px-2 py-2 font-medium">Rest</th>
            <th className="py-2 pl-2 font-medium">Key cue</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {session.exercises.map((planned) => {
            const exercise = findExercise(planned.exerciseId);
            return (
              <tr key={planned.exerciseId}>
                <td className="py-2 pr-3 align-top font-medium">
                  {exercise?.name ?? planned.exerciseId}
                  {planned.substitutions.length > 0 ? (
                    <span className="block text-xs font-normal text-steel">
                      Swap:{' '}
                      {planned.substitutions
                        .map((id) => findExercise(id)?.name ?? id)
                        .slice(0, 2)
                        .join(', ')}
                    </span>
                  ) : null}
                </td>
                <td className="num px-2 py-2 align-top">{planned.workingSets}</td>
                <td className="num px-2 py-2 align-top">
                  {formatRepTarget(planned.repMin, planned.repMax, planned.isTimed)}
                </td>
                <td className="num px-2 py-2 align-top">
                  {formatEffortTarget(planned.effortTarget)}
                </td>
                <td className="num px-2 py-2 align-top">{formatRest(planned.restSec)}</td>
                <td className="py-2 pl-2 align-top text-xs text-steel">{planned.cues[0] ?? ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ProgramView({ programId }: { programId: string }) {
  const program = useLiveQuery(() => db.programs.get(programId), [programId]);
  const active = useActiveProgram();
  const settings = useSettings();
  const { navigate } = useRouter();
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (program === undefined) return <p className="text-sm text-steel">Loading…</p>;
  if (program === null) {
    return (
      <EmptyState
        title="Program not found"
        description="It may have been deleted on this device."
        action={
          <Link
            to="/program"
            className="inline-flex min-h-11 items-center rounded-lg bg-iron px-4 text-sm font-medium text-chalk"
          >
            Back to programs
          </Link>
        }
      />
    );
  }

  const isActive = active?.id === program.id;

  const copyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(programToMarkdown(program, EXERCISES));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const remove = async () => {
    await db.programs.delete(program.id);
    if (isActive && settings) {
      await saveSettings({ ...settings, activeProgramId: undefined });
    }
    navigate('/program');
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Eyebrow>
          {program.phase} · {program.goal.replace('_', ' ')}
        </Eyebrow>
        <h1 className="text-2xl font-semibold tracking-tight">{program.name}</h1>
        <p className="num text-sm text-steel">
          {program.daysPerWeek} days · {program.weeks} weeks · about {program.sessionMinutes} min
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {isActive ? (
            <span className="inline-flex min-h-11 items-center rounded-lg bg-iron/10 px-3 text-sm font-medium">
              Active program
            </span>
          ) : (
            <Button
              onClick={async () => {
                if (settings) await saveSettings({ ...settings, activeProgramId: program.id });
              }}
            >
              Make active
            </Button>
          )}
          <Button variant="secondary" onClick={copyMarkdown}>
            {copied ? 'Copied' : 'Copy as markdown'}
          </Button>
        </div>
      </div>

      <Banner tone="info">
        <p>{program.progression}</p>
      </Banner>

      {program.sessions.map((session) => (
        <Card key={session.id} className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">{session.name}</h2>
            <span className="num text-xs text-steel">about {session.estimatedMinutes} min</span>
          </div>
          <SessionTable session={session} />
        </Card>
      ))}

      <Card className="space-y-2">
        <Eyebrow>Deload criteria</Eyebrow>
        <p className="text-sm">{program.deloadCriteria}</p>
      </Card>

      <Card className="space-y-2">
        <Eyebrow>What to log</Eyebrow>
        <ul className="list-inside list-disc space-y-1 text-sm">
          {program.whatToLog.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Card>

      <Card className="space-y-2">
        <Eyebrow>When to review</Eyebrow>
        <p className="text-sm">{program.reviewCadence}</p>
      </Card>

      {program.notes && program.notes.length > 0 ? (
        <Card className="space-y-2">
          <Eyebrow>Notes</Eyebrow>
          <ul className="space-y-2 text-sm">
            {program.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="space-y-3">
        {!confirmDelete ? (
          <Button variant="danger" onClick={() => setConfirmDelete(true)}>
            Delete this program
          </Button>
        ) : (
          <div className="space-y-3">
            <Banner tone="caution" title="Delete this program?">
              <p>Your logged workouts stay. Only the plan is removed.</p>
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
