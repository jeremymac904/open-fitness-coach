import { addDays } from './dates.js';
import type { CheckIn, ExperienceLevel, ExerciseFatigueHistory } from './types.js';

/**
 * Fatigue and deload rules from knowledge/training/deloads-fatigue.md.
 *
 * The knowledge base is explicit that a single bad night or session is not a
 * reason to deload: look for a cluster of signals. Performance falling for 2+
 * sessions on lifts that were progressing is the primary signal; poor recovery,
 * rising effort and a pain cluster are the modifiers that turn it into a deload.
 */

export interface FatigueSignal {
  id: string;
  label: string;
  detail: string;
  weight: number;
}

export type FatigueRecommendation = 'none' | 'monitor' | 'manage_fatigue' | 'deload' | 'rest_week';

export interface DeloadPrescription {
  type: 'volume' | 'intensity' | 'rest';
  setsMultiplier: number;
  loadMultiplier: number;
  effortRir: number;
  durationWeeks: number;
  notes: string[];
}

export interface FatigueAssessment {
  recommendation: FatigueRecommendation;
  signals: FatigueSignal[];
  performanceDeclineSessions: number;
  affectedExercises: string[];
  reasons: string[];
  deload?: DeloadPrescription;
  plannedDeloadDue: boolean;
  summary: string;
}

export interface FatigueInput {
  histories: ExerciseFatigueHistory[];
  checkIns: CheckIn[];
  today: string;
  level: ExperienceLevel;
  plannedDeloadEveryWeeks?: number;
  weeksSinceLastDeload?: number;
  illness?: boolean;
}

/** Planned deload cadence: every 4-8 weeks, longer for beginners. */
export function defaultDeloadCadence(level: ExperienceLevel): number {
  if (level === 'beginner') return 8;
  if (level === 'intermediate') return 6;
  return 5;
}

interface ExerciseTrend {
  exerciseId: string;
  declinedSessions: number;
  effortCreepSessions: number;
  everImproved: boolean;
  recentPainSessions: number;
  maxPain: number;
}

function totalReps(reps: number[]): number {
  return reps.reduce((sum, repsCount) => sum + repsCount, 0);
}

function countTrailing(flags: boolean[]): number {
  let count = 0;
  for (let i = flags.length - 1; i >= 0; i -= 1) {
    if (!flags[i]) break;
    count += 1;
  }
  return count;
}

function analyzeExercise(history: ExerciseFatigueHistory): ExerciseTrend {
  const sessions = [...history.sessions].sort((a, b) => a.date.localeCompare(b.date));
  const steps = sessions.slice(1).map((current, index) => {
    const previous = sessions[index]!;
    const improved =
      current.load > previous.load ||
      (current.load === previous.load && totalReps(current.reps) > totalReps(previous.reps));
    const declined =
      current.load < previous.load ||
      (current.load === previous.load && totalReps(current.reps) < totalReps(previous.reps));
    const effortCreep =
      current.load === previous.load &&
      current.avgRir !== undefined &&
      previous.avgRir !== undefined &&
      current.avgRir <= previous.avgRir - 1;
    return { improved, declined, effortCreep };
  });

  const recent = sessions.slice(-3);
  return {
    exerciseId: history.exerciseId,
    declinedSessions: countTrailing(steps.map((s) => s.declined)),
    effortCreepSessions: countTrailing(steps.map((s) => s.effortCreep)),
    everImproved: steps.some((s) => s.improved),
    recentPainSessions: recent.filter((s) => (s.painMax ?? 0) >= 3).length,
    maxPain: sessions.reduce((max, s) => Math.max(max, s.painMax ?? 0), 0),
  };
}

interface RecoveryRead {
  poor: boolean;
  indicators: string[];
}

function readRecovery(checkIns: CheckIn[], today: string): RecoveryRead {
  const from = addDays(today, -6);
  const recent = checkIns.filter((checkIn) => checkIn.date >= from && checkIn.date <= today);
  if (recent.length === 0) return { poor: false, indicators: [] };

  const average = (pick: (checkIn: CheckIn) => number | undefined): number | undefined => {
    const values = recent.map(pick).filter((value): value is number => value !== undefined);
    if (values.length === 0) return undefined;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  };

  const indicators: string[] = [];
  const sleepHours = average((c) => c.sleepHours);
  const sleepRating = average((c) => c.sleep);
  const stress = average((c) => c.stress);
  const energy = average((c) => c.energy);
  const motivation = average((c) => c.motivation);

  if (sleepHours !== undefined && sleepHours < 6.5) {
    indicators.push(`sleep averaged ${sleepHours.toFixed(1)} h`);
  }
  if (sleepRating !== undefined && sleepRating <= 4) {
    indicators.push(`sleep quality ${sleepRating.toFixed(1)}/10`);
  }
  if (stress !== undefined && stress >= 7) {
    indicators.push(`stress ${stress.toFixed(1)}/10`);
  }
  if (energy !== undefined && energy <= 4) {
    indicators.push(`energy ${energy.toFixed(1)}/10`);
  }
  if (motivation !== undefined && motivation <= 4) {
    indicators.push(`motivation ${motivation.toFixed(1)}/10`);
  }

  return { poor: indicators.length > 0, indicators };
}

export function assessFatigue(input: FatigueInput): FatigueAssessment {
  const { today, level } = input;
  const trends = input.histories.map(analyzeExercise);
  const progressing = trends.filter((trend) => trend.everImproved);

  const performanceDeclineSessions = progressing.reduce(
    (max, trend) => Math.max(max, trend.declinedSessions),
    0,
  );
  const affectedExercises = progressing
    .filter((trend) => trend.declinedSessions >= 2)
    .map((trend) => trend.exerciseId);

  const effortCreep = trends.some((trend) => trend.effortCreepSessions >= 2);
  const painCluster = trends.some((trend) => trend.recentPainSessions >= 2 || trend.maxPain >= 6);
  const maxPain = trends.reduce((max, trend) => Math.max(max, trend.maxPain), 0);
  const recovery = readRecovery(input.checkIns, today);

  const signals: FatigueSignal[] = [];
  if (performanceDeclineSessions >= 2) {
    signals.push({
      id: 'performance_decline',
      label: 'Performance falling',
      detail: `Performance has fallen for ${performanceDeclineSessions} sessions on ${affectedExercises.join(', ') || 'lifts that were progressing'}.`,
      weight: 3,
    });
  } else if (performanceDeclineSessions === 1) {
    signals.push({
      id: 'performance_decline',
      label: 'One weaker session',
      detail: 'One session was worse than the one before it.',
      weight: 1,
    });
  }
  if (effortCreep) {
    signals.push({
      id: 'effort_creep',
      label: 'Rising effort',
      detail: 'The same loads have felt harder for 2+ sessions.',
      weight: 2,
    });
  }
  if (painCluster) {
    signals.push({
      id: 'pain_cluster',
      label: 'Persistent pain',
      detail: `Joint or tendon pain has been logged repeatedly (worst ${maxPain}/10).`,
      weight: 2,
    });
  }
  if (recovery.poor) {
    signals.push({
      id: 'recovery_poor',
      label: 'Poor recovery',
      detail: `Recovery signals are poor: ${recovery.indicators.join(', ')}.`,
      weight: recovery.indicators.length >= 2 ? 3 : 2,
    });
  }
  if (input.illness) {
    signals.push({
      id: 'illness',
      label: 'Illness',
      detail: 'Fever, chest symptoms, vomiting or body aches were reported.',
      weight: 3,
    });
  }

  const cadence = input.plannedDeloadEveryWeeks ?? defaultDeloadCadence(level);
  const plannedDeloadDue =
    input.weeksSinceLastDeload !== undefined && input.weeksSinceLastDeload >= cadence;

  const reasons: string[] = [];
  let recommendation: FatigueRecommendation = 'none';
  let deload: DeloadPrescription | undefined;
  let summary = 'No fatigue cluster detected: performance, effort and recovery look steady.';

  if (input.illness) {
    recommendation = 'rest_week';
    reasons.push('Rest with fever, chest symptoms, vomiting or body aches, and return gradually.');
    deload = {
      type: 'rest',
      setsMultiplier: 0,
      loadMultiplier: 0,
      effortRir: 4,
      durationWeeks: 1,
      notes: [
        'Light activity or complete rest while ill.',
        'Return gradually once symptoms settle.',
      ],
    };
    summary = 'Illness reported: rest, and return gradually.';
  } else if (performanceDeclineSessions >= 2 && (recovery.poor || effortCreep || painCluster)) {
    recommendation = 'deload';
    const type: DeloadPrescription['type'] = painCluster ? 'intensity' : 'volume';
    deload = {
      type,
      setsMultiplier: type === 'volume' ? 0.6 : 1,
      loadMultiplier: type === 'intensity' ? 0.85 : 1,
      effortRir: 4,
      durationWeeks: 1,
      notes: [
        'Return at similar loads and rebuild.',
        'A deload is planned recovery, not a failure.',
      ],
    };
    const cluster = [
      recovery.poor ? 'recovery is poor' : null,
      effortCreep ? 'effort is creeping up' : null,
      painCluster ? 'pain keeps showing up' : null,
    ]
      .filter(Boolean)
      .join(', ');
    reasons.push(
      `Performance has fallen for ${performanceDeclineSessions} sessions and ${cluster}. That is a cluster, not a single bad day.`,
    );
    reasons.push(
      type === 'volume'
        ? 'Volume deload: cut sets by about 40%, keep the loads, and stay at 4+ RIR for one week.'
        : 'Intensity deload: keep the sets, lower the loads 10-20%, and keep the effort easy for one week.',
    );
    summary = `Take a deload week: ${reasons[1]}`;
  } else if (performanceDeclineSessions >= 3 && affectedExercises.length >= 2) {
    recommendation = 'deload';
    deload = {
      type: 'volume',
      setsMultiplier: 0.6,
      loadMultiplier: 1,
      effortRir: 4,
      durationWeeks: 1,
      notes: [
        'Return at similar loads and rebuild.',
        'A deload is planned recovery, not a failure.',
      ],
    };
    reasons.push(
      `Performance has fallen for ${performanceDeclineSessions} sessions on ${affectedExercises.length} lifts. Repeated decline across lifts is a fatigue signal even without recovery data.`,
    );
    reasons.push(
      'Volume deload: cut sets by about 40%, keep the loads, and stay at 4+ RIR for one week.',
    );
    summary = 'Take a deload week: repeated decline on more than one lift.';
  } else if (performanceDeclineSessions >= 2) {
    recommendation = 'manage_fatigue';
    reasons.push(
      'Manage fatigue without a full deload: drop one set per exercise for a week, cut failure training, take an extra rest day, and reduce non-lifting stressors.',
    );
    reasons.push(
      'Fix recovery before adding training or stimulants: sleep, stress, calories and protein.',
    );
    summary =
      'Performance has slipped for 2+ sessions without a recovery cluster: manage fatigue this week.';
  } else if (performanceDeclineSessions === 1) {
    recommendation = 'monitor';
    reasons.push(
      'One bad session is not a reason to change the program. Note it, keep the plan, and look at the next one or two.',
    );
    summary =
      'One bad session is not a reason to change the program. Keep the plan and watch the next session.';
  } else if (recovery.poor || effortCreep || painCluster) {
    recommendation = 'monitor';
    if (recovery.poor) {
      reasons.push(
        'One bad night is not a reason to deload. Fix recovery first (sleep, stress, calories, protein) and watch the trend across sessions and weeks.',
      );
    }
    if (effortCreep) {
      reasons.push(
        'Effort is creeping up for the same loads. Hold the load and keep the effort at the target RIR.',
      );
    }
    if (painCluster) {
      reasons.push(
        'Pain keeps showing up. Reduce the provocative load, keep some training in a pain-tolerable range, and ask a clinician if it persists.',
      );
    }
    summary =
      'Recovery or effort signals are present but performance is holding: monitor and fix recovery first.';
  }

  if (plannedDeloadDue && (recommendation === 'none' || recommendation === 'monitor')) {
    summary = `${summary} A planned deload is due (about every ${cadence} weeks); schedule it as routine recovery, not a failure.`;
  }

  return {
    recommendation,
    signals,
    performanceDeclineSessions,
    affectedExercises,
    reasons,
    deload,
    plannedDeloadDue,
    summary,
  };
}
