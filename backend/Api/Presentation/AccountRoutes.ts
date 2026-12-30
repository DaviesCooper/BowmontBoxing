import { type Request, Router } from 'express';
import { z } from 'zod';
import type { Account, AccountService } from '../BusinessLogic/AccountService.js';
import { ServiceError } from '../BusinessLogic/ServiceError.js';
import type { SsoClient } from '../../Sso/SsoClient.js';
import { clearSessionCookie, readSessionToken, setSessionCookie } from './cookies.js';
import { limitByAddress, limitByEmail } from './requestGuards.js';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const fullName = z.string().trim().min(1).max(100);
const token = z.string().min(1).max(100);

const emailBody = z.object({ email });
const inviteBody = z.object({ email, fullName });
const signInBody = z.object({ email, password: z.string().min(1).max(128) });
const setPasswordBody = z.object({
  token,
  password: z.string().min(12).max(128),
  fullName: fullName.optional(),
});
const staffBody = z.object({ accountId: z.int(), isStaff: z.boolean() });
const confirmEmailBody = z.object({ token });

async function requireAccount(accounts: AccountService, req: Request): Promise<Account> {
  const account = await accounts.findSignedIn(readSessionToken(req));
  if (!account) throw new ServiceError('notSignedIn');
  return account;
}

/** Mounted at /api/account. */
export function accountRoutes(accounts: AccountService, sso: SsoClient): Router {
  const router = Router();

  // A club night can put many people behind one address, so the per-address limits are loose.
  const emailLimits = [
    limitByAddress({ count: 30, minutes: 60 }),
    limitByEmail({ count: 5, minutes: 60 }),
  ];
  const signInLimits = [
    limitByAddress({ count: 30, minutes: 15, failuresOnly: true }),
    limitByEmail({ count: 10, minutes: 15, failuresOnly: true }),
  ];
  const linkLimit = limitByAddress({ count: 30, minutes: 15 });

  /** Who is signed in, if anyone, and which SSO buttons to show. */
  router.get('/session', async (req, res) => {
    const account = await accounts.findSignedIn(readSessionToken(req));
    res.json({
      account: account && {
        email: account.email,
        fullName: account.fullName,
        role: account.role,
        hasPassword: account.hasPassword,
        ssoProviders: account.ssoProviders,
      },
      ssoProviders: sso.providers,
    });
  });

  router.post('/sign-up', ...emailLimits, async (req, res) => {
    await accounts.signUp(emailBody.parse(req.body).email);
    res.status(204).end();
  });

  router.post('/sign-in', ...signInLimits, async (req, res) => {
    const body = signInBody.parse(req.body);
    setSessionCookie(res, await accounts.signIn(body.email, body.password));
    res.status(204).end();
  });

  router.post('/sign-out', async (req, res) => {
    const sessionToken = readSessionToken(req);
    if (sessionToken) await accounts.signOut(sessionToken);
    clearSessionCookie(res);
    res.status(204).end();
  });

  router.post('/password-reset', ...emailLimits, async (req, res) => {
    await accounts.requestPasswordReset(emailBody.parse(req.body).email);
    res.status(204).end();
  });

  router.post('/password', linkLimit, async (req, res) => {
    setSessionCookie(res, await accounts.setPassword(setPasswordBody.parse(req.body)));
    res.status(204).end();
  });

  router.post('/confirm-email', linkLimit, async (req, res) => {
    await accounts.confirmEmail(confirmEmailBody.parse(req.body).token);
    res.status(204).end();
  });

  router.post('/invites', async (req, res) => {
    const actor = await requireAccount(accounts, req);
    await accounts.invite(actor, inviteBody.parse(req.body));
    res.status(204).end();
  });

  router.get('/list', async (req, res) => {
    res.json(await accounts.list(await requireAccount(accounts, req)));
  });

  router.post('/staff', async (req, res) => {
    const actor = await requireAccount(accounts, req);
    const { accountId, isStaff } = staffBody.parse(req.body);
    await accounts.setStaff(actor, accountId, isStaff);
    res.status(204).end();
  });

  return router;
}
