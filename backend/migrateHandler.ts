/** Entry point: bring the database schema up to date, then exit. Safe to run again. */
import { SqlServerClient } from './Database/SqlServerClient.js';
import { log } from './Utils/loggingHelpers.js';

const database = new SqlServerClient();
try {
  const applied = await database.migrate();
  log.info(applied.length ? 'Migrations applied' : 'Database is up to date', { applied });
} catch (error) {
  log.error('Migration failed', { error });
  process.exitCode = 1;
} finally {
  await database.close();
}
