import { parseCookie } from 'cookie';
import { type Request, type Response, Router } from 'express';
import type { SsoProvider } from '../../Database/Tables/AccountTables.js';
import type { SsoChecks, SsoClient } from '../../Sso/SsoClient.js';
import { log } from '../../Utils/loggingHelpers.js';
import type { AccountService } from '../BusinessLogic/AccountService.js';
import { ServiceError } from '../BusinessLogic/ServiceError.js';
import { COOKIE_OPTIONS, readCookie, readSessionToken, setSessionCookie } from './cookies.js';

const FLOW_COOKIE = 'ssoFlow';
const FLOW_COOKIE_OPTIONS = { ...COOKIE_OPTIONS, path: '/api/auth/sso' };
const FLOW_MINUTES = 10;

interface Flow {
  provider: SsoProvider;
  checks: SsoChecks;
  /** True to add the login to the signed-in account, false to sign in with it. */
  isConnecting: boolean;
}

function readFlow(req: Request): Flow | null {
  try {
    return JSON.parse(readCookie(req, FLOW_COOKIE) ?? 'null');
  } catch {
    return null;
  }
}

/**
 * Mounted at /api/auth/sso. The browser visits these pages itself, so each one
 * ends in a redirect to the site, with any problem in the query string.
 */
export function ssoRoutes(accounts: AccountService, sso: SsoClient): Router {
  const router = Router();

  function redirectWithProblem(res: Response, page: string, error: unknown): void {
    const problem = error instanceof ServiceError ? error.code : 'ssoFailed';
    if (error instanceof ServiceError) log.warn('SSO refused', { reason: problem });
    else log.error('SSO failed', { error });
    res.redirect(`${page}?problem=${problem}`);
  }

  router.param('provider', (_req, _res, next, provider) => {
    next(sso.providers.includes(provider) ? undefined : 'route');
  });

  router.get('/:provider/start', async (req, res) => {
    const provider = req.params.provider as SsoProvider;
    const isConnecting = req.query.connect === '1';
    try {
      const { url, checks } = await sso.start(provider);
      const flow: Flow = { provider, checks, isConnecting };
      res.cookie(FLOW_COOKIE, JSON.stringify(flow), {
        ...FLOW_COOKIE_OPTIONS,
        maxAge: FLOW_MINUTES * 60_000,
      });
      log.info('SSO started', { provider, host: req.host, isConnecting });
      res.redirect(url);
    } catch (error) {
      redirectWithProblem(res, isConnecting ? '/account' : '/login', error);
    }
  });

  router.get('/:provider/callback', async (req, res) => {
    const provider = req.params.provider as SsoProvider;
    const flow = readFlow(req);
    res.clearCookie(FLOW_COOKIE, FLOW_COOKIE_OPTIONS);
    const page = flow?.isConnecting ? '/account' : '/login';

    // The person pressed Cancel on the provider's page.
    if (req.query.error === 'access_denied') {
      log.info('SSO cancelled', { provider });
      return res.redirect(page);
    }

    try {
      // Too slow, a reloaded page, or a sign-in that this browser never started.
      if (flow?.provider !== provider) {
        log.warn('SSO callback does not match a sign-in', {
          provider,
          startedWith: flow?.provider ?? 'unknown',
          host: req.host,
          // Names only. Without ssoFlow, the browser lost it or started at another address.
          cookies: Object.keys(parseCookie(req.headers.cookie ?? '')),
        });
        throw new ServiceError('ssoExpired');
      }
      const query = new URL(req.originalUrl, 'http://localhost').search;
      const identity = await sso.finish(provider, query, flow.checks);

      if (flow.isConnecting) {
        const account = await accounts.findSignedIn(readSessionToken(req));
        if (!account) throw new ServiceError('notSignedIn');
        await accounts.connectSso(account, identity);
        return res.redirect('/account');
      }

      const session = await accounts.signInWithSso(identity);
      if (!session) return res.redirect('/login?notice=confirmEmail');
      setSessionCookie(res, session);
      res.redirect('/account');
    } catch (error) {
      redirectWithProblem(res, page, error);
    }
  });

  return router;
}
