import type { ReactNode } from 'react';
import { Link, useRouter } from '../lib/router';

const TABS = [
  { to: '/today', label: 'Today', match: 'today' },
  { to: '/program', label: 'Program', match: 'program' },
  { to: '/history', label: 'History', match: 'history' },
  { to: '/progress', label: 'Progress', match: 'progress' },
  { to: '/coach', label: 'Coach', match: 'coach' },
];

function TabLink({ to, label, match }: { to: string; label: string; match: string }) {
  const { route } = useRouter();
  const active = route.segments[0] === match;
  return (
    <Link
      to={to}
      className={`flex min-h-11 items-center justify-center rounded-lg px-3 text-sm transition-colors md:justify-start ${
        active ? 'bg-iron text-chalk' : 'text-steel hover:bg-chalk hover:text-iron'
      }`}
      aria-current={active ? 'page' : undefined}
    >
      {label}
    </Link>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[14rem_1fr]">
      <aside className="hidden border-r border-line bg-paper md:block">
        <div className="sticky top-0 flex h-dvh flex-col justify-between p-4">
          <div>
            <Link to="/today" className="text-sm font-semibold tracking-tight">
              Open Fitness Coach
            </Link>
            <nav className="mt-6 space-y-1">
              {TABS.map((tab) => (
                <TabLink key={tab.to} {...tab} />
              ))}
            </nav>
          </div>
          <div className="space-y-2">
            <TabLink to="/settings" label="Settings" match="settings" />
            <p className="px-3 text-xs text-steel">Local-first. Your data stays on this device.</p>
          </div>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-20 border-b border-line bg-chalk/95 backdrop-blur md:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Link to="/today" className="text-sm font-semibold tracking-tight">
              Open Fitness Coach
            </Link>
            <Link to="/settings" className="text-sm text-steel">
              Settings
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5 pb-24 md:pb-10">{children}</main>
      </div>

      <nav className="fixed bottom-0 left-0 right-0 z-20 grid grid-cols-5 border-t border-line bg-paper md:hidden">
        {TABS.map((tab) => (
          <TabLink key={tab.to} {...tab} />
        ))}
      </nav>
    </div>
  );
}
