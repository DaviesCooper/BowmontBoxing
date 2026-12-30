/** What the club must know about a person, besides their name. Null is what they have not given. */
export interface PersonalDetails {
  /** As YYYY-MM-DD. */
  dateOfBirth: string | null;
  sex: keyof typeof SEX_NAMES | null;
  street: string | null;
  city: string | null;
  province: string | null;
  postalCode: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  /** Only for minors. */
  guardianName: string | null;
  guardianPhone: string | null;
}

export const SEX_NAMES = { female: 'Female', male: 'Male', x: 'X' };

export const PROVINCES = {
  AB: 'Alberta',
  BC: 'British Columbia',
  MB: 'Manitoba',
  NB: 'New Brunswick',
  NL: 'Newfoundland and Labrador',
  NS: 'Nova Scotia',
  NT: 'Northwest Territories',
  NU: 'Nunavut',
  ON: 'Ontario',
  PE: 'Prince Edward Island',
  QC: 'Quebec',
  SK: 'Saskatchewan',
  YT: 'Yukon',
};

/** A YYYY-MM-DD date as people read it. It has no time zone, so it never moves by a day. */
export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-CA', {
    dateStyle: 'long',
    timeZone: 'UTC',
  });
}

/** Whether a person is under 18 today. Takes a YYYY-MM-DD date. The server checks this too. */
export function isMinor(dateOfBirth: string): boolean {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Edmonton' });
  const [year, ...monthAndDay] = dateOfBirth.split('-');
  return [Number(year) + 18, ...monthAndDay].join('-') > today;
}
