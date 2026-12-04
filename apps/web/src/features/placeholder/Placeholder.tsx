import { Link } from '../../lib/router';
import { EmptyState } from '../../components/ui';

export function Placeholder({ name }: { name: string }) {
  return (
    <EmptyState
      title={`${name} is not built yet`}
      description="This screen arrives in a later pull request. Everything else in the app works."
      action={
        <Link
          to="/today"
          className="inline-flex min-h-11 items-center rounded-lg bg-iron px-4 text-sm font-medium text-chalk"
        >
          Back to Today
        </Link>
      }
    />
  );
}
