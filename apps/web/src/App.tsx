import { useEffect } from 'react';
import { Layout } from './components/Layout';
import { Onboarding } from './features/onboarding/Onboarding';
import { HistoryScreen } from './features/history/HistoryScreen';
import { WorkoutDetail } from './features/history/WorkoutDetail';
import { ExportsScreen } from './features/exports/ExportsScreen';
import { Placeholder } from './features/placeholder/Placeholder';
import { ProgressScreen } from './features/progress/ProgressScreen';
import { GeneratorScreen } from './features/program/GeneratorScreen';
import { ProgramScreen } from './features/program/ProgramScreen';
import { ProgramView } from './features/program/ProgramView';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { Today } from './features/today/Today';
import { WorkoutScreen } from './features/workout/WorkoutScreen';
import { useProfile, useSettings } from './lib/hooks';
import { ensureSettings } from './lib/repo';
import { useRouter, type Route } from './lib/router';

function Screen({ route }: { route: Route }) {
  switch (route.segments[0]) {
    case 'today':
      return <Today />;
    case 'settings':
      return <SettingsScreen />;
    case 'program':
      if (route.segments[1] === 'generate') return <GeneratorScreen />;
      if (route.segments[1]) return <ProgramView programId={route.segments[1]} />;
      return <ProgramScreen />;
    case 'history':
      if (route.segments[1]) return <WorkoutDetail logId={route.segments[1]} />;
      return <HistoryScreen />;
    case 'progress':
      return <ProgressScreen />;
    case 'coach':
      return <Placeholder name="Coach" />;
    case 'export':
      return <ExportsScreen />;
    case 'workout':
      return route.segments[1] ? <WorkoutScreen logId={route.segments[1]} /> : <Today />;
    default:
      return <Today />;
  }
}

export default function App() {
  const { route } = useRouter();
  const settings = useSettings();
  const profile = useProfile();

  useEffect(() => {
    void ensureSettings();
  }, []);

  if (!settings || profile === undefined) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <p className="text-sm text-steel">Loading…</p>
      </div>
    );
  }

  if (profile === null || !profile.onboarding.completed) {
    return <Onboarding settings={settings} existing={profile} />;
  }

  return (
    <Layout>
      <Screen route={route} />
    </Layout>
  );
}
