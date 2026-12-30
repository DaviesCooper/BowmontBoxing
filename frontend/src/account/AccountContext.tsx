import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { fetchSession, type SessionInfo } from './accountApi';

interface AccountState {
  /** "unavailable" when there is no backend, as on the static version of the site. */
  status: 'loading' | 'ready' | 'unavailable';
  session: SessionInfo;
  /** Ask the server again who is signed in. */
  refresh: () => Promise<void>;
}

const NOBODY: SessionInfo = { account: null, ssoProviders: [] };

const AccountContext = createContext<AccountState | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AccountState['status']>('loading');
  const [session, setSession] = useState(NOBODY);

  const refresh = useCallback(async () => {
    try {
      setSession(await fetchSession());
      setStatus('ready');
    } catch {
      setSession(NOBODY);
      setStatus('unavailable');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ status, session, refresh }), [status, session, refresh]);
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountState {
  const state = useContext(AccountContext);
  if (!state) throw new Error('useAccount needs an AccountProvider above it');
  return state;
}
