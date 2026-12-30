/**
 * Accounts, from HTTP down to a real SQL Server. Needs the local database:
 * `docker compose up -d db-init`, then `npm run db:migrate`.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { after, before, mock, test } from 'node:test';
import { Like } from 'typeorm';
import { createApi } from '../Api/Api.js';
import { ApiConfig } from '../Configuration/ApiConfig.js';
import { SqlServerClient } from '../Database/SqlServerClient.js';
import { type AccountRole, AccountTable, type SsoProvider } from '../Database/Tables/AccountTables.js';
import type { Email } from '../Email/EmailClient.js';
import { SsoClient, type SsoIdentity } from '../Sso/SsoClient.js';

const PASSWORD = 'correct horse battery';
const DOMAIN = `${randomUUID()}.test`;
const CLUB_EMAIL_SUFFIX = `-${randomUUID().slice(0, 8)}@bowmontboxing.org`;

const database = new SqlServerClient();
const inbox: Email[] = [];
const logLines: string[] = [];
mock.method(console, 'log', (line: string) => void logLines.push(line));
let nextIdentity: SsoIdentity;

/** Stands in for Google and Microsoft: every sign-in succeeds as `nextIdentity`. */
class FakeSsoClient extends SsoClient {
  constructor() {
    const settings = { issuer: 'https://sso.test', clientId: 'id', clientSecret: 'secret' };
    super({ google: settings, microsoft: settings });
  }
  override async start() {
    return { url: 'https://sso.test/', checks: { state: 's', nonce: 'n', codeVerifier: 'v' } };
  }
  override async finish() {
    return nextIdentity;
  }
}

const app = createApi(database, { send: async (email) => void inbox.push(email) }, new FakeSsoClient());
let baseUrl: string;
let server: ReturnType<typeof app.listen>;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.close();
  await database.transaction((manager) =>
    manager.delete(AccountTable, [
      { email: Like(`%@${DOMAIN}`) },
      { email: Like(`%${CLUB_EMAIL_SUFFIX}`) },
    ]),
  );
  await database.close();
});

/** One person's browser: it keeps its cookies. */
class Browser {
  private readonly cookies = new Map<string, string>();

  async request(path: string, body?: unknown, headers: Record<string, string> = {}) {
    const response = await fetch(`${baseUrl}/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      redirect: 'manual',
      headers: {
        cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; '),
        'content-type': 'application/json',
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(cookie)!;
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }
    return response;
  }

  async post(path: string, body: unknown = {}) {
    const response = await this.request(path, body);
    const text = await response.text();
    return { status: response.status, error: text ? JSON.parse(text).error : undefined };
  }

  async account() {
    return ((await (await this.request('/account/session')).json()) as any).account;
  }

  /** Go through an SSO sign-in and give the page it ends on. */
  async sso(identity: Partial<SsoIdentity> & { email: string | null }, connect = false) {
    const provider: SsoProvider = identity.provider ?? 'google';
    nextIdentity = {
      provider,
      subject: randomUUID(),
      isEmailVerified: provider === 'google',
      fullName: 'Sso Person',
      ...identity,
    };
    await this.request(`/auth/sso/${provider}/start${connect ? '?connect=1' : ''}`);
    const response = await this.request(`/auth/sso/${provider}/callback?code=c&state=s`);
    return response.headers.get('location');
  }
}

const newEmail = () => `${randomUUID()}@${DOMAIN}`;

/** The secret in the newest email to someone. */
function emailedToken(to: string): string {
  const email = inbox.findLast((item) => item.to === to);
  assert.ok(email, `no email to ${to}`);
  return /#token=([\w-]+)/.exec(email.text)![1];
}

async function signUp(email = newEmail()) {
  const browser = new Browser();
  assert.equal((await browser.post('/account/sign-up', { email })).status, 204);
  const setUp = { token: emailedToken(email), password: PASSWORD, fullName: 'Pat Member' };
  assert.equal((await browser.post('/account/password', setUp)).status, 204);
  return { browser, email };
}

test('sign up by email, sign out, and sign in again', async () => {
  const { browser, email } = await signUp();
  assert.deepEqual(await browser.account(), {
    email,
    fullName: 'Pat Member',
    role: 'member',
    hasPassword: true,
    ssoProviders: [],
  });
  await browser.post('/account/sign-out');
  assert.equal(await browser.account(), null);
  const login = { email: email.toUpperCase(), password: PASSWORD };
  assert.equal((await browser.post('/account/sign-in', login)).status, 204);
  assert.equal((await browser.account()).email, email);
});

test('signing out ends the session on the server, not only in the browser', async () => {
  const { browser } = await signUp();
  const copy = new Browser();
  Object.assign(copy, { cookies: new Map((browser as any).cookies) });
  assert.ok(await copy.account());
  await browser.post('/account/sign-out');
  assert.equal(await copy.account(), null);
});

test('a wrong password and an unknown email give the same answer', async () => {
  const { email } = await signUp();
  const browser = new Browser();
  const wrong = await browser.post('/account/sign-in', { email, password: 'not the password' });
  const unknown = await browser.post('/account/sign-in', { email: newEmail(), password: PASSWORD });
  assert.deepEqual(wrong, { status: 401, error: 'wrongLogin' });
  assert.deepEqual(unknown, wrong);
});

test('signing up with a taken email looks the same and changes nothing', async () => {
  const { email } = await signUp();
  const stranger = new Browser();
  assert.deepEqual(await stranger.post('/account/sign-up', { email }), {
    status: 204,
    error: undefined,
  });
  assert.match(inbox.findLast((item) => item.to === email)!.subject, /already have/);
  const signIn = await new Browser().post('/account/sign-in', { email, password: PASSWORD });
  assert.equal(signIn.status, 204);
});

test('an emailed link works once, and a new password signs out other browsers', async () => {
  const { browser, email } = await signUp();
  const other = new Browser();
  await other.post('/account/password-reset', { email });
  const reset = { token: emailedToken(email), password: 'a different password' };
  assert.equal((await other.post('/account/password', reset)).status, 204);
  assert.equal(await browser.account(), null);
  assert.deepEqual(await other.post('/account/password', reset), { status: 400, error: 'badLink' });
  const old = await browser.post('/account/sign-in', { email, password: PASSWORD });
  assert.equal(old.status, 401);
});

test('two uses of one link at the same moment: only one works', async () => {
  const email = newEmail();
  await new Browser().post('/account/sign-up', { email });
  const body = { token: emailedToken(email), password: PASSWORD, fullName: 'Pat' };
  const statuses = await Promise.all(
    [1, 2].map(async () => (await new Browser().post('/account/password', body)).status),
  );
  assert.equal(statuses.filter((status) => status === 204).length, 1);
});

test('a password reset for an unknown email sends nothing and says nothing', async () => {
  const email = newEmail();
  assert.equal((await new Browser().post('/account/password-reset', { email })).status, 204);
  assert.ok(!inbox.some((item) => item.to === email));
});

test('Google creates an account, then signs in to the same one', async () => {
  const identity = { email: newEmail(), subject: randomUUID() };
  const first = new Browser();
  assert.equal(await first.sso(identity), '/account');
  assert.deepEqual((await first.account()).ssoProviders, ['google']);
  const second = new Browser();
  assert.equal(await second.sso(identity), '/account');
  assert.equal((await second.account()).email, identity.email);
});

test('Google opens an existing account that has the same email', async () => {
  const { email } = await signUp();
  const browser = new Browser();
  assert.equal(await browser.sso({ email }), '/account');
  const account = await browser.account();
  assert.equal(account.fullName, 'Pat Member');
  assert.equal(account.hasPassword, true);
});

test('Microsoft cannot open an existing account by claiming its email', async () => {
  const { email } = await signUp();
  const attacker = new Browser();
  assert.equal(await attacker.sso({ provider: 'microsoft', email }), '/login?problem=ssoEmailInUse');
  assert.equal(await attacker.account(), null);
});

test('Microsoft creates an account only once the email is confirmed', async () => {
  const identity = { provider: 'microsoft' as const, email: newEmail(), subject: randomUUID() };
  const browser = new Browser();
  assert.equal(await browser.sso(identity), '/login?notice=confirmEmail');
  assert.equal(await browser.account(), null);
  assert.equal(await browser.sso(identity), '/login?notice=confirmEmail');
  const token = emailedToken(identity.email);
  assert.equal((await browser.post('/account/confirm-email', { token })).status, 204);
  assert.equal(await browser.sso(identity), '/account');
  assert.equal((await browser.account()).email, identity.email);
});

test('a stranger who claimed an email first is locked out when its owner arrives', async () => {
  for (const arrive of [
    (email: string) => signUp(email).then(({ browser }) => browser),
    async (email: string) => {
      const browser = new Browser();
      assert.equal(await browser.sso({ email }), '/account');
      return browser;
    },
  ]) {
    const claimed = { provider: 'microsoft' as const, email: newEmail(), subject: randomUUID() };
    const stranger = new Browser();
    await stranger.sso(claimed);
    const strangersLink = emailedToken(claimed.email);
    const owner = await arrive(claimed.email);
    assert.ok(!(await owner.account()).ssoProviders.includes('microsoft'));
    assert.equal(await stranger.sso(claimed), '/login?problem=ssoEmailInUse');
    const confirm = await stranger.post('/account/confirm-email', { token: strangersLink });
    assert.equal(confirm.error, 'badLink');
  }
});

test('a signed-in person can connect Microsoft, but not one that is already in use', async () => {
  const { browser, email } = await signUp();
  const identity = { provider: 'microsoft' as const, email: newEmail(), subject: randomUUID() };
  assert.equal(await browser.sso(identity, true), '/account');
  assert.deepEqual((await browser.account()).ssoProviders, ['microsoft']);
  const later = new Browser();
  assert.equal(await later.sso(identity), '/account');
  assert.equal((await later.account()).email, email);
  const other = await signUp();
  assert.equal(await other.browser.sso(identity, true), '/account?problem=ssoInUse');
});

test('SSO identities that differ only in case are different people', async () => {
  const subject = randomUUID();
  await new Browser().sso({ email: newEmail(), subject: `a${subject}` });
  const email = newEmail();
  const browser = new Browser();
  await browser.sso({ email, subject: `A${subject}` });
  assert.equal((await browser.account()).email, email);
});

test('an SSO callback that this browser did not start is refused', async () => {
  const response = await new Browser().request('/auth/sso/google/callback?code=c&state=s');
  assert.equal(response.headers.get('location'), '/login?problem=ssoExpired');
});

test('a page visit at another address goes to the site address, and the API does not', async () => {
  const page = await fetch(`${baseUrl}/login?a=1`, { redirect: 'manual' });
  assert.equal(page.status, 302);
  assert.equal(page.headers.get('location'), `${ApiConfig.ServerConfig.SITE_URL}/login?a=1`);
  assert.equal((await fetch(`${baseUrl}/api/health`, { redirect: 'manual' })).status, 200);
});

test('members cannot invite, staff and admins can, and an invite sets up a working account', async () => {
  const { browser, email: inviterEmail } = await signUp();
  const person = { email: newEmail(), fullName: 'Invited Person' };
  assert.equal((await new Browser().post('/account/invites', person)).status, 401);
  assert.equal((await browser.post('/account/invites', person)).status, 403);

  for (const role of ['staff', 'admin'] as const) {
    await database.transaction((manager) =>
      manager.update(AccountTable, { email: inviterEmail }, { role }),
    );
    assert.equal((await browser.account()).role, role);
    assert.equal((await browser.post('/account/invites', person)).status, 204);
  }
  const invited = new Browser();
  const setUp = { token: emailedToken(person.email), password: PASSWORD };
  assert.equal((await invited.post('/account/password', setUp)).status, 204);
  const account = await invited.account();
  assert.equal(account.fullName, 'Invited Person');
  assert.equal(account.role, 'member');
  assert.equal((await browser.post('/account/invites', person)).error, 'accountExists');
});

test('only admins see the accounts and choose who is staff', async () => {
  const admin = await signUp();
  const person = await signUp();
  const setRole = (email: string, role: AccountRole) =>
    database.transaction((manager) => manager.update(AccountTable, { email }, { role }));
  const list = async () =>
    (await (await admin.browser.request('/account/list')).json()) as (Partial<AccountTable> & { id: number })[];

  assert.equal((await new Browser().request('/account/list')).status, 401);
  for (const role of ['member', 'staff'] as const) {
    await setRole(admin.email, role);
    assert.equal((await admin.browser.request('/account/list')).status, 403);
    assert.equal((await admin.browser.post('/account/staff', { accountId: 1, isStaff: true })).status, 403);
  }

  await setRole(admin.email, 'admin');
  const unconfirmed = newEmail();
  await new Browser().post('/account/sign-up', { email: unconfirmed });
  const people = await list();
  assert.ok(!people.some((item) => item.email === unconfirmed));
  const row = people.find((item) => item.email === person.email)!;
  assert.deepEqual(row, { id: row.id, email: person.email, fullName: 'Pat Member', role: 'member' });

  for (const [isStaff, role] of [[true, 'staff'], [false, 'member']] as const) {
    assert.equal((await admin.browser.post('/account/staff', { accountId: row.id, isStaff })).status, 204);
    assert.equal((await person.browser.account()).role, role);
  }

  const self = people.find((item) => item.email === admin.email)!;
  assert.equal((await admin.browser.post('/account/staff', { accountId: self.id, isStaff: false })).status, 403);
  assert.equal((await admin.browser.account()).role, 'admin');
  const nobody = await admin.browser.post('/account/staff', { accountId: 2_000_000_000, isStaff: true });
  assert.equal(nobody.error, 'noSuchAccount');
});

test('a club email gives no role by itself', async () => {
  const { browser } = await signUp(`someone${CLUB_EMAIL_SUFFIX}`);
  assert.equal((await browser.account()).role, 'member');
});

test('a request from another website is refused', async () => {
  const response = await new Browser().request(
    '/account/sign-out',
    {},
    { origin: 'https://evil.example' },
  );
  assert.equal(response.status, 403);
  const own = await new Browser().request(
    '/account/sign-out',
    {},
    { origin: ApiConfig.ServerConfig.SITE_URL },
  );
  assert.equal(own.status, 204);
});

test('short passwords and broken emails are refused', async () => {
  const browser = new Browser();
  assert.equal((await browser.post('/account/password', { token: 'x', password: 'short' })).status, 400);
  assert.equal((await browser.post('/account/sign-up', { email: 'nope' })).status, 400);
});

test('repeated wrong passwords for one email are cut off', async () => {
  const email = newEmail();
  const browser = new Browser();
  const statuses = [];
  for (let i = 0; i < 11; i++) {
    statuses.push((await browser.post('/account/sign-in', { email, password: 'wrong' })).status);
  }
  assert.deepEqual(statuses, [...Array(10).fill(401), 429]);
});

test('the log says what happened, with no secrets or email addresses', async () => {
  const browser = new Browser();
  await browser.request('/auth/sso/google/callback?code=SECRETCODE&state=s');
  const text = logLines.join('\n');
  for (const event of ['Sign-up', 'Password set', 'wrongPassword', 'unknownEmail', 'ssoEmailInUse', 'Invite']) {
    assert.ok(text.includes(event), `${event} is not in the log`);
  }
  assert.ok(!text.includes('SECRETCODE'));
  assert.ok(!text.includes(PASSWORD));
  assert.ok(!text.includes(DOMAIN));
  for (const email of inbox) {
    const token = /#token=([\w-]+)/.exec(email.text)?.[1];
    if (token) assert.ok(!text.includes(token));
  }
});
