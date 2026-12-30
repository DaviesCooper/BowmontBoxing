import type { PersonalDetails } from './personalDetails';

export type SsoProvider = 'google' | 'microsoft';

export type AccountRole = 'member' | 'staff' | 'admin';

export interface Account {
  email: string;
  fullName: string | null;
  role: AccountRole;
  details: PersonalDetails;
  /** False until they have given everything the club must know about them. */
  hasDetails: boolean;
  /** False until they have signed the current waiver. */
  hasSignedWaiver: boolean;
  hasPassword: boolean;
  ssoProviders: SsoProvider[];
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
  detailsRequired: 'Fill in your own details on your account page first.',
  guardianRequired: 'Anyone under 18 needs a parent or guardian’s name and phone number.',
  waiverRequired: 'Sign the waiver on your account page first.',
  waiverChanged: 'The waiver has changed. Reload the page to read the new one.',
  waiverIncomplete: 'Fill in every blank, and draw your initials and signature in every box.',
  noWaiverFile: 'There’s no signed waiver to download.',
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
export async function callApi(
  path: string,
  { method = 'GET', body }: { method?: string; body?: object } = {},
): Promise<Response> {
  const response = await fetch(`/api/${path}`, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  }).catch(() => null);
  if (response?.ok) return response;
  const code = await response
    ?.json()
    .then((data: { error?: string }) => data.error)
    .catch(() => undefined);
  throw new Error(messageFor(code ?? ''));
}

export async function postAccount(path: string, body: object = {}): Promise<void> {
  await callApi(`account/${path}`, { method: 'POST', body });
}

export async function fetchSession(): Promise<SessionInfo> {
  const response = await fetch('/api/account/session');
  if (!response.ok) throw new Error('Accounts are not available');
  return response.json();
}
