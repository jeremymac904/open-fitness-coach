import type { Exercise, PlannedExercise, Program, Session } from '../types.js';

/**
 * Renders a program as markdown in the format the knowledge base uses:
 * `Exercise | Working sets | Reps | RIR/RPE | Rest | Key cue`.
 */

function toExerciseMap(exercises: Map<string, Exercise> | Exercise[]): Map<string, Exercise> {
  return exercises instanceof Map ? exercises : new Map(exercises.map((e) => [e.id, e]));
}

export function formatRest(restSec: number): string {
  if (restSec >= 120) {
    const minutes = restSec / 60;
    const text = Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
    return `${text} min`;
  }
  return `${restSec} s`;
}

export function formatReps(planned: PlannedExercise): string {
  const range =
    planned.repMin === planned.repMax
      ? String(planned.repMin)
      : `${planned.repMin}-${planned.repMax}`;
  return planned.isTimed ? `${range} s` : range;
}

export function formatEffort(planned: PlannedExercise): string {
  return planned.effortTarget.type === 'RIR'
    ? `${planned.effortTarget.value} RIR`
    : `RPE ${planned.effortTarget.value}`;
}

export function renderSessionTable(
  session: Session,
  exercises: Map<string, Exercise> | Exercise[],
): string {
  const map = toExerciseMap(exercises);
  const lines = [
    '| Exercise | Working sets | Reps | RIR/RPE | Rest | Key cue |',
    '|---|---|---|---|---|---|',
  ];
  for (const planned of session.exercises) {
    const name = map.get(planned.exerciseId)?.name ?? planned.exerciseId;
    lines.push(
      `| ${name} | ${planned.workingSets} | ${formatReps(planned)} | ${formatEffort(planned)} | ${formatRest(planned.restSec)} | ${planned.cues[0] ?? ''} |`,
    );
  }
  return lines.join('\n');
}

export function programToMarkdown(
  program: Program,
  exercises: Map<string, Exercise> | Exercise[],
): string {
  const map = toExerciseMap(exercises);
  const lines: string[] = [];
  lines.push(`# ${program.name}`, '');
  lines.push(
    '> Generic example program. Not personalized. Not medical advice. Stop and seek care for red-flag symptoms.',
    '',
  );
  lines.push(
    `**Goal and phase:** ${program.phase} (${program.goal}), ${program.weeks} weeks from ${program.startDate}.`,
  );
  lines.push(
    `**Schedule:** ${program.rotation.join(', ')} (${program.daysPerWeek} days per week, about ${program.sessionMinutes} minutes per session).`,
  );
  lines.push(`**Progression:** ${program.progression}`);
  lines.push(`**Deload criteria:** ${program.deloadCriteria}`);
  lines.push(
    '**Warm-up:** 3-5 minutes of easy movement, then ramp-up sets on the first exercise. Warm-up sets are not counted as working sets.',
    '',
  );

  for (const session of program.sessions) {
    lines.push(`## ${session.name} (about ${session.estimatedMinutes} min)`, '');
    lines.push(renderSessionTable(session, map), '');
  }

  lines.push('## Substitutions (like for like)', '');
  for (const session of program.sessions) {
    for (const planned of session.exercises) {
      if (planned.substitutions.length === 0) continue;
      const name = map.get(planned.exerciseId)?.name ?? planned.exerciseId;
      const subs = planned.substitutions
        .map((id) => map.get(id)?.name ?? id)
        .join(', ');
      lines.push(`- ${name}: ${subs}`);
    }
  }
  lines.push('');

  lines.push('## What to log', '');
  for (const item of program.whatToLog) lines.push(`- ${item}`);
  lines.push('');

  lines.push('## When to review', '', program.reviewCadence, '');

  if (program.notes && program.notes.length > 0) {
    lines.push('## Notes', '');
    for (const note of program.notes) lines.push(`- ${note}`);
    lines.push('');
  }

  return lines.join('\n');
}
