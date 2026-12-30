/**
 * Command: make someone an admin, staff or a member. They must have an account already.
 *
 *     npm run account:role -- someone@example.org admin
 */
import { AccountService, isStaffEmail } from '../Api/BusinessLogic/AccountService.js';
import { AccountRepository } from '../Api/DataAccess/AccountRepository.js';
import { SqlServerClient } from '../Database/SqlServerClient.js';
import { EmailClient } from '../Email/EmailClient.js';

const [email, role] = process.argv.slice(2);
if (!email || (role !== 'member' && role !== 'staff' && role !== 'admin')) {
  console.error('Usage: setRole <email> <member|staff|admin>');
  process.exit(1);
}

if (role === 'member' && isStaffEmail(email.trim())) {
  console.error('Everyone with a club email is at least staff. Use "staff" to stop them being an admin.');
  process.exit(1);
}

const database = new SqlServerClient();
try {
  const accounts = new AccountService(database, new AccountRepository(), new EmailClient());
  if (await accounts.setRole(email.trim().toLowerCase(), role)) {
    console.log(`${email} is now ${role === 'staff' ? 'staff' : role === 'admin' ? 'an admin' : 'a member'}`);
  } else {
    console.error(`No confirmed account has the email ${email}`);
    process.exitCode = 1;
  }
} finally {
  await database.close();
}
