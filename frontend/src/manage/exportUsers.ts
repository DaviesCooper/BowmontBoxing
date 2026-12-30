import type { Column } from 'write-excel-file/browser';
import { ROLE_NAMES } from '../account/accountApi';
import { SEX_NAMES } from '../account/personalDetails';
import { fetchUsersToExport, type UserWithDetails } from './usersApi';

type Value = string | Date | null | undefined;

/** From YYYY-MM-DD. The library reads dates as UTC. */
function toExcelDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

/** The day that a moment fell on here, without its time. */
function toLocalDay(moment: string): Date {
  return toExcelDate(new Date(moment).toLocaleDateString('en-CA'));
}

function column(name: string, width: number, valueOf: (user: UserWithDetails) => Value): Column<UserWithDetails> {
  return {
    header: { value: name, fontWeight: 'bold' },
    width,
    cell: (user) => {
      const value = valueOf(user) ?? undefined;
      if (value instanceof Date) return { value, type: Date, format: 'yyyy-mm-dd' };
      // Always text, so that a name such as "=1+1" is never run as a formula.
      return { value, type: String };
    },
  };
}

const COLUMNS = [
  column('Name', 26, (user) => user.fullName),
  column('Email', 32, (user) => user.email),
  column('Role', 10, (user) => ROLE_NAMES[user.role]),
  column('Email confirmed', 16, (user) => (user.isConfirmed ? 'Yes' : 'No')),
  column('Date of birth', 14, (user) => user.details.dateOfBirth && toExcelDate(user.details.dateOfBirth)),
  column('Sex', 9, (user) => user.details.sex && SEX_NAMES[user.details.sex]),
  column('Street address', 32, (user) => user.details.street),
  column('City', 18, (user) => user.details.city),
  column('Province', 10, (user) => user.details.province),
  column('Postal code', 12, (user) => user.details.postalCode),
  column('Emergency contact', 26, (user) => user.details.emergencyName),
  column('Emergency phone', 17, (user) => user.details.emergencyPhone),
  column('Guardian', 26, (user) => user.details.guardianName),
  column('Guardian phone', 17, (user) => user.details.guardianPhone),
  column('Waiver signed', 14, (user) => user.waiverSignedAt && toLocalDay(user.waiverSignedAt)),
  column('Joined', 12, (user) => toLocalDay(user.createdAt)),
];

/** Download an Excel file of these users, with their personal details, in the same order. */
export async function exportUsers(ids: number[]): Promise<void> {
  // Loaded only now, because few visitors ever need it.
  const [{ default: writeExcelFile }, chosen] = await Promise.all([
    import('write-excel-file/browser'),
    fetchUsersToExport(ids),
  ]);
  const byId = new Map(chosen.map((user) => [user.id, user]));
  const users = ids.flatMap((id) => byId.get(id) ?? []);
  const today = new Date().toLocaleDateString('en-CA');
  await writeExcelFile(users, { columns: COLUMNS, sheet: 'Users', stickyRowsCount: 1 }).toFile(
    `bowmont-users-${today}.xlsx`,
  );
}
