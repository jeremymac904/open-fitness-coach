import { getSeedProgram, seedPrograms, type Program } from '@ofc/core';
import { useState } from 'react';
import { Button, Card, EmptyState, Eyebrow } from '../../components/ui';
import { db } from '../../lib/db';
import { useActiveProgram, usePrograms, useSettings } from '../../lib/hooks';
import { saveSettings } from '../../lib/repo';
import { Link, useRouter } from '../../lib/router';

function sourceLabel(program: Program): string {
  if (program.source === 'seed') return 'Example';
  if (program.source === 'custom') return 'Custom';
  return 'Generated';
}

export function ProgramScreen() {
  const programs = usePrograms();
  const active = useActiveProgram();
  const settings = useSettings();
  const { navigate } = useRouter();
  const [busySeed, setBusySeed] = useState<string>();

  if (!programs || !settings) return <p className="text-sm text-steel">Loading…</p>;

  const setActive = async (programId: string) => {
    await saveSettings({ ...settings, activeProgramId: programId });
  };

  const adoptSeed = async (seedId: string) => {
    const seed = getSeedProgram(seedId);
    if (!seed) return;
    setBusySeed(seedId);
    const programId = `program-${Date.now()}`;
    const adopted: Program = {
      ...seed,
      id: programId,
      startDate: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
      sessions: seed.sessions.map((session, index) => ({
        ...session,
        id: `${programId}-s${index + 1}`,
        programId,
      })),
    };
    await db.programs.put(adopted);
    await saveSettings({ ...settings, activeProgramId: programId });
    setBusySeed(undefined);
    navigate(`/program/${programId}`);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <Eyebrow>Plan</Eyebrow>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Program</h1>
        </div>
        <Link
          to="/program/generate"
          className="inline-flex min-h-11 items-center rounded-lg bg-iron px-4 text-sm font-medium text-chalk"
        >
          Generate
        </Link>
      </div>

      {programs.length === 0 ? (
        <EmptyState
          title="No programs yet"
          description="Generate one from your profile, or start from an example and adjust it later."
        />
      ) : (
        <ul className="space-y-3">
          {programs.map((program) => (
            <li key={program.id}>
              <Card className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-base font-semibold">{program.name}</p>
                    <p className="num mt-0.5 text-xs text-steel">
                      {program.daysPerWeek} days · {program.weeks} weeks · {program.sessionMinutes}{' '}
                      min
                    </p>
                  </div>
                  <span className="eyebrow shrink-0">{sourceLabel(program)}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/program/${program.id}`}
                    className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-sm font-medium hover:bg-chalk"
                  >
                    Open
                  </Link>
                  {active?.id === program.id ? (
                    <span className="inline-flex min-h-11 items-center rounded-lg bg-iron/10 px-3 text-sm font-medium">
                      Active
                    </span>
                  ) : (
                    <Button variant="secondary" onClick={() => setActive(program.id)}>
                      Make active
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <section className="space-y-3">
        <Eyebrow>Example programs</Eyebrow>
        <p className="text-sm text-steel">
          Generic examples from the repository. They are not personalized and not medical advice.
        </p>
        <ul className="space-y-3">
          {seedPrograms().map((seed) => (
            <li key={seed.seedId}>
              <Card className="space-y-3">
                <div>
                  <p className="text-base font-semibold">{seed.name}</p>
                  <p className="num mt-0.5 text-xs text-steel">
                    {seed.daysPerWeek} days · {seed.weeks} weeks · {seed.sessions.length} sessions
                  </p>
                </div>
                <Button
                  variant="secondary"
                  disabled={busySeed === seed.seedId}
                  onClick={() => adoptSeed(seed.seedId!)}
                >
                  {busySeed === seed.seedId ? 'Adding…' : 'Use this example'}
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
