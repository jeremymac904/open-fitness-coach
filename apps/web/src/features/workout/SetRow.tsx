import type { SetLog, WeightUnit } from '@ofc/core';
import { useState } from 'react';
import { Button, NumberStepper, RirPips, inputClass } from '../../components/ui';

export function SetRow({
  set,
  unit,
  onChange,
  onDelete,
  onToggleComplete,
}: {
  set: SetLog;
  unit: WeightUnit;
  onChange: (patch: Partial<SetLog>) => void;
  onDelete: () => void;
  onToggleComplete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const warmup = set.type === 'warmup';

  return (
    <div
      className={`rounded-lg border p-3 ${set.completed ? 'border-iron/30 bg-chalk/60' : 'border-line'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChange({ type: warmup ? 'working' : 'warmup' })}
          className="num min-h-9 rounded-lg border border-line px-2 text-xs font-medium"
          aria-label={warmup ? 'Switch to a working set' : 'Switch to a warm-up set'}
        >
          {warmup ? 'W' : `Set ${set.setIndex}`}
        </button>
        <span className="text-xs text-steel">
          {warmup ? 'Warm-up (not counted)' : 'Working set'}
        </span>
        <button
          type="button"
          onClick={onDelete}
          aria-label="Remove this set"
          className="min-h-9 min-w-9 rounded-lg text-sm text-steel hover:bg-chalk"
        >
          &times;
        </button>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <NumberStepper
          label="Load"
          value={set.load}
          onChange={(value) => onChange({ load: value })}
          step={unit === 'kg' ? 1 : 2.5}
          unit={unit}
        />
        <NumberStepper
          label={set.reps === 0 && !set.completed ? 'Reps' : 'Reps'}
          value={set.reps}
          onChange={(value) => onChange({ reps: Math.round(value) })}
          step={1}
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-xs text-steel">RIR</span>
        <RirPips value={set.rir} onChange={(value) => onChange({ rir: value, rpe: undefined })} />
      </div>

      <div className="mt-3 flex gap-2">
        <Button
          variant={set.completed ? 'secondary' : 'primary'}
          className="flex-1"
          onClick={onToggleComplete}
        >
          {set.completed ? 'Logged' : 'Log set'}
        </Button>
        <Button variant="ghost" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Less' : 'More'}
        </Button>
      </div>

      {expanded ? (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <NumberStepper
            label="Pain 0-10"
            value={set.pain0to10 ?? 0}
            onChange={(value) =>
              onChange({ pain0to10: value === 0 ? undefined : Math.round(value) })
            }
            step={1}
            max={10}
          />
          <label className="block space-y-1">
            <span className="block text-xs text-steel">Notes</span>
            <input
              className={inputClass}
              value={set.notes ?? ''}
              onChange={(event) => onChange({ notes: event.target.value || undefined })}
              placeholder="Cue that worked, grip, seat height…"
            />
          </label>
          <label className="block space-y-1">
            <span className="block text-xs text-steel">Variation</span>
            <input
              className={inputClass}
              value={set.variationNote ?? ''}
              onChange={(event) => onChange({ variationNote: event.target.value || undefined })}
              placeholder="Per hand, neutral grip, machine instead of dumbbell…"
            />
          </label>
        </div>
      ) : null}
    </div>
  );
}
