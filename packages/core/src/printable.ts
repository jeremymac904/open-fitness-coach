import { convertLoad } from './units.js';
import type { Exercise, PlannedExercise, SetLog, WeightUnit } from './types.js';

/**
 * Printable workout log, in the layout of templates/printable-workout-log.html:
 * letter landscape, one row per exercise, four set columns, RIR legend and the
 * safety footer. It can be printed blank (to fill in with a pen) or filled from
 * a logged session.
 */

export interface PrintableSet {
  load: string;
  reps: string;
  rir: string;
}

export interface PrintableRow {
  exercise: string;
  target: string;
  sets: PrintableSet[];
  notes: string;
}

export interface PrintableLog {
  title: string;
  meta: { date: string; session: string; bodyweight: string; sleep: string; energy: string };
  rows: PrintableRow[];
  legend: string;
  footer: string;
}

export interface PrintableInput {
  date: string;
  sessionName: string;
  planned: PlannedExercise[];
  exercises: Map<string, Exercise> | Exercise[];
  unit: WeightUnit;
  loggedSets?: SetLog[];
  bodyweight?: { value: number; unit: WeightUnit };
  sleepHours?: number;
  energy?: number;
}

export const MIN_SET_COLUMNS = 4;

export const PRINTABLE_LEGEND =
  'RIR = reps left in the tank (0 = failure). Mark warm-up sets W. Note lb/kg. For dumbbells write weight per hand.';

export const PRINTABLE_FOOTER =
  'Open Fitness Coach (MIT). Educational tool, not medical advice. Stop and seek care for chest pain, fainting, new numbness/weakness or other red-flag symptoms.';

function toExerciseMap(exercises: Map<string, Exercise> | Exercise[]): Map<string, Exercise> {
  return exercises instanceof Map ? exercises : new Map(exercises.map((e) => [e.id, e]));
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatTarget(planned: PlannedExercise): string {
  const reps =
    planned.repMin === planned.repMax
      ? String(planned.repMin)
      : `${planned.repMin}-${planned.repMax}`;
  const effort =
    planned.effortTarget.type === 'RIR'
      ? `${planned.effortTarget.value} RIR`
      : `RPE ${planned.effortTarget.value}`;
  return `${planned.workingSets} x ${reps}${planned.isTimed ? ' s' : ''} @ ${effort}`;
}

export function buildPrintableLog(input: PrintableInput): PrintableLog {
  const map = toExerciseMap(input.exercises);
  const logged = input.loggedSets ?? [];

  const rows: PrintableRow[] = input.planned.map((planned) => {
    const exercise = map.get(planned.exerciseId);
    const sets = logged
      .filter((set) => set.exerciseId === planned.exerciseId)
      .sort((a, b) => a.setIndex - b.setIndex);

    const cells: PrintableSet[] = sets.map((set) => ({
      load: `${formatNumber(convertLoad(set.load, set.unit, input.unit))}${set.type === 'warmup' ? ' W' : ''}`,
      reps: String(set.reps),
      rir: set.rir !== undefined ? String(set.rir) : set.rpe !== undefined ? `RPE ${set.rpe}` : '',
    }));

    const notes: string[] = [];
    for (const set of sets) {
      if (set.pain0to10 !== undefined && set.pain0to10 > 0) {
        notes.push(`Pain ${set.pain0to10}/10`);
      }
      if (set.notes) notes.push(set.notes);
    }

    const padded = [...cells];
    while (padded.length < MIN_SET_COLUMNS) padded.push({ load: '', reps: '', rir: '' });

    return {
      exercise: exercise?.name ?? planned.exerciseId,
      target: formatTarget(planned),
      sets: padded,
      notes: notes.join('; '),
    };
  });

  return {
    title: `Workout Log - ${input.sessionName}`,
    meta: {
      date: input.date,
      session: input.sessionName,
      bodyweight: input.bodyweight
        ? `${formatNumber(convertLoad(input.bodyweight.value, input.bodyweight.unit, input.unit))} ${input.unit}`
        : '',
      sleep: input.sleepHours !== undefined ? formatNumber(input.sleepHours) : '',
      energy: input.energy !== undefined ? String(input.energy) : '',
    },
    rows,
    legend: PRINTABLE_LEGEND,
    footer: PRINTABLE_FOOTER,
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderPrintableHtml(log: PrintableLog): string {
  const columns = Math.max(MIN_SET_COLUMNS, ...log.rows.map((row) => row.sets.length));
  const setHeaders = Array.from(
    { length: columns },
    (_, index) => `<th colspan="3">Set ${index + 1}</th>`,
  ).join('');
  const subHeaders = Array.from(
    { length: columns },
    () => '<th>Load</th><th>Reps</th><th>RIR</th>',
  ).join('');

  const bodyRows = log.rows
    .map((row) => {
      const cells = Array.from({ length: columns }, (_, index) => {
        const set = row.sets[index] ?? { load: '', reps: '', rir: '' };
        return `<td>${escapeHtml(set.load)}</td><td>${escapeHtml(set.reps)}</td><td>${escapeHtml(set.rir)}</td>`;
      }).join('');
      return `<tr><td class="ex">${escapeHtml(row.exercise)}</td><td>${escapeHtml(row.target)}</td>${cells}<td>${escapeHtml(row.notes)}</td></tr>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>${escapeHtml(log.title)}</title>
<style>
 @page { size: letter landscape; margin: 0.5in; }
 body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #111; }
 h1 { font-size: 18px; margin: 0 0 4px; }
 .meta { display: flex; gap: 20px; margin-bottom: 8px; }
 .meta div { border-bottom: 1px solid #000; min-width: 160px; padding-bottom: 2px; }
 table { border-collapse: collapse; width: 100%; }
 th, td { border: 1px solid #444; padding: 4px 3px; height: 22px; text-align: center; }
 th { background: #eee; font-size: 10px; }
 td.ex { text-align: left; width: 22%; }
 .note { margin-top: 8px; font-size: 9px; color: #444; }
 .legend { margin: 6px 0; font-size: 10px; }
</style></head><body>
<h1>${escapeHtml(log.title)}</h1>
<div class="meta"><div>Date: ${escapeHtml(log.meta.date)}</div><div>Session: ${escapeHtml(log.meta.session)}</div><div>Bodyweight (lb/kg): ${escapeHtml(log.meta.bodyweight)}</div><div>Sleep (h): ${escapeHtml(log.meta.sleep)}</div><div>Energy 1-10: ${escapeHtml(log.meta.energy)}</div></div>
<div class="legend">${escapeHtml(log.legend)}</div>
<table>
<tr><th rowspan="2">Exercise</th><th rowspan="2">Target (sets x reps @ RIR)</th>${setHeaders}<th rowspan="2">Pain 0-10 / notes</th></tr>
<tr>${subHeaders}</tr>
${bodyRows}
</table>
<div class="note">${escapeHtml(log.footer)}</div>
</body></html>
`;
}
