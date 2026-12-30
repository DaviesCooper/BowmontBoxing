/**
 * Entry point: make someone staff, or a member again. They must have an account already.
 *
 *     npm run account:role -- someone@example.org staff
 */
import { AccountService } from './Api/BusinessLogic/AccountService.js';
import { AccountRepository } from './Api/DataAccess/AccountRepository.js';
import { SqlServerClient } from './Database/SqlServerClient.js';
import { EmailClient } from './Email/EmailClient.js';

const [email, role] = process.argv.slice(2);
if (!email || (role !== 'staff' && role !== 'member')) {
  console.error('Usage: setRoleHandler <email> <staff|member>');
  process.exit(1);
}

const database = new SqlServerClient();
try {
  const accounts = new AccountService(database, new AccountRepository(), new EmailClient());
  if (await accounts.setRole(email.trim().toLowerCase(), role)) {
    console.log(`${email} is now ${role}`);
  } else {
    console.error(`No confirmed account has the email ${email}`);
    process.exitCode = 1;
  }
} finally {
  await database.close();
}
