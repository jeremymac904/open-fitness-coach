import {
  EXERCISES_BY_PATTERN,
  findExercise,
  type Exercise,
  type LoadSuggestion,
  type PlannedExercise,
  type SetLog,
  type WeightUnit,
} from '@ofc/core';
import { useState } from 'react';
import { Button, Card, inputClass } from '../../components/ui';
import { formatEffortTarget, formatRepTarget, formatRest } from '../../lib/program';
import { SetRow } from './SetRow';

const ACTION_WORDS: Record<LoadSuggestion['action'], string> = {
  calibrate: 'Find your working weight',
  hold_add_reps: 'Same weight, add reps',
  add_load: 'Add weight',
  reduce_load: 'Reduce the weight',
  hold_effort: 'Keep the weight, stop at the target RIR',
  deload: 'Deload week',
  restart_after_layoff: 'Restart lighter',
  substitute_for_pain: 'Swap this movement',
};

export function ExerciseCard({
  planned,
  exercise,
  sets,
  unit,
  suggestion,
  lastPerformance,
  onChangeSet,
  onDeleteSet,
  onToggleComplete,
  onAddSet,
  onAddWarmups,
  onSwap,
}: {
  planned: PlannedExercise;
  exercise: Exercise;
  sets: SetLog[];
  unit: WeightUnit;
  suggestion?: LoadSuggestion;
  lastPerformance?: { date: string; sets: { load: number; reps: number }[] };
  onChangeSet: (setId: string, patch: Partial<SetLog>) => void;
  onDeleteSet: (setId: string) => void;
  onToggleComplete: (set: SetLog) => void;
  onAddSet: (type: 'warmup' | 'working') => void;
  onAddWarmups: () => void;
  onSwap: (exerciseId: string) => void;
}) {
  const [showWhy, setShowWhy] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const options = EXERCISES_BY_PATTERN.get(exercise.pattern) ?? [];

  return (
    <Card className="space-y-3">
      <header className="space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-semibold">{exercise.name}</h2>
          <button
            type="button"
            onClick={() => setSwapping(!swapping)}
            className="shrink-0 text-xs text-steel underline"
          >
            {swapping ? 'Close' : 'Swap'}
          </button>
        </div>
        <p className="num text-xs text-steel">
          {planned.workingSets} × {formatRepTarget(planned.repMin, planned.repMax, planned.isTimed)}{' '}
          @ {formatEffortTarget(planned.effortTarget)} · rest {formatRest(planned.restSec)}
        </p>
        {planned.cues[0] ? <p className="text-xs text-steel">Cue: {planned.cues[0]}</p> : null}
        {planned.notes ? <p className="text-xs text-steel">{planned.notes}</p> : null}
        {lastPerformance ? (
          <p className="num text-xs text-steel">
            Last ({lastPerformance.date}):{' '}
            {lastPerformance.sets.map((set) => `${set.load}×${set.reps}`).join(', ')} {unit}
          </p>
        ) : null}
      </header>

      {suggestion ? (
        <div className="rounded-lg border border-line bg-chalk p-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm font-medium">{ACTION_WORDS[suggestion.action]}</p>
            {suggestion.recommendedLoad !== undefined ? (
              <p className="num text-sm font-semibold">
                {suggestion.recommendedLoad} {unit}
              </p>
            ) : null}
          </div>
          <p className="num mt-0.5 text-xs text-steel">
            Target {suggestion.sets} ×{' '}
            {formatRepTarget(suggestion.repTarget.min, suggestion.repTarget.max)} @{' '}
            {formatEffortTarget(suggestion.effortTarget)}
          </p>
          <button
            type="button"
            onClick={() => setShowWhy(!showWhy)}
            className="mt-1 text-xs text-steel underline"
          >
            {showWhy ? 'Hide why' : 'Why?'}
          </button>
          {showWhy ? (
            <ul className="mt-2 space-y-1 text-xs text-steel">
              {suggestion.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {swapping ? (
        <div className="space-y-2 rounded-lg border border-line p-3">
          <label className="block space-y-1">
            <span className="block text-xs text-steel">Swap to a like-for-like movement</span>
            <select
              className={inputClass}
              value={exercise.id}
              onChange={(event) => {
                onSwap(event.target.value);
                setSwapping(false);
              }}
            >
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-steel">
            The swap is recorded as a variation so progress comparisons stay honest.
          </p>
        </div>
      ) : null}

      <div className="space-y-2">
        {sets.length === 0 ? (
          <p className="text-xs text-steel">No sets yet.</p>
        ) : (
          sets.map((set) => (
            <SetRow
              key={set.id}
              set={set}
              unit={unit}
              onChange={(patch) => onChangeSet(set.id, patch)}
              onDelete={() => onDeleteSet(set.id)}
              onToggleComplete={() => onToggleComplete(set)}
            />
          ))
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => onAddSet('working')}>
          Add working set
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onAddWarmups}
          disabled={!suggestion || suggestion.warmup.length === 0}
        >
          Add warm-up sets
        </Button>
      </div>

      {planned.substitutions.length > 0 ? (
        <p className="text-xs text-steel">
          Like-for-like swaps:{' '}
          {planned.substitutions
            .map((id) => findExercise(id)?.name ?? id)
            .slice(0, 3)
            .join(', ')}
        </p>
      ) : null}
    </Card>
  );
}
