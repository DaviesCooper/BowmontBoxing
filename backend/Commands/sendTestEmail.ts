/**
 * Command: send one email, to check the email settings.
 *
 *     npm run email:test -- you@example.org
 */
import { EmailClient } from '../Email/EmailClient.js';
import { log } from '../Utils/loggingHelpers.js';

const [to] = process.argv.slice(2);
if (!to) {
  console.error('Usage: sendTestEmail <email>');
  process.exit(1);
}

try {
  await new EmailClient().deliver({
    to,
    subject: 'Test email from Bowmont Boxing Club',
    text: 'If you can read this, the site can send email.',
  });
} catch (error) {
  log.error('Test email not sent', { error });
  process.exitCode = 1;
}
