import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

/**
 * Hash routing, so the app works from a static host (including a GitHub Pages
 * subpath) without any server-side rewrite rules.
 */

export interface Route {
  path: string;
  segments: string[];
  query: URLSearchParams;
}

interface RouterValue {
  route: Route;
  navigate: (to: string) => void;
}

const RouterContext = createContext<RouterValue | undefined>(undefined);

function parse(hash: string): Route {
  const withoutHash = hash.replace(/^#/, '') || '/today';
  const [pathPart = '/today', queryPart] = withoutHash.split('?');
  return {
    path: pathPart,
    segments: pathPart.split('/').filter(Boolean),
    query: new URLSearchParams(queryPart ?? ''),
  };
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [hash, setHash] = useState(() => window.location.hash || '#/today');

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash || '#/today');
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const value = useMemo<RouterValue>(
    () => ({
      route: parse(hash),
      navigate: (to: string) => {
        window.location.hash = to.startsWith('#') ? to : `#${to}`;
      },
    }),
    [hash],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const value = useContext(RouterContext);
  if (!value) throw new Error('useRouter must be used inside RouterProvider');
  return value;
}

export function Link({
  to,
  children,
  className,
}: {
  to: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a href={to.startsWith('#') ? to : `#${to}`} className={className}>
      {children}
    </a>
  );
}
