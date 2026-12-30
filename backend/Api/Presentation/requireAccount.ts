import type { Request } from 'express';
import type { Account, AccountService } from '../BusinessLogic/AccountService.js';
import { ServiceError } from '../BusinessLogic/ServiceError.js';
import { readSessionToken } from './cookies.js';

/** The account of the person who sends a request, or a "not signed in" error. */
export async function requireAccount(accounts: AccountService, req: Request): Promise<Account> {
  const account = await accounts.findSignedIn(readSessionToken(req));
  if (!account) throw new ServiceError('notSignedIn');
  return account;
}
