import { type AccountRole, callApi, type SsoProvider } from '../account/accountApi';
import { downloadFile } from '../account/downloadFile';
import type { PersonalDetails } from '../account/personalDetails';
import type { SignedWaiver } from '../account/waiver';

/** A row of the users table. */
export interface UserSummary {
  id: number;
  email: string;
  fullName: string | null;
  role: AccountRole;
  /** Whether they have proved that the email is theirs. They can’t sign in before that. */
  isConfirmed: boolean;
  hasDetails: boolean;
  /** Null if they have not signed the waiver, or have to sign it again. */
  waiverSignedAt: string | null;
  createdAt: string;
}

export interface UserWithDetails extends UserSummary {
  details: PersonalDetails;
}

export interface User extends UserWithDetails {
  hasPassword: boolean;
  ssoProviders: SsoProvider[];
  /** The waiver they signed last, even if they have to sign again. */
  waiver: SignedWaiver | null;
  /** The ones before that, newest first. */
  earlierWaivers: { id: number; title: string; signedAt: string }[];
}

export function nameOf(user: UserSummary): string {
  return user.fullName ?? user.email;
}

/** Everything someone still has to do before they can use their account. It can be several things. */
export function todoOf(user: UserSummary): string[] {
  return [
    ...(user.isConfirmed ? [] : ['Not confirmed']),
    ...(user.hasDetails ? [] : ['Missing details']),
    ...(user.waiverSignedAt ? [] : ['No waiver']),
  ];
}

export interface StaffChange {
  accountId: number;
  isStaff: boolean;
}

export async function fetchUsers(): Promise<UserSummary[]> {
  return (await callApi('users')).json();
}

export async function fetchUsersToExport(accountIds: number[]): Promise<UserWithDetails[]> {
  return (await callApi('users/export', { method: 'POST', body: { accountIds } })).json();
}

export async function fetchUser(id: number): Promise<User> {
  return (await callApi(`users/${id}`)).json();
}

/** Deletes all of them or none. */
export async function deleteUsers(accountIds: number[]): Promise<void> {
  await callApi('users/delete', { method: 'POST', body: { accountIds } });
}

export async function saveStaff(changes: StaffChange[]): Promise<void> {
  await callApi('users/staff', { method: 'POST', body: { changes } });
}

/** Save a zip of these people's signed waivers. Gives how many are in it. */
export async function downloadWaivers(accountIds: number[]): Promise<number> {
  const options = { method: 'POST', body: { accountIds } };
  const response = await downloadFile('waivers/zip', 'waivers.zip', options);
  return Number(response.headers.get('X-File-Count'));
}
