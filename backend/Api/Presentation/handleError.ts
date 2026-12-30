import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { log } from '../../Utils/loggingHelpers.js';
import { ServiceError, type ServiceErrorCode } from '../BusinessLogic/ServiceError.js';

const STATUSES: Record<ServiceErrorCode, number> = {
  notSignedIn: 401,
  notAllowed: 403,
  detailsRequired: 403,
  guardianRequired: 400,
  waiverRequired: 403,
  waiverChanged: 409,
  waiverIncomplete: 400,
  noWaiverFile: 404,
  wrongLogin: 401,
  badLink: 400,
  nameRequired: 400,
  accountExists: 409,
  noSuchAccount: 404,
  ssoNoEmail: 400,
  ssoEmailInUse: 409,
  ssoInUse: 409,
  ssoExpired: 400,
};

/** Turn anything a route throws into a JSON error. */
export const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ServiceError) {
    log.warn('Refused', { reason: error.code });
    return res.status(STATUSES[error.code]).json({ error: error.code });
  }
  if (error instanceof ZodError) {
    const fields = error.issues.map((issue) => issue.path.join('.'));
    log.warn('Refused', { reason: 'badRequest', fields });
    return res.status(400).json({ error: 'badRequest', fields });
  }
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: 'badRequest' });
  }
  log.error('Request failed', { error });
  res.status(500).json({ error: 'serverError' });
};
