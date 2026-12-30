import type { EntityManager } from 'typeorm';
import { ApiConfig } from '../../Configuration/ApiConfig.js';
import type { SqlServerClient } from '../../Database/SqlServerClient.js';
import type {
  AccountRole,
  AccountTable,
  AccountTokenPurpose,
  SsoProvider,
} from '../../Database/Tables/AccountTables.js';
import type { Email, EmailClient } from '../../Email/EmailClient.js';
import type { SsoIdentity } from '../../Sso/SsoClient.js';
import { log } from '../../Utils/loggingHelpers.js';
import { createSecret, hashPassword, hashSecret, verifyPassword } from '../../Utils/secretHelpers.js';
import type { AccountRepository } from '../DataAccess/AccountRepository.js';
import type { WaiverRepository } from '../DataAccess/WaiverRepository.js';
import {
  alreadyRegisteredEmail,
  confirmMicrosoftEmail,
  inviteEmail,
  passwordLink,
  resetPasswordEmail,
  signUpEmail,
} from './accountEmails.js';
import { requireCompleteAccount } from './permissions.js';
import { detailsOf, hasAllDetails, isMinor, type PersonalDetails } from './personalDetails.js';
import { ServiceError } from './ServiceError.js';
import { isValidSignature } from './waiverRules.js';

const { INVITE_LINK_HOURS, PASSWORD_LINK_HOURS, SESSION_DAYS } = ApiConfig.AccountConfig;
const HOUR_MS = 60 * 60 * 1000;

/** The signed-in person, as the rest of the program sees them. */
export interface Account {
  id: number;
  email: string;
  fullName: string | null;
  role: AccountRole;
  details: PersonalDetails;
  /** False until the person has given everything the club must know about them. */
  hasDetails: boolean;
  hasSignedWaiver: boolean;
  hasPassword: boolean;
  ssoProviders: SsoProvider[];
}

export interface NewSession {
  token: string;
  expiresAt: Date;
}

/**
 * The rules for accounts. One rule decides most of the others: only a person who
 * has proved they own an email can get into the account that has it. So a password
 * is only ever chosen through an emailed link, and never at sign-up.
 */
export class AccountService {
  constructor(
    private readonly database: SqlServerClient,
    private readonly accounts: AccountRepository,
    private readonly waivers: WaiverRepository,
    private readonly email: Pick<EmailClient, 'send'>,
  ) {}

  /** The account of a session cookie, or null if it is missing, wrong or expired. */
  async findSignedIn(sessionToken: string | undefined): Promise<Account | null> {
    if (!sessionToken) return null;
    return this.database.transaction(async (manager) => {
      const account = await this.accounts.findBySession(manager, hashSecret(sessionToken));
      if (!account) return null;
      return {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        role: account.role,
        details: detailsOf(account),
        hasDetails: hasAllDetails(account),
        hasSignedWaiver: isValidSignature(
          account,
          await this.waivers.findLatest(manager, account.id),
        ),
        hasPassword: account.passwordHash !== null,
        ssoProviders: await this.accounts.listProviders(manager, account.id),
      };
    });
  }

  /**
   * Start an account with an email. The result is the same whether or not the
   * email is taken, so nobody can use this to find out who is a member.
   */
  async signUp(email: string): Promise<void> {
    const message = await this.database.transaction(async (manager) => {
      const account =
        (await this.accounts.findByEmail(manager, email)) ??
        (await this.accounts.create(manager, { email, fullName: null, role: 'member' }));
      const token = await this.issueToken(manager, account, 'setPassword', PASSWORD_LINK_HOURS);
      log.info('Sign-up', { accountId: account.id, isTaken: account.emailVerifiedAt !== null });
      return account.emailVerifiedAt
        ? alreadyRegisteredEmail(email, token)
        : signUpEmail(email, token);
    });
    await this.email.send(message);
  }

  /** Save what the club must know about a person. They give it themselves. */
  async saveDetails(
    actor: Account,
    details: PersonalDetails & { fullName: string; dateOfBirth: string },
  ): Promise<void> {
    // An adult has no guardian, so the club does not keep one for them.
    const changes = isMinor(details.dateOfBirth)
      ? details
      : { ...details, guardianName: null, guardianPhone: null };
    if (isMinor(details.dateOfBirth) && !(details.guardianName && details.guardianPhone)) {
      throw new ServiceError('guardianRequired');
    }
    await this.database.transaction((manager) => this.accounts.update(manager, actor.id, changes));
    log.info('Details saved', { accountId: actor.id });
  }

  /** Create an account for someone else. Staff and admins only. */
  async invite(actor: Account, person: { email: string; fullName: string }): Promise<void> {
    if (actor.role === 'member') throw new ServiceError('notAllowed');
    requireCompleteAccount(actor);
    const message = await this.database.transaction(async (manager) => {
      let account = await this.accounts.findByEmail(manager, person.email);
      if (account?.emailVerifiedAt) throw new ServiceError('accountExists');
      if (account) {
        await this.accounts.update(manager, account.id, { fullName: person.fullName });
      } else {
        account = await this.accounts.create(manager, { ...person, role: 'member' });
      }
      const token = await this.issueToken(manager, account, 'setPassword', INVITE_LINK_HOURS);
      log.info('Invite', { accountId: account.id, invitedBy: actor.id });
      return inviteEmail(person.email, token);
    });
    await this.email.send(message);
  }

  /** Email a link to choose a new password. Does nothing if there is no such account. */
  async requestPasswordReset(email: string): Promise<void> {
    const message = await this.database.transaction(async (manager): Promise<Email | null> => {
      const account = await this.accounts.findByEmail(manager, email);
      if (!account) {
        log.info('Password reset for an unknown email');
        return null;
      }
      log.info('Password reset', { accountId: account.id });
      const token = await this.issueToken(manager, account, 'setPassword', PASSWORD_LINK_HOURS);
      return resetPasswordEmail(email, token, account.fullName === null);
    });
    // Not awaited: waiting only when the account exists would show that it does.
    if (message) {
      void this.email.send(message).catch((error: unknown) => {
        log.error('Password reset email not sent', { error });
      });
    }
  }

  /** Choose a password through an emailed link, which also proves the email. Signs the person in. */
  async setPassword(input: {
    token: string;
    password: string;
    fullName?: string;
  }): Promise<NewSession> {
    const passwordHash = await hashPassword(input.password);
    return this.database.transaction(async (manager) => {
      const account = await this.accounts.takeToken(
        manager,
        hashSecret(input.token),
        'setPassword',
      );
      if (!account) throw new ServiceError('badLink');
      const fullName = input.fullName ?? account.fullName;
      if (!fullName) throw new ServiceError('nameRequired');

      await this.claimEmail(manager, account);
      await this.accounts.update(manager, account.id, { passwordHash, fullName });
      // Whoever else is signed in may be the reason for the change.
      await this.accounts.removeSessions(manager, account.id);
      log.info('Password set', { accountId: account.id });
      return this.startSession(manager, account.id);
    });
  }

  /** Confirm the email of an account that was started with Microsoft. */
  async confirmEmail(token: string): Promise<void> {
    await this.database.transaction(async (manager) => {
      const account = await this.accounts.takeToken(manager, hashSecret(token), 'confirmEmail');
      if (!account) throw new ServiceError('badLink');
      await this.accounts.update(manager, account.id, { emailVerifiedAt: new Date() });
      await this.accounts.removeTokens(manager, account.id);
      log.info('Email confirmed', { accountId: account.id });
    });
  }

  async signIn(email: string, password: string): Promise<NewSession> {
    const account = await this.database.transaction((manager) =>
      this.accounts.findByEmail(manager, email),
    );
    const isRight = await verifyPassword(password, account?.passwordHash ?? null);
    if (!account?.emailVerifiedAt || !isRight) {
      const reason = !account ? 'unknownEmail' : account.passwordHash ? 'wrongPassword' : 'noPassword';
      log.warn('Sign-in failed', { accountId: account?.id, reason });
      throw new ServiceError('wrongLogin');
    }
    log.info('Signed in', { accountId: account.id, with: 'password' });
    return this.database.transaction((manager) => this.startSession(manager, account.id));
  }

  async signOut(sessionToken: string): Promise<void> {
    await this.database.transaction((manager) =>
      this.accounts.removeSession(manager, hashSecret(sessionToken)),
    );
  }

  /**
   * Sign in with Google or Microsoft, creating the account the first time.
   * Gives null if the person must first confirm their email through a link.
   */
  async signInWithSso(identity: SsoIdentity): Promise<NewSession | null> {
    const result = await this.database.transaction(async (manager) => {
      const known = await this.accounts.findByIdentity(
        manager,
        identity.provider,
        identity.subject,
      );
      const { provider } = identity;
      if (known?.emailVerifiedAt) {
        log.info('Signed in', { accountId: known.id, with: provider });
        return this.startSession(manager, known.id);
      }
      if (known) return this.confirmationFor(manager, known);

      const { email, fullName } = identity;
      if (!email) throw new ServiceError('ssoNoEmail');
      let account = await this.accounts.findByEmail(manager, email);

      if (!identity.isEmailVerified) {
        // The provider's word is not enough to open an account that already exists.
        if (account) throw new ServiceError('ssoEmailInUse');
        account = await this.accounts.create(manager, { email, fullName, role: 'member' });
        await this.addIdentity(manager, account, identity);
        log.info('Account created, waiting for its email to be confirmed', {
          accountId: account.id,
          with: provider,
        });
        return this.confirmationFor(manager, account);
      }

      account ??= await this.accounts.create(manager, { email, fullName, role: 'member' });
      await this.claimEmail(manager, account);
      if (!account.fullName) await this.accounts.update(manager, account.id, { fullName });
      await this.addIdentity(manager, account, identity);
      log.info('Signed in for the first time with SSO', { accountId: account.id, with: provider });
      return this.startSession(manager, account.id);
    });
    if ('token' in result) return result;
    await this.email.send(result);
    return null;
  }

  /** Let a signed-in person also use Google or Microsoft from now on. */
  async connectSso(actor: Account, identity: SsoIdentity): Promise<void> {
    await this.database.transaction(async (manager) => {
      const owner = await this.accounts.findByIdentity(
        manager,
        identity.provider,
        identity.subject,
      );
      if (owner?.id === actor.id) return;
      if (owner) throw new ServiceError('ssoInUse');
      await this.addIdentity(manager, actor, identity);
      log.info('SSO connected', { accountId: actor.id, with: identity.provider });
    });
  }

  /**
   * Make someone an admin, creating their account if they have none. Only for the
   * command line. Gives the link to choose a password, or null if they can sign in already.
   */
  async createAdmin(person: { email: string; fullName: string }): Promise<string | null> {
    return this.database.transaction(async (manager) => {
      const role = 'admin';
      let account = await this.accounts.findByEmail(manager, person.email);
      if (account?.emailVerifiedAt) {
        await this.accounts.update(manager, account.id, { role });
        log.info('Role changed', { accountId: account.id, role });
        return null;
      }
      if (account) {
        // A stranger may have started this account. Nothing of theirs may lead into an admin's.
        await this.accounts.removeIdentities(manager, account.id);
        await this.accounts.removeTokens(manager, account.id);
        await this.accounts.update(manager, account.id, { fullName: person.fullName, role });
      } else {
        account = await this.accounts.create(manager, { ...person, role });
      }
      const token = await this.issueToken(manager, account, 'setPassword', PASSWORD_LINK_HOURS);
      log.info('Admin created', { accountId: account.id });
      return passwordLink(token, false);
    });
  }

  /** Give someone any role. Only for the command line. */
  async setRole(email: string, role: AccountRole): Promise<boolean> {
    return this.database.transaction(async (manager) => {
      const account = await this.accounts.findByEmail(manager, email);
      if (!account?.emailVerifiedAt) return false;
      await this.accounts.update(manager, account.id, { role });
      log.info('Role changed', { accountId: account.id, role });
      return true;
    });
  }

  /**
   * The person has proved that they own the account's email. If nobody had before,
   * an SSO login that is already on the account may be a stranger's, so it goes.
   */
  private async claimEmail(manager: EntityManager, account: AccountTable): Promise<void> {
    if (!account.emailVerifiedAt) {
      await this.accounts.removeIdentities(manager, account.id);
      await this.accounts.update(manager, account.id, { emailVerifiedAt: new Date() });
    }
    await this.accounts.removeTokens(manager, account.id);
  }

  private addIdentity(
    manager: EntityManager,
    account: { id: number },
    { provider, subject }: SsoIdentity,
  ): Promise<void> {
    return this.accounts.addIdentity(manager, { provider, subject, accountId: account.id });
  }

  private async confirmationFor(manager: EntityManager, account: AccountTable): Promise<Email> {
    const token = await this.issueToken(manager, account, 'confirmEmail', PASSWORD_LINK_HOURS);
    return confirmMicrosoftEmail(account.email, token);
  }

  private async issueToken(
    manager: EntityManager,
    account: { id: number },
    purpose: AccountTokenPurpose,
    hours: number,
  ): Promise<string> {
    const token = createSecret();
    await this.accounts.addToken(manager, {
      tokenHash: hashSecret(token),
      purpose,
      accountId: account.id,
      expiresAt: new Date(Date.now() + hours * HOUR_MS),
    });
    return token;
  }

  private async startSession(manager: EntityManager, accountId: number): Promise<NewSession> {
    const token = createSecret();
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * HOUR_MS);
    await this.accounts.addSession(manager, { tokenHash: hashSecret(token), accountId, expiresAt });
    return { token, expiresAt };
  }
}
