export type SsoProvider = 'google' | 'microsoft';

export type AccountRole = 'member' | 'staff' | 'admin';

export interface Account {
  email: string;
  fullName: string | null;
  role: AccountRole;
  hasPassword: boolean;
  ssoProviders: SsoProvider[];
}

/** A row of the list that admins see. */
export interface AccountSummary {
  id: number;
  email: string;
  fullName: string | null;
  role: AccountRole;
}

export interface SessionInfo {
  account: Account | null;
  /** The SSO buttons to show. */
  ssoProviders: SsoProvider[];
}

export const ROLE_NAMES: Record<AccountRole, string> = { member: 'Member', staff: 'Staff', admin: 'Admin' };

/** Whether someone sees the Manage tab. The server decides what they can really do. */
export function canManage(account: Account | null): boolean {
  return account !== null && account.role !== 'member';
}

export const PROVIDER_NAMES: Record<SsoProvider, string> = {
  google: 'Google',
  microsoft: 'Microsoft',
};

/** What to tell people, by the error code the server gives. */
const MESSAGES: Record<string, string> = {
  wrongLogin: 'That email and password don’t match. Check them and try again.',
  badLink: 'This link has expired or was already used. Ask for a new one.',
  nameRequired: 'Enter your name.',
  noSuchAccount: 'That account no longer exists. Reload the page.',
  accountExists: 'Someone already has an account with that email.',
  notSignedIn: 'You’ve been signed out. Sign in and try again.',
  notAllowed: 'Your account can’t do that.',
  tooManyRequests: 'Too many tries. Wait a while, then try again.',
  badRequest: 'Check what you entered and try again.',
  ssoNoEmail: 'That account didn’t share an email address with us. Sign up with your email instead.',
  ssoEmailInUse:
    'You already have an account with that email. Sign in the way you did before, then connect Microsoft from your account page.',
  ssoInUse: 'That login already belongs to another account here.',
  ssoExpired: 'That sign-in timed out or was already used. Try again.',
  ssoFailed: 'We couldn’t finish signing you in. Try again.',
};

export function messageFor(code: string): string {
  return MESSAGES[code] ?? 'Something went wrong. Try again in a minute.';
}

/** Ask the server for something. Throws an Error with a message fit to show. */
async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`/api/account/${path}`, init).catch(() => null);
  if (response?.ok) return response;
  const code = await response
    ?.json()
    .then((data: { error?: string }) => data.error)
    .catch(() => undefined);
  throw new Error(messageFor(code ?? ''));
}

export async function postAccount(path: string, body: object = {}): Promise<void> {
  await request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export async function fetchAccounts(): Promise<AccountSummary[]> {
  return (await request('list')).json();
}

export async function fetchSession(): Promise<SessionInfo> {
  const response = await fetch('/api/account/session');
  if (!response.ok) throw new Error('Accounts are not available');
  return response.json();
}
