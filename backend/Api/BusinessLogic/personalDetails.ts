import type { AccountTable } from '../../Database/Tables/AccountTables.js';

const ADULT_AGE = 18;

const REQUIRED = [
  'dateOfBirth',
  'sex',
  'street',
  'city',
  'province',
  'postalCode',
  'emergencyName',
  'emergencyPhone',
] as const;
const REQUIRED_FOR_MINORS = ['guardianName', 'guardianPhone'] as const;

/** What the club must know about a person, besides their name. Null is what they have not given. */
export type PersonalDetails = Pick<
  AccountTable,
  (typeof REQUIRED)[number] | (typeof REQUIRED_FOR_MINORS)[number]
>;

export function detailsOf(account: AccountTable): PersonalDetails {
  const names = [...REQUIRED, ...REQUIRED_FOR_MINORS];
  return Object.fromEntries(names.map((name) => [name, account[name]])) as unknown as PersonalDetails;
}

/** Whether a person is under 18 today, in Calgary. Takes a date as YYYY-MM-DD. */
export function isMinor(dateOfBirth: string): boolean {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Edmonton' });
  const [year, ...monthAndDay] = dateOfBirth.split('-');
  return [Number(year) + ADULT_AGE, ...monthAndDay].join('-') > today;
}

/** Whether nothing that the club must know is missing: the name, the details, and a minor's guardian. */
export function hasAllDetails(account: AccountTable): boolean {
  if (!account.fullName || !account.dateOfBirth) return false;
  const names = isMinor(account.dateOfBirth) ? [...REQUIRED, ...REQUIRED_FOR_MINORS] : REQUIRED;
  return names.every((name) => account[name]);
}
