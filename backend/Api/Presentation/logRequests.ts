import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import { log, withLogContext } from '../../Utils/loggingHelpers.js';

/**
 * Write one line for each request, and put its id on every line written on the way.
 * The id is also in the X-Request-Id response header, to match a report to the log.
 */
export const logRequests: RequestHandler = (req, res, next) => {
  const requestId = randomUUID().slice(0, 8);
  const start = performance.now();
  // Without the query string, which holds the sign-in code on an SSO callback.
  const path = req.originalUrl.split('?')[0];
  res.set('X-Request-Id', requestId);

  withLogContext({ requestId }, () => {
    res.on('close', () => {
      const fields = {
        requestId,
        method: req.method,
        path,
        status: res.statusCode,
        ms: Math.round(performance.now() - start),
      };
      if (!res.writableFinished) return log.warn('Request abandoned by the browser', fields);
      if (res.statusCode >= 500) return log.error('Request', fields);
      if (res.statusCode >= 400) return log.warn('Request', fields);
      // Page files and health pings would drown out the rest.
      const isRoutine = !path.startsWith('/api/') || path === '/api/health';
      log[isRoutine ? 'debug' : 'info']('Request', fields);
    });
    next();
  });
};
