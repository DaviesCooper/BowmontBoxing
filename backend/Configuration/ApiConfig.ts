import path from 'node:path';
import type { SsoProvider } from '../Database/Tables/AccountTables.js';
import { parseIntArg, parseStringArg } from '../Utils/envHelpers.js';
import { SharedConfig } from './SharedConfig.js';

/** The public address of the site, with no path: https://example.org */
const SITE_URL = new URL(parseStringArg('SITE_URL')).origin;

/** The client id and secret of an SSO provider, or null if neither is set, which turns it off. */
function parseSsoClient(prefix: string) {
  const clientId = parseStringArg(`${prefix}_CLIENT_ID`, '');
  if (!clientId) return null;
  return { clientId, clientSecret: parseStringArg(`${prefix}_CLIENT_SECRET`) };
}

/**
 * The configuration of the web server: the shared blocks, plus one block for
 * each thing that only the API uses. A new external system gets its block here.
 */
export const ApiConfig = {
  ...SharedConfig,

  ServerConfig: {
    PORT: parseIntArg('PORT', 3000),
    SITE_URL,

    /** How many proxies are in front of the server: 1 on App Service, 0 locally. */
    TRUSTED_PROXY_HOPS: parseIntArg('TRUSTED_PROXY_HOPS', 0),

    /** The built React site. The default is for running from backend/. */
    SITE_DIRECTORY: path.resolve(parseStringArg('SITE_DIRECTORY', '../frontend/dist')),
  },

  AccountConfig: {
    SESSION_DAYS: 30,
    PASSWORD_LINK_HOURS: 24,
    INVITE_LINK_HOURS: 7 * 24,
  },

  SsoConfig: {
    CLIENTS: {
      google: parseSsoClient('GOOGLE'),
      microsoft: parseSsoClient('MICROSOFT'),
    } satisfies Record<SsoProvider, unknown>,
    REDIRECT_URL_BASE: `${SITE_URL}/api/auth/sso`,
  },

  StorageConfig: {
    /** From the storage account's access keys, or UseDevelopmentStorage=true for the local container. */
    CONNECTION_STRING: parseStringArg('STORAGE_CONNECTION_STRING'),
    CONTAINER: 'bowmont',
  },

  EmailConfig: {
    HOST: parseStringArg('SMTP_HOST', 'smtp.gmail.com'),
    PORT: parseIntArg('SMTP_PORT', 465),
    USER: parseStringArg('SMTP_USER'),
    PASSWORD: parseStringArg('SMTP_PASSWORD'),

    /** The From address. With Google it must be the mailbox itself or one of its aliases. */
    SENDER: parseStringArg('EMAIL_SENDER', parseStringArg('SMTP_USER')),
  },
} as const;
