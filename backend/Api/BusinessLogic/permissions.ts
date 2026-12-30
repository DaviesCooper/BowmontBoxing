import type { Account } from './AccountService.js';
import { ServiceError } from './ServiceError.js';

/** Nobody can act for others before their own account is complete. */
export function requireCompleteAccount(actor: Account): void {
  if (!actor.hasDetails) throw new ServiceError('detailsRequired');
  if (!actor.hasSignedWaiver) throw new ServiceError('waiverRequired');
}

export function requireAdmin(actor: Account): void {
  if (actor.role !== 'admin') throw new ServiceError('notAllowed');
  requireCompleteAccount(actor);
}
