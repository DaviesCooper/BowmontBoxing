/**
 * Command: make someone an admin, or stop them being one. They must have an account already.
 *
 *     npm run account:admin -- someone@example.org yes
 */
import { AccountService, isAdminEmail } from '../Api/BusinessLogic/AccountService.js';
import { AccountRepository } from '../Api/DataAccess/AccountRepository.js';
import { SqlServerClient } from '../Database/SqlServerClient.js';
import { EmailClient } from '../Email/EmailClient.js';

const [email, answer] = process.argv.slice(2);
if (!email || (answer !== 'yes' && answer !== 'no')) {
  console.error('Usage: setAdmin <email> <yes|no>');
  process.exit(1);
}

if (answer === 'no' && isAdminEmail(email.trim())) {
  console.error('Everyone with a club email is an admin, so this account stays one.');
  process.exit(1);
}

const database = new SqlServerClient();
try {
  const accounts = new AccountService(database, new AccountRepository(), new EmailClient());
  const isAdmin = answer === 'yes';
  if (await accounts.setAdmin(email.trim().toLowerCase(), isAdmin)) {
    console.log(`${email} is ${isAdmin ? 'now' : 'not'} an admin`);
  } else {
    console.error(`No confirmed account has the email ${email}`);
    process.exitCode = 1;
  }
} finally {
  await database.close();
}
