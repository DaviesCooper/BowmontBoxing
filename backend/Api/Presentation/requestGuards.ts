import type { RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { ApiConfig } from '../../Configuration/ApiConfig.js';
import { log } from '../../Utils/loggingHelpers.js';

/** Refuse a change that another website's page asks the browser to make. */
export const refuseOtherOrigins: RequestHandler = (req, res, next) => {
  const { origin } = req.headers;
  const isRead = req.method === 'GET' || req.method === 'HEAD';
  if (isRead || !origin || origin === ApiConfig.ServerConfig.SITE_URL) return next();
  log.warn('Refused', { reason: 'otherOrigin', origin, expected: ApiConfig.ServerConfig.SITE_URL });
  res.status(403).json({ error: 'notAllowed' });
};

/**
 * Send a page visit at any other address (127.0.0.1, www, the azurewebsites.net one)
 * to the site's own address. Cookies belong to one address, and SSO always returns
 * to SITE_URL, so a sign-in that starts elsewhere cannot finish.
 */
export const useSiteAddress: RequestHandler = (req, res, next) => {
  const { SITE_URL } = ApiConfig.ServerConfig;
  if (req.host === new URL(SITE_URL).host) return next();
  res.redirect(SITE_URL + req.originalUrl);
};

interface Limit {
  count: number;
  minutes: number;
  /** Count only the requests that fail. */
  failuresOnly?: boolean;
}

function options({ count, minutes, failuresOnly = false }: Limit) {
  return {
    limit: count,
    windowMs: minutes * 60_000,
    skipSuccessfulRequests: failuresOnly,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'tooManyRequests' },
  };
}

/** The counts are in memory, which is right for one server. Several would need a shared store. */
export function limitByAddress(limit: Limit): RequestHandler {
  return rateLimit({
    ...options(limit),
    // App Service adds the port to the address: 203.0.113.7:51234
    keyGenerator: (req) =>
      ipKeyGenerator((req.ip ?? '').replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1').replace(/^\[(.+)\]:\d+$/, '$1')),
  });
}

export function limitByEmail(limit: Limit): RequestHandler {
  return rateLimit({
    ...options(limit),
    keyGenerator: (req) => String(req.body?.email).trim().toLowerCase(),
  });
}
