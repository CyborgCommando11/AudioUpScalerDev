import { useState, useEffect, useCallback } from 'react';

export interface Route {
  page: string;
  params: Record<string, string>;
}

function parseHash(): Route {
  const hash = window.location.hash.replace('#', '') || '/';
  const parts = hash.split('/').filter(Boolean);

  if (parts.length === 0) return { page: 'home', params: {} };

  switch (parts[0]) {
    case 'generate': return { page: 'generate', params: {} };
    case 'play': return { page: 'play', params: { id: parts[1] || '' } };
    case 'gallery': return { page: 'gallery', params: {} };
    case 'lab': return { page: 'lab', params: {} };
    default: return { page: 'home', params: {} };
  }
}

export function useRouter(): [Route, (path: string) => void] {
  const [route, setRoute] = useState<Route>(parseHash);

  useEffect(() => {
    const handleHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = useCallback((path: string) => {
    window.location.hash = path;
  }, []);

  return [route, navigate];
}
