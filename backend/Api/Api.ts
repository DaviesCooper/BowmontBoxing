import express, { type Express, Router } from 'express';
import { ApiConfig } from '../Configuration/ApiConfig.js';
import type { SqlServerClient } from '../Database/SqlServerClient.js';
import { EmailClient } from '../Email/EmailClient.js';
import { SsoClient } from '../Sso/SsoClient.js';
import { AccountService } from './BusinessLogic/AccountService.js';
import { AccountRepository } from './DataAccess/AccountRepository.js';
import { accountRoutes } from './Presentation/AccountRoutes.js';
import { handleError } from './Presentation/handleError.js';
import { healthRoutes } from './Presentation/HealthRoutes.js';
import { logRequests } from './Presentation/logRequests.js';
import { refuseOtherOrigins, useSiteAddress } from './Presentation/requestGuards.js';
import { siteRoutes } from './Presentation/SiteRoutes.js';
import { ssoRoutes } from './Presentation/SsoRoutes.js';

/** Put the whole web app together. Tests pass their own email and SSO clients. */
export function createApi(
  database: SqlServerClient,
  email: Pick<EmailClient, 'send'> = new EmailClient(),
  sso: SsoClient = new SsoClient(),
): Express {
  const accounts = new AccountService(database, new AccountRepository(), email);

  const api = Router();
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(refuseOtherOrigins);
  api.use(express.json());
  api.use('/health', healthRoutes());
  api.use('/account', accountRoutes(accounts, sso));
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
