/**
 * Accounts, from HTTP down to a real SQL Server. Needs the local database:
 * `docker compose up -d db-init`, then `npm run db:migrate`.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { after, before, mock, test } from 'node:test';
import { PNG } from 'pngjs';
import { Like } from 'typeorm';
import { createApi } from '../Api/Api.js';
import { AccountService } from '../Api/BusinessLogic/AccountService.js';
import { AccountRepository } from '../Api/DataAccess/AccountRepository.js';
import { WaiverRepository } from '../Api/DataAccess/WaiverRepository.js';
import { ApiConfig } from '../Configuration/ApiConfig.js';
import { WAIVER } from '../Configuration/waiver.js';
import { SqlServerClient } from '../Database/SqlServerClient.js';
import { type AccountRole, AccountTable, type SsoProvider } from '../Database/Tables/AccountTables.js';
import { WaiverSignatureTable } from '../Database/Tables/WaiverTables.js';
import { StorageClient } from '../Storage/StorageClient.js';
import type { Email } from '../Email/EmailClient.js';
import { SsoClient, type SsoIdentity } from '../Sso/SsoClient.js';

const PASSWORD = 'correct horse battery';
const DETAILS = {
  dateOfBirth: '1990-03-01',
  sex: 'female',
  street: '12 Ring Road',
  city: 'Calgary',
  province: 'AB',
  postalCode: 'T3B 0V8',
  emergencyName: 'Em Contact',
  emergencyPhone: '403-555-0123',
  guardianName: null as string | null,
  guardianPhone: null as string | null,
};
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

/** Stands in for Azure Blob Storage. */
const files = new Map<string, Buffer>();
let isStorageDown = false;
class FakeStorageClient extends StorageClient {
  override async upload(name: string, content: Buffer) {
    if (isStorageDown) throw new Error('Storage is down');
    files.set(name, content);
  }
  override async download(name: string) {
    return files.get(name) ?? null;
  }
  override async deleteAll(prefix: string) {
    for (const name of files.keys()) if (name.startsWith(prefix)) files.delete(name);
  }
}

const app = createApi(
  database,
  { send: async (email) => void inbox.push(email) },
  new FakeSsoClient(),
  new FakeStorageClient(),
);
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

  async request(
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) {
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

const DRAWING =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const ANSWERS = Object.fromEntries(
  WAIVER.blocks.flatMap((block) =>
    block.type === 'text' ? [] : [[block.id, block.type === 'field' ? 'An answer' : DRAWING]],
  ),
);
const waiver = (values: object = {}) => ({
  version: WAIVER.version,
  values: { ...ANSWERS, ...values },
  isAgreed: true,
});

const setRole = (email: string, role: AccountRole) =>
  database.transaction((manager) => manager.update(AccountTable, { email }, { role }));

async function signUp(email = newEmail(), details: typeof DETAILS | null = DETAILS) {
  const browser = new Browser();
  assert.equal((await browser.post('/account/sign-up', { email })).status, 204);
  const setUp = { token: emailedToken(email), password: PASSWORD, fullName: 'Pat Member' };
  assert.equal((await browser.post('/account/password', setUp)).status, 204);
  if (details) {
    const body = { ...details, fullName: setUp.fullName };
    assert.equal((await browser.post('/account/details', body)).status, 204);
    assert.equal((await browser.post('/account/waiver', waiver())).status, 204);
  }
  return { browser, email };
}

test('sign up by email, sign out, and sign in again', async () => {
  const { browser, email } = await signUp();
  assert.deepEqual(await browser.account(), {
    email,
    fullName: 'Pat Member',
    role: 'member',
    details: DETAILS,
    hasDetails: true,
    hasSignedWaiver: true,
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

test('admins see, export and delete users, and choose who is staff', async () => {
  const admin = await signUp();
  const person = await signUp();
  const setStaff = (...changes: { accountId: number; isStaff: boolean }[]) =>
    admin.browser.post('/users/staff', { changes });
  const get = async (path: string) => {
    const response = await admin.browser.request(path);
    return { status: response.status, body: (await response.json()) as any };
  };
  const remove = async (browser: Browser, ...accountIds: number[]) =>
    (await browser.post('/users/delete', { accountIds })).status;
  const exportOf = async (...accountIds: number[]) =>
    (await (await admin.browser.request('/users/export', { accountIds })).json()) as any[];

  for (const path of ['/users', '/users/1']) {
    assert.equal((await new Browser().request(path)).status, 401);
    for (const role of ['member', 'staff'] as const) {
      await setRole(admin.email, role);
      assert.equal((await get(path)).status, 403);
    }
  }
  assert.equal((await setStaff({ accountId: 1, isStaff: true })).status, 403);
  assert.equal(await remove(admin.browser, 1), 403);
  assert.equal((await admin.browser.post('/users/export', { accountIds: [1] })).status, 403);

  await setRole(admin.email, 'admin');
  const unconfirmed = newEmail();
  await new Browser().post('/account/sign-up', { email: unconfirmed });
  const people = (await get('/users')).body as any[];
  const find = (email: string) => people.find((item) => item.email === email);
  const row = find(person.email);
  assert.deepEqual(
    { ...row, id: 0, createdAt: '', waiverSignedAt: typeof row.waiverSignedAt },
    { id: 0, email: person.email, fullName: 'Pat Member', role: 'member', isConfirmed: true, hasDetails: true, createdAt: '', waiverSignedAt: 'string' },
  );
  assert.equal(find(unconfirmed).isConfirmed, false);
  assert.equal(find(unconfirmed).hasDetails, false);

  const exported = await exportOf(row.id);
  assert.equal(exported.length, 1, 'only the chosen people');
  assert.deepEqual(exported[0].details, DETAILS);
  const shown = (await get(`/users/${row.id}`)).body;
  assert.deepEqual(shown.details, DETAILS);
  assert.deepEqual(shown.waiver.blocks.map(({ value, ...block }: any) => block), WAIVER.blocks);
  assert.equal(shown.waiver.blocks.at(-1).value.slice(0, 33), DRAWING.slice(0, 33));
  assert.equal(shown.waiver.signedName, 'Pat Member');
  assert.equal(shown.waiver.isValid, true);
  assert.equal(shown.hasPassword, true);
  assert.ok(!('passwordHash' in shown));
  assert.equal((await get('/users/2000000000')).body.error, 'noSuchAccount');
  assert.equal((await get('/users/abc')).status, 400);

  for (const [isStaff, role] of [[true, 'staff'], [false, 'member']] as const) {
    assert.equal((await setStaff({ accountId: row.id, isStaff })).status, 204);
    assert.equal((await person.browser.account()).role, role);
  }
  const self = find(admin.email);
  assert.equal((await setStaff({ accountId: row.id, isStaff: true }, { accountId: self.id, isStaff: false })).status, 403);
  assert.equal((await admin.browser.account()).role, 'admin');
  const nobody = { accountId: 2_000_000_000, isStaff: true };
  assert.equal((await setStaff({ accountId: row.id, isStaff: true }, nobody)).error, 'noSuchAccount');
  assert.equal((await person.browser.account()).role, 'member', 'a refused save changes nobody');
  assert.equal((await setStaff()).status, 400);

  assert.equal(await remove(person.browser, self.id), 403);
  assert.equal(await remove(admin.browser, self.id), 403, 'an admin cannot be deleted');
  assert.equal(await remove(admin.browser, row.id, self.id), 403);
  assert.equal((await person.browser.account()).email, person.email, 'a refused delete deletes nobody');
  assert.equal(await remove(admin.browser, row.id, find(unconfirmed).id), 204);
  assert.equal(await person.browser.account(), null, 'a deleted person is signed out');
  assert.equal((await get(`/users/${row.id}`)).status, 404);
  assert.equal(await remove(admin.browser, row.id), 404);
  await signUp(person.email);
});

test('nobody can manage anything before they give their details', async () => {
  const { browser, email } = await signUp(newEmail(), null);
  assert.equal((await browser.account()).hasDetails, false);
  await database.transaction((manager) => manager.update(AccountTable, { email }, { role: 'admin' }));
  assert.equal(((await (await browser.request('/users')).json()) as any).error, 'detailsRequired');
  const person = { email: newEmail(), fullName: 'Invited Person' };
  assert.equal((await browser.post('/account/invites', person)).error, 'detailsRequired');

  assert.equal((await new Browser().post('/account/details', { ...DETAILS, fullName: 'X' })).status, 401);
  const messy = { ...DETAILS, fullName: ' Zoë ', postalCode: 't3b0v8', emergencyPhone: '+1 (403) 555.0123' };
  for (const wrong of [
    { street: ' ' },
    { city: undefined },
    { fullName: '' },
    { sex: 'yes' },
    { province: 'ZZ' },
    { postalCode: '90210' },
    { dateOfBirth: '2999-01-01' },
    { dateOfBirth: '2001-02-30' },
    { dateOfBirth: '' },
    { emergencyName: '' },
    { emergencyPhone: '555-0123' },
    { emergencyPhone: undefined },
  ]) {
    assert.equal((await browser.post('/account/details', { ...messy, ...wrong })).status, 400, JSON.stringify(wrong));
  }
  assert.equal((await browser.post('/account/details', { ...messy, role: 'admin', email: 'x@y.test' })).status, 204);
  const account = await browser.account();
  assert.deepEqual(account.details, DETAILS);
  assert.equal(account.fullName, 'Zoë');
  assert.equal(account.email, email);
  assert.equal(((await (await browser.request('/users')).json()) as any).error, 'waiverRequired');
  assert.equal((await browser.post('/account/invites', person)).error, 'waiverRequired');
  assert.equal((await browser.post('/account/waiver', waiver())).status, 204);
  assert.equal((await browser.request('/users')).status, 200);
});

test('the waiver must be signed by the right person, with the current wording', async () => {
  const { browser, email } = await signUp(newEmail(), null);
  const save = (changes: object) =>
    browser.post('/account/details', { ...DETAILS, fullName: 'Kit Kid', ...changes });
  const update = (changes: object) =>
    database.transaction(async (manager) => {
      const { id } = await manager.findOneByOrFail(AccountTable, { email });
      await manager.update(WaiverSignatureTable, { accountId: id }, changes);
    });
  const isSigned = async () => (await browser.account()).hasSignedWaiver;

  assert.equal((await browser.post('/account/waiver', waiver())).error, 'detailsRequired');
  await save({ dateOfBirth: '2020-01-01', guardianName: 'Gus Guardian', guardianPhone: '4035550177' });
  const { toSign, signed } = (await (await browser.request('/account/waiver')).json()) as any;
  assert.deepEqual([toSign.signedBy, toSign.signerName, signed], ['guardian', 'Gus Guardian', null]);

  const drawingId = WAIVER.blocks.find((block) => block.type === 'initials')!.id;
  const fieldId = WAIVER.blocks.find((block) => block.type === 'field')!.id;
  const png = (width: number, height: number) => new PNG({ width, height });
  const encode = (image: Buffer) => `data:image/png;base64,${image.toString('base64')}`;
  const emptyDrawing = encode(PNG.sync.write(png(20, 20)));
  const huge = PNG.sync.write(png(20, 20));
  huge.writeUInt32BE(60_000, 16);
  huge.writeUInt32BE(60_000, 20);
  const hugeDrawing = encode(huge);
  const svg = 'data:image/svg+xml;base64,iVBORw0KGgoAAAA=';
  for (const wrong of [
    { [fieldId]: ' ' },
    { [fieldId]: 'x'.repeat(501) },
    { [drawingId]: '' },
    { [drawingId]: undefined },
    { [drawingId]: 'Kit Kid' },
    { [drawingId]: svg },
    { [drawingId]: DRAWING.slice(0, 70) },
    { [drawingId]: emptyDrawing },
    { [drawingId]: hugeDrawing },
    { [drawingId]: `data:image/png;base64,iVBORw0KGgo${'A'.repeat(200_000)}` },
  ]) {
    assert.equal((await browser.post('/account/waiver', waiver(wrong))).error, 'waiverIncomplete');
  }
  const old = { ...waiver(), version: 'old' };
  assert.equal((await browser.post('/account/waiver', old)).error, 'waiverChanged');
  const unticked = { ...waiver(), isAgreed: false };
  assert.equal((await browser.post('/account/waiver', unticked)).status, 400);
  assert.equal(await isSigned(), false);
  assert.equal((await browser.post('/account/waiver', waiver())).status, 204);
  assert.equal(await isSigned(), true);
  const guardians = (await (await browser.request('/account/waiver')).json()) as any;
  assert.deepEqual([guardians.signed.signedName, guardians.signed.memberName], ['Gus Guardian', 'Kit Kid']);

  await save({ dateOfBirth: '1990-01-01' });
  assert.equal(await isSigned(), false, 'an adult must sign for themself');
  assert.equal((await browser.post('/account/waiver', waiver())).status, 204);
  assert.equal(await isSigned(), true);

  await update({ version: 'older', blocks: '[{"type":"text","text":"Old words"}]' });
  assert.equal(await isSigned(), false, 'new wording must be signed again');
  const shown = (await (await browser.request('/account/waiver')).json()) as any;
  assert.deepEqual([shown.signed.blocks, shown.signed.isValid], [[{ type: 'text', text: 'Old words' }], false]);
});

test('a minor needs a guardian until the day they turn 18', async () => {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Edmonton' });
  const [year, month, day] = today.split('-').map(Number);
  const born = (daysLater: number) =>
    new Date(Date.UTC(year - 18, month - 1, day + daysLater)).toISOString().slice(0, 10);
  const { browser, email } = await signUp(newEmail(), null);
  const save = (changes: object) =>
    browser.post('/account/details', { ...DETAILS, fullName: 'Kid', ...changes });
  const guardian = { guardianName: 'Gus Guardian', guardianPhone: '+44 20 7123 4567' };

  const tomorrow = born(1);
  assert.equal((await save({ dateOfBirth: tomorrow })).error, 'guardianRequired');
  assert.equal((await save({ dateOfBirth: tomorrow, guardianName: 'Gus' })).error, 'guardianRequired');
  assert.equal((await browser.account()).hasDetails, false);
  assert.equal((await save({ dateOfBirth: tomorrow, ...guardian })).status, 204);
  let account = await browser.account();
  assert.equal(account.hasDetails, true);
  assert.equal(account.details.guardianPhone, '+442071234567');

  assert.equal((await save({ dateOfBirth: born(0), ...guardian })).status, 204);
  account = await browser.account();
  assert.equal(account.hasDetails, true);
  assert.equal(account.details.guardianName, null, 'an adult keeps no guardian');

  // Someone who gave their details before the club asked for an emergency contact.
  await database.transaction((manager) =>
    manager.update(AccountTable, { email }, { emergencyName: null }),
  );
  account = await browser.account();
  assert.equal(account.hasDetails, false);
  assert.equal(account.details.street, DETAILS.street);
});

test('the command creates an admin, and nobody who claimed the email first gets in', async () => {
  const accounts = new AccountService(database, new AccountRepository(), new WaiverRepository(), {
    send: async (email) => void inbox.push(email),
  });
  const person = { email: newEmail(), fullName: 'New Admin' };
  const claimed = { provider: 'microsoft' as const, email: person.email, subject: randomUUID() };
  const stranger = new Browser();
  await stranger.sso(claimed);
  const strangersToken = emailedToken(person.email);

  const link = await accounts.createAdmin(person);
  const confirm = await stranger.post('/account/confirm-email', { token: strangersToken });
  assert.equal(confirm.error, 'badLink');
  assert.equal(await stranger.sso(claimed), '/login?problem=ssoEmailInUse');
  assert.equal(await stranger.account(), null);

  const admin = new Browser();
  const setUp = { token: /#token=([\w-]+)$/.exec(link!)![1], password: PASSWORD };
  assert.equal((await admin.post('/account/password', setUp)).status, 204);
  const account = await admin.account();
  assert.equal(account.role, 'admin');
  assert.equal(account.fullName, 'New Admin');

  const { browser, email } = await signUp();
  assert.equal(await accounts.createAdmin({ email, fullName: 'Ignored' }), null);
  assert.equal((await browser.account()).role, 'admin');
  assert.equal((await browser.account()).fullName, 'Pat Member');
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

test('signed waivers are kept as PDFs, for their owner and admins only', async () => {
  // With SSO, because the tests before this one use up most of the sign-ups that an address may do.
  const join = async (isSigning = true) => {
    const [browser, email] = [new Browser(), newEmail()];
    await browser.sso({ email });
    if (isSigning) {
      await browser.post('/account/details', { ...DETAILS, fullName: 'Pat Member' });
      assert.equal((await browser.post('/account/waiver', waiver())).status, 204);
    }
    return { browser, email };
  };
  const admin = await join();
  await setRole(admin.email, 'admin');
  const [ann, bob] = [await join(), await join()];
  const idOf = async (email: string) =>
    (await database.transaction((manager) => manager.findOneByOrFail(AccountTable, { email }))).id;
  const [annId, bobId] = [await idOf(ann.email), await idOf(bob.email)];
  const signed = async (browser: Browser) =>
    ((await (await browser.request('/account/waiver')).json()) as any).signed;
  const { id } = await signed(ann.browser);

  const file = await ann.browser.request(`/waivers/${id}`);
  assert.equal(file.headers.get('content-type'), 'application/pdf');
  assert.match(file.headers.get('content-disposition')!, /Pat Member - waiver \d{4}-\d\d-\d\d\.pdf/);
  const pdf = Buffer.from(await file.arrayBuffer());
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  assert.equal((await admin.browser.request(`/waivers/${id}`)).status, 200);
  assert.equal((await bob.browser.request(`/waivers/${id}`)).status, 403);
  assert.equal((await new Browser().request(`/waivers/${id}`)).status, 401);

  const zip = (browser: Browser, ...accountIds: number[]) =>
    browser.request('/waivers/zip', { accountIds });
  assert.equal((await zip(bob.browser, annId)).status, 403);
  const unsigned = await join(false);
  assert.equal((await zip(admin.browser, await idOf(unsigned.email))).status, 404);
  const both = await zip(admin.browser, annId, bobId, await idOf(unsigned.email));
  assert.equal(both.headers.get('x-file-count'), '2');
  const content = Buffer.from(await both.arrayBuffer());
  assert.equal(content.subarray(0, 2).toString(), 'PK');

  await database.transaction((manager) =>
    manager.update(WaiverSignatureTable, { accountId: annId }, { version: 'older' }),
  );
  isStorageDown = true;
  assert.equal((await ann.browser.post('/account/waiver', waiver())).status, 500);
  isStorageDown = false;
  assert.equal((await ann.browser.account()).hasSignedWaiver, false, 'not signed without a file');
  assert.equal((await ann.browser.post('/account/waiver', waiver())).status, 204);
  const user = (await (await admin.browser.request(`/users/${annId}`)).json()) as any;
  assert.deepEqual(user.earlierWaivers.map((item: any) => item.id), [id]);
  assert.deepEqual(files.get(`waivers/${annId}/${id}.pdf`), pdf, 'the old one stays as it was');

  assert.equal((await admin.browser.post('/users/delete', { accountIds: [annId] })).status, 204);
  assert.equal([...files.keys()].some((name) => name.startsWith(`waivers/${annId}/`)), false);
  assert.equal([...files.keys()].some((name) => name.startsWith(`waivers/${bobId}/`)), true);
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
  assert.ok(!text.includes(DETAILS.emergencyName) && !text.includes(DETAILS.emergencyPhone));
  assert.ok(!text.includes(DETAILS.street) && !text.includes(DETAILS.dateOfBirth));
  for (const email of inbox) {
    const token = /#token=([\w-]+)/.exec(email.text)?.[1];
    if (token) assert.ok(!text.includes(token));
  }
});
