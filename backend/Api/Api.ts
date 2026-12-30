import express, { type Express, Router } from 'express';
import { ApiConfig } from '../Configuration/ApiConfig.js';
import type { SqlServerClient } from '../Database/SqlServerClient.js';
import { EmailClient } from '../Email/EmailClient.js';
import { StorageClient } from '../Storage/StorageClient.js';
import { SsoClient } from '../Sso/SsoClient.js';
import { AccountService } from './BusinessLogic/AccountService.js';
import { UserService } from './BusinessLogic/UserService.js';
import { WaiverService } from './BusinessLogic/WaiverService.js';
import { AccountRepository } from './DataAccess/AccountRepository.js';
import { WaiverRepository } from './DataAccess/WaiverRepository.js';
import { accountRoutes } from './Presentation/AccountRoutes.js';
import { handleError } from './Presentation/handleError.js';
import { healthRoutes } from './Presentation/HealthRoutes.js';
import { logRequests } from './Presentation/logRequests.js';
import { refuseOtherOrigins, useSiteAddress } from './Presentation/requestGuards.js';
import { siteRoutes } from './Presentation/SiteRoutes.js';
import { ssoRoutes } from './Presentation/SsoRoutes.js';
import { userRoutes } from './Presentation/UserRoutes.js';
import { waiverRoutes } from './Presentation/WaiverRoutes.js';

/** Put the whole web app together. Tests pass their own email and SSO clients. */
export function createApi(
  database: SqlServerClient,
  email: Pick<EmailClient, 'send'> = new EmailClient(),
  sso: SsoClient = new SsoClient(),
  storage = new StorageClient(),
): Express {
  const accountRepository = new AccountRepository();
  const waiverRepository = new WaiverRepository();
  const accounts = new AccountService(database, accountRepository, waiverRepository, email);
  const users = new UserService(database, accountRepository, waiverRepository, storage);
  const waivers = new WaiverService(database, waiverRepository, storage);

  const api = Router();
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(refuseOtherOrigins);
  // A signed waiver has drawings in it, so it may be larger than anything else.
  api.use('/account/waiver', express.json({ limit: '2mb' }));
  api.use(express.json());
  api.use('/health', healthRoutes());
  api.use('/account', accountRoutes(accounts, waivers, sso));
  api.use('/users', userRoutes(users, accounts));
  api.use('/waivers', waiverRoutes(waivers, accounts));
  api.use('/auth/sso', ssoRoutes(accounts, sso));
  api.use((_req, res) => {
    res.status(404).json({ error: 'notFound' });
  });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', ApiConfig.ServerConfig.TRUSTED_PROXY_HOPS);
  app.use(logRequests);
  app.use('/api', api);
  app.use(useSiteAddress, siteRoutes(ApiConfig.ServerConfig.SITE_DIRECTORY));
  app.use(handleError);
  return app;
}
