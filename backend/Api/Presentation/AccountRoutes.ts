import { Router } from 'express';
import { z } from 'zod';
import type { AccountService } from '../BusinessLogic/AccountService.js';
import type { WaiverService } from '../BusinessLogic/WaiverService.js';
import type { SsoClient } from '../../Sso/SsoClient.js';
import { clearSessionCookie, readSessionToken, setSessionCookie } from './cookies.js';
import { limitByAddress, limitByEmail } from './requestGuards.js';
import { requireAccount } from './requireAccount.js';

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
/** Saved as 403-555-0123, or as +442071234567 for a number outside Canada and the US. */
const phone = z
  .string()
  .transform((text) => text.replace(/[\s().-]/g, '').replace(/^\+?1(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^(\d{10}|\+[2-9]\d{7,14})$/))
  .transform((number) => number.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3'));

const detailsBody = z.object({
  fullName,
  dateOfBirth: z.iso.date().refine((date) => date >= '1900-01-01' && new Date(date) < new Date()),
  sex: z.enum(['female', 'male', 'x']),
  street: z.string().trim().min(1).max(200),
  city: z.string().trim().min(1).max(100),
  province: z.enum(['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT']),
  // With or without the space, in any case. Saved as T2X 1Y4.
  postalCode: z
    .string()
    .transform((text) => text.replace(/[\s-]/g, '').toUpperCase())
    .pipe(z.string().regex(/^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]\d[ABCEGHJ-NPRSTV-Z]\d$/))
    .transform((code) => `${code.slice(0, 3)} ${code.slice(3)}`),
  emergencyName: fullName,
  emergencyPhone: phone,
  // Only minors need a guardian, which AccountService checks.
  guardianName: fullName.nullable().default(null),
  guardianPhone: phone.nullable().default(null),
});
const waiverBody = z.object({
  version: z.string().max(40),
  values: z.record(z.string().max(40), z.string()),
  isAgreed: z.literal(true),
});
const confirmEmailBody = z.object({ token });

/** Mounted at /api/account. */
export function accountRoutes(
  accounts: AccountService,
  waivers: WaiverService,
  sso: SsoClient,
): Router {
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
        details: account.details,
        hasDetails: account.hasDetails,
        hasSignedWaiver: account.hasSignedWaiver,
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

  router.post('/details', async (req, res) => {
    const actor = await requireAccount(accounts, req);
    await accounts.saveDetails(actor, detailsBody.parse(req.body));
    res.status(204).end();
  });

  router.get('/waiver', async (req, res) => {
    res.json(await waivers.show(await requireAccount(accounts, req)));
  });

  router.post('/waiver', async (req, res) => {
    const actor = await requireAccount(accounts, req);
    await waivers.sign(actor, waiverBody.parse(req.body));
    res.status(204).end();
  });

  router.post('/invites', async (req, res) => {
    const actor = await requireAccount(accounts, req);
    await accounts.invite(actor, inviteBody.parse(req.body));
    res.status(204).end();
  });

  return router;
}
