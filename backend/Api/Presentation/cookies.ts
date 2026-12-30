import { parseCookie } from 'cookie';
import type { CookieOptions, Request, Response } from 'express';
import { ApiConfig } from '../../Configuration/ApiConfig.js';
import type { NewSession } from '../BusinessLogic/AccountService.js';

const SESSION_COOKIE = 'session';

/** Unreadable to scripts, not sent with other sites' form posts, and HTTPS-only once deployed. */
export const COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: ApiConfig.ServerConfig.SITE_URL.startsWith('https:'),
};

export function readCookie(req: Request, name: string): string | undefined {
  return parseCookie(req.headers.cookie ?? '')[name];
}

export function readSessionToken(req: Request): string | undefined {
  return readCookie(req, SESSION_COOKIE);
}

export function setSessionCookie(res: Response, session: NewSession): void {
  res.cookie(SESSION_COOKIE, session.token, { ...COOKIE_OPTIONS, expires: session.expiresAt });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, COOKIE_OPTIONS);
}
