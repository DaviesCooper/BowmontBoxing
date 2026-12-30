export type ServiceErrorCode =
  | 'notSignedIn'
  | 'notAllowed'
  | 'wrongLogin'
  | 'badLink'
  | 'nameRequired'
  | 'accountExists'
  | 'noSuchAccount'
  | 'ssoNoEmail'
  | 'ssoEmailInUse'
  | 'ssoInUse'
  | 'ssoExpired';

/** A request that breaks a rule. The Presentation layer turns the code into a response. */
export class ServiceError extends Error {
  constructor(readonly code: ServiceErrorCode) {
    super(code);
  }
}
