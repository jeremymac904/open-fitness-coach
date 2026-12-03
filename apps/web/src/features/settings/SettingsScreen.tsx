import { useState } from 'react';
import type { Settings, Voice } from '@ofc/core';
import { Banner, Button, Card, Disclaimer, Eyebrow, Field, inputClass } from '../../components/ui';
import { useProfile, useSettings } from '../../lib/hooks';
import { saveProfile, saveSettings, wipeAllData } from '../../lib/repo';
import { Link } from '../../lib/router';

const VOICES: { value: Voice; label: string }[] = [
  { value: 'calm', label: 'Calm and supportive' },
  { value: 'blunt', label: 'Blunt coach' },
  { value: 'analytical', label: 'Analytical' },
  { value: 'playful', label: 'Playful' },
];

export function SettingsScreen() {
  const settings = useSettings();
  const profile = useProfile();
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wiping, setWiping] = useState(false);

  if (!settings) return <p className="text-sm text-steel">Loading…</p>;

  const update = async (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    await saveSettings(next);
    if (profile && patch.units) {
      await saveProfile({ ...profile, units: patch.units, updatedAt: new Date().toISOString() });
    }
    if (profile && (patch.voice || patch.coachName)) {
      await saveProfile({
        ...profile,
        voice: patch.voice ?? profile.voice,
        coachName: patch.coachName ?? profile.coachName,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <Eyebrow>Preferences</Eyebrow>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Settings</h1>
      </div>

      <Card className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Weight unit</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['lb', 'kg'] as const).map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => update({ units: { ...settings.units, weight: unit } })}
                aria-pressed={settings.units.weight === unit}
                className={`num min-h-11 rounded-lg border text-sm font-medium ${
                  settings.units.weight === unit
                    ? 'border-iron bg-iron text-chalk'
                    : 'border-line bg-paper hover:bg-chalk'
                }`}
              >
                {unit}
              </button>
            ))}
          </div>
          <p className="text-xs text-steel">
            Existing logs keep their own unit. The app converts when it shows them.
          </p>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Coach voice</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {VOICES.map((voice) => (
              <button
                key={voice.value}
                type="button"
                onClick={() => update({ voice: voice.value })}
                aria-pressed={settings.voice === voice.value}
                className={`min-h-11 rounded-lg border px-3 text-left text-sm ${
                  settings.voice === voice.value
                    ? 'border-iron bg-iron text-chalk'
                    : 'border-line bg-paper hover:bg-chalk'
                }`}
              >
                {voice.label}
              </button>
            ))}
          </div>
        </fieldset>

        <Field label="Coach name">
          <input
            className={inputClass}
            value={settings.coachName}
            onChange={(event) => update({ coachName: event.target.value })}
          />
        </Field>

        <Field label="Prompt size" hint="Compact fits smaller context windows.">
          <div className="grid grid-cols-2 gap-2">
            {(['full', 'compact'] as const).map((variant) => (
              <button
                key={variant}
                type="button"
                onClick={() => update({ promptVariant: variant })}
                aria-pressed={settings.promptVariant === variant}
                className={`min-h-11 rounded-lg border text-sm font-medium ${
                  settings.promptVariant === variant
                    ? 'border-iron bg-iron text-chalk'
                    : 'border-line bg-paper hover:bg-chalk'
                }`}
              >
                {variant}
              </button>
            ))}
          </div>
        </Field>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Rest timer</legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.restTimer.enabled}
              onChange={(event) =>
                update({ restTimer: { ...settings.restTimer, enabled: event.target.checked } })
              }
              className="h-4 w-4"
            />
            Show a rest timer between sets
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.restTimer.autoStart}
              onChange={(event) =>
                update({ restTimer: { ...settings.restTimer, autoStart: event.target.checked } })
              }
              className="h-4 w-4"
            />
            Start it automatically when a set is logged
          </label>
        </fieldset>
      </Card>

      <Card className="space-y-3">
        <Eyebrow>Your data</Eyebrow>
        <p className="text-sm text-steel">
          Everything is stored in this browser on this device. There is no account, no tracking and
          no analytics. Export a backup any time.
        </p>
        <Link
          to="/export"
          className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-chalk"
        >
          Export and import
        </Link>
      </Card>

      <Card className="space-y-3">
        <Eyebrow>Danger zone</Eyebrow>
        {!confirmWipe ? (
          <Button variant="danger" onClick={() => setConfirmWipe(true)}>
            Delete all data on this device
          </Button>
        ) : (
          <div className="space-y-3">
            <Banner tone="caution" title="This cannot be undone">
              <p>
                This deletes your profile, programs, logs and chat history from this browser. Export
                a backup first if you want to keep them.
              </p>
            </Banner>
            <div className="flex gap-2">
              <Button
                variant="danger"
                disabled={wiping}
                onClick={async () => {
                  setWiping(true);
                  await wipeAllData();
                  window.location.hash = '#/today';
                  window.location.reload();
                }}
              >
                {wiping ? 'Deleting…' : 'Yes, delete everything'}
              </Button>
              <Button variant="secondary" onClick={() => setConfirmWipe(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <Eyebrow>About</Eyebrow>
        <p className="text-sm text-steel">
          Open Fitness Coach is free and MIT licensed. The coaching method is in the{' '}
          <code className="num text-xs">knowledge/</code> folder of the repository, and the rules
          engine follows it without needing an AI model.
        </p>
        <Disclaimer />
      </Card>
    </div>
  );
}
