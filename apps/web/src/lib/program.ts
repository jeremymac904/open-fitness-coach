import type { Program, Session } from '@ofc/core';

/** The next session in the rotation, based on how many sessions are already logged. */
export function nextSession(program: Program, completedCount: number): Session | undefined {
  if (program.rotation.length === 0) return program.sessions[0];
  const name = program.rotation[completedCount % program.rotation.length];
  return program.sessions.find((session) => session.name === name) ?? program.sessions[0];
}

export function sessionByName(program: Program, name: string): Session | undefined {
  return program.sessions.find((session) => session.name === name);
}

export function formatRepTarget(repMin: number, repMax: number, isTimed?: boolean): string {
  const range = repMin === repMax ? String(repMin) : `${repMin}-${repMax}`;
  return isTimed ? `${range} s` : range;
}

export function formatEffortTarget(effort: { type: 'RIR' | 'RPE'; value: number }): string {
  return effort.type === 'RIR' ? `${effort.value} RIR` : `RPE ${effort.value}`;
}

export function formatRest(restSec: number): string {
  if (restSec >= 120) {
    const minutes = restSec / 60;
    return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)} min`;
  }
  return `${restSec} s`;
}
