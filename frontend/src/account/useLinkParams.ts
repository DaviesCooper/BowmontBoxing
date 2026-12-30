import { useEffect, useState } from 'react';

/**
 * The values from an emailed link. They are taken out of the address bar once
 * read, so the secret does not stay in the browser's history.
 */
export function useLinkParams(): URLSearchParams {
  const [params] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  useEffect(() => {
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);
  return params;
}
