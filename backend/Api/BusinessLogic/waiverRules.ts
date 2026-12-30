import { WAIVER } from '../../Configuration/waiver.js';
import type { AccountTable } from '../../Database/Tables/AccountTables.js';
import type { WaiverSignatureTable, WaiverSigner } from '../../Database/Tables/WaiverTables.js';
import { isMinor } from './personalDetails.js';

/** A minor cannot sign for themself, so their guardian does. */
export function signerFor(dateOfBirth: string): WaiverSigner {
  return isMinor(dateOfBirth) ? 'guardian' : 'self';
}

/**
 * Whether a signature still counts: it must be of the current wording, and by the right
 * person. So someone whose guardian signed must sign for themself once they turn 18.
 */
export function isValidSignature(
  { dateOfBirth }: Pick<AccountTable, 'dateOfBirth'>,
  signature: Pick<WaiverSignatureTable, 'version' | 'signedBy'> | null | undefined,
): boolean {
  if (!dateOfBirth || !signature) return false;
  return signature.version === WAIVER.version && signature.signedBy === signerFor(dateOfBirth);
}
