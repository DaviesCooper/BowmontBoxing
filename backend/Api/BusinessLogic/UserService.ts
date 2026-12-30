import { WAIVER } from '../../Configuration/waiver.js';
import type { SqlServerClient } from '../../Database/SqlServerClient.js';
import type { AccountRole, AccountTable, SsoProvider } from '../../Database/Tables/AccountTables.js';
import type { WaiverSigner } from '../../Database/Tables/WaiverTables.js';
import type { StorageClient } from '../../Storage/StorageClient.js';
import { log } from '../../Utils/loggingHelpers.js';
import type { AccountRepository } from '../DataAccess/AccountRepository.js';
import type { WaiverRepository } from '../DataAccess/WaiverRepository.js';
import type { Account } from './AccountService.js';
import { requireAdmin } from './permissions.js';
import { detailsOf, hasAllDetails, type PersonalDetails } from './personalDetails.js';
import { ServiceError } from './ServiceError.js';
import { isValidSignature } from './waiverRules.js';
import { describeSignature, type SignedWaiver, waiverFolder } from './WaiverService.js';

/** A row of the users table. It says whether personal details are missing, but not what they are. */
export interface UserSummary {
  id: number;
  email: string;
  fullName: string | null;
  role: AccountRole;
  /** Whether the person has proved that the email is theirs. They cannot sign in before that. */
  isConfirmed: boolean;
  hasDetails: boolean;
  /** Null if they have not signed the waiver, or have to sign it again. */
  waiverSignedAt: Date | null;
  createdAt: Date;
}

export interface UserWithDetails extends UserSummary {
  details: PersonalDetails;
}

export interface User extends UserWithDetails {
  hasPassword: boolean;
  ssoProviders: SsoProvider[];
  /** The waiver they signed last, even if they have to sign again. */
  waiver: SignedWaiver | null;
  /** The ones before that, newest first. */
  earlierWaivers: { id: number; title: string; signedAt: Date }[];
}

export interface StaffChange {
  accountId: number;
  isStaff: boolean;
}

type Signature = { version: string; signedBy: WaiverSigner; signedAt: Date };

function summarize(account: AccountTable, signature: Signature | null = null): UserSummary {
  return {
    id: account.id,
    email: account.email,
    fullName: account.fullName,
    role: account.role,
    isConfirmed: account.emailVerifiedAt !== null,
    hasDetails: hasAllDetails(account),
    waiverSignedAt: isValidSignature(account, signature) ? signature!.signedAt : null,
    createdAt: account.createdAt,
  };
}

/** What admins can see and do about other people's accounts. */
export class UserService {
  constructor(
    private readonly database: SqlServerClient,
    private readonly accounts: AccountRepository,
    private readonly waivers: WaiverRepository,
    private readonly storage: Pick<StorageClient, 'deleteAll'>,
  ) {}

  async list(actor: Account): Promise<UserSummary[]> {
    requireAdmin(actor);
    return this.database.transaction(async (manager) => {
      const signatures = await this.waivers.listLatest(manager, WAIVER.version);
      const accounts = await this.accounts.list(manager);
      return accounts.map((account) => summarize(account, signatures.get(account.id)));
    });
  }

  /** The chosen people with their personal details, for a spreadsheet. */
  async export(actor: Account, accountIds: number[]): Promise<UserWithDetails[]> {
    requireAdmin(actor);
    const chosen = new Set(accountIds);
    const users = await this.database.transaction(async (manager) => {
      const signatures = await this.waivers.listLatest(manager, WAIVER.version);
      const accounts = await this.accounts.list(manager);
      return accounts
        .filter((account) => chosen.has(account.id))
        .map((account) => ({
          ...summarize(account, signatures.get(account.id)),
          details: detailsOf(account),
        }));
    });
    log.info('Users exported', { exportedBy: actor.id, count: users.length });
    return users;
  }

  async find(actor: Account, accountId: number): Promise<User> {
    requireAdmin(actor);
    return this.database.transaction(async (manager) => {
      const account = await this.accounts.findById(manager, accountId);
      if (!account) throw new ServiceError('noSuchAccount');
      const signature = await this.waivers.findLatest(manager, accountId);
      return {
        ...summarize(account, signature),
        waiver: describeSignature(account, signature),
        earlierWaivers: signature
          ? await this.waivers.listBefore(manager, accountId, signature.id)
          : [],
        details: detailsOf(account),
        hasPassword: account.passwordHash !== null,
        ssoProviders: await this.accounts.listProviders(manager, accountId),
      };
    });
  }

  /**
   * Delete accounts for good, with their details and signed waivers, and sign the people
   * out. Deletes all of them or none. Never an admin's.
   */
  async remove(actor: Account, accountIds: number[]): Promise<void> {
    requireAdmin(actor);
    const ids = [...new Set(accountIds)];
    await this.database.transaction(async (manager) => {
      for (const accountId of ids) {
        const account = await this.accounts.findById(manager, accountId);
        if (!account) throw new ServiceError('noSuchAccount');
        if (account.role === 'admin') throw new ServiceError('notAllowed');
        await this.accounts.remove(manager, accountId);
      }
    });
    for (const accountId of ids) {
      log.info('Account deleted', { accountId, deletedBy: actor.id });
      // The account is gone already, so a failure here must not look like nothing happened.
      await this.storage.deleteAll(waiverFolder(accountId)).catch((error) => {
        log.error('Waiver files of a deleted account were left behind', { accountId, error });
      });
    }
  }

  /** Make members staff, or staff members. Saves every change or none. Never on an admin. */
  async setStaff(actor: Account, changes: StaffChange[]): Promise<void> {
    requireAdmin(actor);
    await this.database.transaction(async (manager) => {
      for (const { accountId, isStaff } of changes) {
        const account = await this.accounts.findById(manager, accountId);
        if (!account?.emailVerifiedAt) throw new ServiceError('noSuchAccount');
        if (account.role === 'admin') throw new ServiceError('notAllowed');
        await this.accounts.update(manager, accountId, { role: isStaff ? 'staff' : 'member' });
      }
    });
    for (const { accountId, isStaff } of changes) {
      const role = isStaff ? 'staff' : 'member';
      log.info('Role changed', { accountId, role, changedBy: actor.id });
    }
  }
}
