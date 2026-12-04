import { useEffect, useState } from 'react';
import { Button } from '../../components/ui';
import { useAppStore } from '../../state/store';

export function RestTimer() {
  const restEndsAt = useAppStore((state) => state.restEndsAt);
  const restTotalSec = useAppStore((state) => state.restTotalSec);
  const clearRest = useAppStore((state) => state.clearRest);
  const startRest = useAppStore((state) => state.startRest);
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!restEndsAt) {
      setRemaining(0);
      return;
    }
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) clearRest();
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [restEndsAt, clearRest]);

  if (!restEndsAt || remaining <= 0) return null;

  const total = restTotalSec ?? remaining;
  const progress = Math.min(100, Math.max(0, ((total - remaining) / total) * 100));
  const minutes = Math.floor(remaining / 60);
  const seconds = String(remaining % 60).padStart(2, '0');

  return (
    <div className="fixed bottom-16 left-0 right-0 z-30 border-t border-line bg-paper px-4 py-2 shadow-sm md:bottom-0">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <div className="flex-1">
          <p className="num text-sm font-medium">
            Rest {minutes}:{seconds}
          </p>
          <div className="mt-1 h-1 w-full rounded-full bg-line">
            <div
              className="h-1 rounded-full bg-rest transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={() => startRest(remaining + 30)}>
          +30 s
        </Button>
        <Button variant="secondary" size="sm" onClick={clearRest}>
          Skip
        </Button>
      </div>
    </div>
  );
}
