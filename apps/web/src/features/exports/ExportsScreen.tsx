import {
  EXERCISES,
  BODY_COLUMNS,
  CHECKIN_COLUMNS,
  PROGRAM_COLUMNS,
  SHEETS_COLUMNS,
  WORKOUT_TRACKER_COLUMNS,
  bodyLogsToRows,
  buildPrintableLog,
  checkInsToRows,
  createBackup,
  parseBackup,
  parseWorkoutTracker,
  programToRows,
  renderPrintableHtml,
  serializeBackup,
  serializeCsv,
  serializeWorkoutTracker,
  setsToSheetsRows,
  setsToTrackerRows,
  todayIso,
  type CsvIssue,
} from '@ofc/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Banner, Button, Card, Eyebrow, inputClass } from '../../components/ui';
import { db } from '../../lib/db';
import { downloadBlob, downloadText, readFileText } from '../../lib/download';
import { useActiveProgram, useProfile, useSettings } from '../../lib/hooks';
import { renderPrintablePdf } from '../../lib/pdf';
import { exportAll, importBackup, importTrackerCsv } from '../../lib/repo';

interface ImportReport {
  kind: 'csv' | 'json';
  ok: boolean;
  message: string;
  issues: CsvIssue[];
}

export function ExportsScreen() {
  const settings = useSettings();
  const profile = useProfile();
  const program = useActiveProgram();
  const logs = useLiveQuery(() => db.workoutLogs.toArray(), []);
  const sets = useLiveQuery(() => db.setLogs.toArray(), []);
  const custom = useLiveQuery(() => db.exercises.toArray(), []);
  const bodyLogs = useLiveQuery(() => db.bodyLogs.toArray(), []);
  const checkIns = useLiveQuery(() => db.checkIns.toArray(), []);
  const [sessionId, setSessionId] = useState('');
  const [report, setReport] = useState<ImportReport>();
  const [busy, setBusy] = useState(false);

  if (!settings || !logs || !sets || !custom || !bodyLogs || !checkIns) {
    return <p className="text-sm text-steel">Loading…</p>;
  }

  const exercises = [...EXERCISES, ...custom];
  const stamp = todayIso();
  const session =
    program?.sessions.find((item) => item.id === sessionId) ?? program?.sessions[0] ?? undefined;

  const exportTracker = () => {
    const rows = setsToTrackerRows(logs, sets, exercises);
    downloadText(`workout-tracker-${stamp}.csv`, serializeWorkoutTracker(rows));
  };

  const exportSheets = () => {
    const rows = setsToSheetsRows(setsToTrackerRows(logs, sets, exercises));
    downloadText(`workout-tracker-sheets-${stamp}.csv`, serializeCsv(SHEETS_COLUMNS, rows));
  };

  const exportProgram = () => {
    if (!program) return;
    downloadText(
      `program-${stamp}.csv`,
      serializeCsv(PROGRAM_COLUMNS, programToRows(program, exercises)),
    );
  };

  const exportBody = () => {
    downloadText(`bodyweight-${stamp}.csv`, serializeCsv(BODY_COLUMNS, bodyLogsToRows(bodyLogs)));
  };

  const exportCheckIns = () => {
    downloadText(`checkins-${stamp}.csv`, serializeCsv(CHECKIN_COLUMNS, checkInsToRows(checkIns)));
  };

  const exportJson = async () => {
    const backup = createBackup(await exportAll());
    downloadText(
      `open-fitness-coach-backup-${stamp}.json`,
      serializeBackup(backup),
      'application/json;charset=utf-8',
    );
  };

  const printableLog = (filled: boolean) => {
    if (!session) return undefined;
    const lastLog = filled
      ? [...logs]
          .filter((log) => log.sessionId === session.id)
          .sort((a, b) => b.date.localeCompare(a.date))[0]
      : undefined;
    return buildPrintableLog({
      date: lastLog?.date ?? stamp,
      sessionName: session.name,
      planned: session.exercises,
      exercises,
      unit: settings.units.weight,
      loggedSets: lastLog ? sets.filter((set) => set.workoutLogId === lastLog.id) : undefined,
      bodyweight: profile?.bodyweight,
      sleepHours: lastLog?.readiness?.sleep,
      energy: lastLog?.readiness?.energy,
    });
  };

  const downloadPdf = async (filled: boolean) => {
    const log = printableLog(filled);
    if (!log) return;
    downloadBlob(`workout-log-${stamp}.pdf`, await renderPrintablePdf(log));
  };

  const printLog = () => {
    const log = printableLog(false);
    if (!log) return;
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(renderPrintableHtml(log));
    win.document.close();
    win.focus();
    win.print();
  };

  const handleCsv = async (file: File) => {
    setBusy(true);
    try {
      const text = await readFileText(file);
      const parsed = parseWorkoutTracker(text);
      if (parsed.rows.length === 0) {
        setReport({
          kind: 'csv',
          ok: false,
          message:
            'No rows could be read. Check that the header matches templates/workout-tracker.csv.',
          issues: parsed.issues,
        });
        return;
      }
      const result = await importTrackerCsv(text);
      setReport({
        kind: 'csv',
        ok: true,
        message: `Imported ${result.setLogs} sets into ${result.workoutLogs} workouts.${
          result.createdExercises > 0
            ? ` ${result.createdExercises} new exercise(s) were created for names the library did not know: review their movement pattern.`
            : ''
        }`,
        issues: [...parsed.issues, ...result.issues],
      });
    } finally {
      setBusy(false);
    }
  };

  const handleJson = async (file: File) => {
    setBusy(true);
    try {
      const text = await readFileText(file);
      const parsed = parseBackup(text);
      if (!parsed.ok) {
        setReport({
          kind: 'json',
          ok: false,
          message: 'That file is not a valid backup.',
          issues: [],
        });
        return;
      }
      const counts = await importBackup(parsed.backup);
      setReport({
        kind: 'json',
        ok: true,
        message: `Restored ${counts.programs} programs, ${counts.workouts} workouts and ${counts.sets} sets.`,
        issues: [],
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <Eyebrow>Open data</Eyebrow>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Export and import</h1>
        <p className="mt-2 text-sm text-steel">
          Your data is yours. Everything exports in the formats from{' '}
          <code className="num text-xs">templates/</code>, so it opens in the spreadsheet templates
          or any other tool.
        </p>
      </div>

      <Card className="space-y-3">
        <Eyebrow>CSV</Eyebrow>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="secondary" onClick={exportTracker}>
            Workout tracker ({WORKOUT_TRACKER_COLUMNS.length} columns)
          </Button>
          <Button variant="secondary" onClick={exportSheets}>
            Google Sheets version
          </Button>
          <Button variant="secondary" onClick={exportProgram} disabled={!program}>
            Weekly program
          </Button>
          <Button variant="secondary" onClick={exportBody}>
            Bodyweight
          </Button>
          <Button variant="secondary" onClick={exportCheckIns}>
            Check-ins
          </Button>
        </div>
        <p className="text-xs text-steel">
          The Sheets version adds the estimated 1RM and volume load helper columns described in{' '}
          <code className="num text-xs">templates/workout-tracker-sheets-README.md</code>.
        </p>
      </Card>

      <Card className="space-y-3">
        <Eyebrow>Printable workout log</Eyebrow>
        {program && program.sessions.length > 0 ? (
          <>
            <label className="block space-y-1">
              <span className="block text-sm font-medium">Session</span>
              <select
                className={inputClass}
                value={session?.id ?? ''}
                onChange={(event) => setSessionId(event.target.value)}
              >
                {program.sessions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-2 sm:grid-cols-3">
              <Button variant="secondary" onClick={() => void downloadPdf(false)}>
                Blank PDF
              </Button>
              <Button variant="secondary" onClick={() => void downloadPdf(true)}>
                Filled from last time
              </Button>
              <Button variant="secondary" onClick={printLog}>
                Print
              </Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-steel">Make a program active to print a session log.</p>
        )}
      </Card>

      <Card className="space-y-3">
        <Eyebrow>Full backup</Eyebrow>
        <p className="text-sm text-steel">
          One JSON file with your profile, programs, logs, check-ins and chat history. API keys are
          never included.
        </p>
        <Button onClick={exportJson}>Download JSON backup</Button>
      </Card>

      <Card className="space-y-3">
        <Eyebrow>Import</Eyebrow>
        <label className="block space-y-1">
          <span className="block text-sm font-medium">Workout tracker CSV</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="block w-full text-sm"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleCsv(file);
              event.target.value = '';
            }}
          />
          <span className="block text-xs text-steel">
            Columns must match <code className="num text-xs">templates/workout-tracker.csv</code>.
            Unknown exercise names become custom exercises so nothing is dropped.
          </span>
        </label>

        <label className="block space-y-1">
          <span className="block text-sm font-medium">JSON backup</span>
          <input
            type="file"
            accept=".json,application/json"
            className="block w-full text-sm"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleJson(file);
              event.target.value = '';
            }}
          />
          <span className="block text-xs text-steel">
            Restoring a backup replaces the data on this device.
          </span>
        </label>

        {report ? (
          <Banner
            tone={report.ok ? 'info' : 'caution'}
            title={report.ok ? 'Done' : 'Nothing imported'}
          >
            <p>{report.message}</p>
            {report.issues.length > 0 ? (
              <ul className="space-y-1 text-xs">
                {report.issues.slice(0, 8).map((issue) => (
                  <li key={`${issue.row}-${issue.message}`}>{issue.message}</li>
                ))}
              </ul>
            ) : null}
          </Banner>
        ) : null}
      </Card>

      <p className="text-xs text-steel">
        Exports never include your AI API key. It stays in this browser until you remove it.
      </p>
    </div>
  );
}
