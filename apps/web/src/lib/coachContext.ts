import {
  EXERCISES,
  buildWeeklyReview,
  exerciseSeries,
  findExercise,
  suggestLoad,
  type Profile,
  type Program,
  type SetLog,
  type WeightUnit,
  type WorkoutLog,
} from '@ofc/core';
import { nextSession } from './program';

/**
 * A compact, factual snapshot of the person's own data for the coach prompt.
 * It only reports what exists: gaps are stated, never filled in.
 */
export function buildCoachContext({
  profile,
  program,
  workoutLogs,
  setLogs,
  checkIns,
  unit,
  today,
}: {
  profile: Profile;
  program?: Program;
  workoutLogs: WorkoutLog[];
  setLogs: SetLog[];
  checkIns: { date: string; sleepHours?: number; energy?: number; stress?: number }[];
  unit: WeightUnit;
  today: string;
}): string {
  const lines: string[] = [];
  lines.push('## The person you are coaching (read from their device)');
  lines.push(
    `Profile: goal ${profile.primaryGoal.replace('_', ' ')}, ${profile.experience}, ${profile.scheduleDaysPerWeek} days a week, ${profile.sessionMinutes} minutes per session.`,
  );
  lines.push(
    `Limits: ${profile.limits.length === 0 ? 'none recorded' : profile.limits.map((limit) => `${limit.area} (${limit.note})`).join('; ')}.`,
  );
  const flags: string[] = [];
  if (profile.flags.minor) flags.push('under 18');
  if (profile.flags.pregnant) flags.push('pregnant or postpartum');
  if (profile.flags.medicalCondition) flags.push('medical condition');
  if (profile.flags.clinicianLimits) flags.push('clinician limits');
  if (profile.flags.eatingDisorderSigns) flags.push('eating-disorder signals');
  if (flags.length > 0) lines.push(`Extra caution: ${flags.join(', ')}.`);
  lines.push(`Preferred voice: ${profile.voice}.`);

  const completedCount = program
    ? workoutLogs.filter((log) => log.programId === program.id).length
    : 0;
  const upcoming = program ? nextSession(program, completedCount) : undefined;

  if (program) {
    lines.push(
      `Active program: ${program.name}; rotation ${program.rotation.join(', ')}; next session ${upcoming?.name ?? 'none'}.`,
    );
  } else {
    lines.push('Active program: none yet.');
  }

  const recent = [...workoutLogs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  if (recent.length === 0) {
    lines.push('Recent training: no workouts logged.');
  } else {
    lines.push('Recent training (most recent first):');
    for (const log of recent) {
      const logSets = setLogs.filter((set) => set.workoutLogId === log.id && set.completed);
      const byExercise = new Map<string, SetLog[]>();
      for (const set of logSets) {
        const list = byExercise.get(set.exerciseId) ?? [];
        list.push(set);
        byExercise.set(set.exerciseId, list);
      }
      const parts = [...byExercise.entries()].map(([exerciseId, list]) => {
        const top = list.reduce((best, set) => (set.load > best.load ? set : best), list[0]!);
        const name = findExercise(exerciseId)?.name ?? exerciseId;
        return `${name} ${top.load} ${top.unit} x ${top.reps}`;
      });
      lines.push(`- ${log.date} ${log.name}: ${parts.join('; ') || 'no sets logged'}`);
    }
  }

  if (program && upcoming) {
    const session = upcoming;
    {
      const targets: string[] = [];
      for (const planned of session.exercises) {
        const exercise =
          findExercise(planned.exerciseId) ?? EXERCISES.find((e) => e.id === planned.exerciseId);
        if (!exercise) continue;
        const suggestion = suggestLoad({
          planned,
          exercise,
          history: setLogs,
          workoutLogs,
          unit,
          level: profile.experience,
          today,
        });
        const load =
          suggestion.recommendedLoad !== undefined
            ? `${suggestion.recommendedLoad} ${unit}`
            : 'find a working weight';
        targets.push(
          `${exercise.name}: ${load}, ${suggestion.sets} x ${suggestion.repTarget.min}-${suggestion.repTarget.max} (${suggestion.action})`,
        );
      }
      if (targets.length > 0) {
        lines.push(`Engine targets for ${session.name}:`);
        for (const target of targets) lines.push(`- ${target}`);
      }
    }
  }

  const review = buildWeeklyReview({
    today,
    profile,
    program,
    exercises: EXERCISES,
    workoutLogs,
    setLogs,
    checkIns: checkIns.map((checkIn, index) => ({ id: `ci-${index}`, ...checkIn })),
    unit,
  });
  if (review.dataGaps.length > 0) {
    lines.push(`Data gaps: ${review.dataGaps.join(' ')}`);
  }
  if (review.stalled.length > 0) {
    lines.push(`Stalled: ${review.stalled.join(' ')}`);
  }

  const series = program
    ? exerciseSeries(
        setLogs,
        workoutLogs,
        program.sessions[0]?.exercises[0]?.exerciseId ?? '',
        unit,
      )
    : [];
  if (series.length > 0) {
    const last = series.at(-1)!;
    lines.push(
      `Latest point for ${findExercise(program!.sessions[0]!.exercises[0]!.exerciseId)?.name ?? 'first exercise'}: ${last.topLoad} ${unit} x ${last.repsAtTopLoad} on ${last.date}.`,
    );
  }

  lines.push('Use these facts as given. Never invent logs, weights or dates.');
  return lines.join('\n');
}
