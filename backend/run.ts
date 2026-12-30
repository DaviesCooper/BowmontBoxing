/** Entry point: the web server. */
import { existsSync } from 'node:fs';
import { createApi } from './Api/Api.js';
import { ApiConfig } from './Configuration/ApiConfig.js';
import { SqlServerClient } from './Database/SqlServerClient.js';
import { log } from './Utils/loggingHelpers.js';

const { PORT, SITE_DIRECTORY, SITE_URL } = ApiConfig.ServerConfig;
const { google, microsoft } = ApiConfig.SsoConfig.CLIENTS;

const database = new SqlServerClient();
const server = createApi(database).listen(PORT, (error) => {
  if (error) throw error;
  log.info('Server started', {
    port: PORT,
    siteUrl: SITE_URL,
    servesSite: existsSync(SITE_DIRECTORY),
    google: google !== null,
    microsoft: microsoft !== null,
    email: ApiConfig.EmailConfig.DELIVERY ? 'azure' : 'console',
  });
});

function shutdown(signal: string) {
  log.info('Server stopping', { signal });
  server.close(async () => {
    await database.close();
    process.exit(0);
  });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
