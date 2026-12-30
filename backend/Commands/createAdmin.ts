/**
 * Command: create an admin account in production, or make an existing account an admin.
 * Reads the production settings from .env.production, next to .env.
 *
 *     npm run prod:create-admin -- someone@example.org "Their Name"
 */
import { createInterface } from 'node:readline/promises';
import { z } from 'zod';
import { AccountService } from '../Api/BusinessLogic/AccountService.js';
import { AccountRepository } from '../Api/DataAccess/AccountRepository.js';
import { WaiverRepository } from '../Api/DataAccess/WaiverRepository.js';
import { ApiConfig } from '../Configuration/ApiConfig.js';
import { SqlServerClient } from '../Database/SqlServerClient.js';
import { EmailClient } from '../Email/EmailClient.js';

const input = z
  .tuple([
    z.string().trim().toLowerCase().max(254).pipe(z.email()),
    z.string().trim().min(1).max(100),
  ])
  .safeParse(process.argv.slice(2));
if (!input.success) {
  console.error('Usage: createAdmin <email> "<full name>"');
  process.exit(1);
}
const [email, fullName] = input.data;

const { HOST, NAME } = ApiConfig.DatabaseConfig;
console.log(`Email:    ${email}
Name:     ${fullName}
Database: ${NAME} on ${HOST}
Site:     ${ApiConfig.ServerConfig.SITE_URL}`);
const prompt = createInterface({ input: process.stdin, output: process.stdout });
const answer = await prompt.question('Make this person an admin there? Type yes: ');
prompt.close();
if (answer.trim().toLowerCase() !== 'yes') {
  console.log('Nothing was changed.');
  process.exit(1);
}

const database = new SqlServerClient();
try {
  const accounts = new AccountService(
    database,
    new AccountRepository(),
    new WaiverRepository(),
    new EmailClient(),
  );
  const link = await accounts.createAdmin({ email, fullName });
  if (link) {
    console.log(`
Admin account created. To choose its password, open this link. It works once, for
${ApiConfig.AccountConfig.PASSWORD_LINK_HOURS} hours, and whoever opens it becomes the admin, so don't share it:

${link}`);
  } else {
    console.log(`\n${email} already had an account, and is now an admin. They sign in as before.`);
  }
} finally {
  await database.close();
}
