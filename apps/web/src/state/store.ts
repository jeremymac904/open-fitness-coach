import { create } from 'zustand';

/** Transient UI state: the workout in progress and the rest timer. */
interface AppState {
  activeWorkoutLogId?: string;
  restEndsAt?: number;
  restTotalSec?: number;
  setActiveWorkout: (logId?: string) => void;
  startRest: (seconds: number) => void;
  clearRest: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeWorkoutLogId: undefined,
  restEndsAt: undefined,
  restTotalSec: undefined,
  setActiveWorkout: (logId) => set({ activeWorkoutLogId: logId }),
  startRest: (seconds) => set({ restEndsAt: Date.now() + seconds * 1000, restTotalSec: seconds }),
  clearRest: () => set({ restEndsAt: undefined, restTotalSec: undefined }),
}));
