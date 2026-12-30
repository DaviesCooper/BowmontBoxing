import { type EntityManager, LessThanOrEqual, MoreThan } from 'typeorm';
import {
  AccountIdentityTable,
  type AccountRole,
  AccountSessionTable,
  AccountTable,
  AccountTokenTable,
  type AccountTokenPurpose,
  type SsoProvider,
} from '../../Database/Tables/AccountTables.js';

/** The queries for accounts, their SSO identities, their sessions and their emailed links. */
export class AccountRepository {
  findByEmail(manager: EntityManager, email: string): Promise<AccountTable | null> {
    return manager.findOneBy(AccountTable, { email });
  }

  findById(manager: EntityManager, id: number): Promise<AccountTable | null> {
    return manager.findOneBy(AccountTable, { id });
  }

  list(manager: EntityManager): Promise<AccountTable[]> {
    return manager.find(AccountTable, {
      order: { fullName: 'ASC', email: 'ASC' },
    });
  }

  async findByIdentity(
    manager: EntityManager,
    provider: SsoProvider,
    subject: string,
  ): Promise<AccountTable | null> {
    const identity = await manager.findOne(AccountIdentityTable, {
      where: { provider, subject },
      relations: { account: true },
    });
    return identity?.account ?? null;
  }

  async findBySession(manager: EntityManager, tokenHash: string): Promise<AccountTable | null> {
    const session = await manager.findOne(AccountSessionTable, {
      where: { tokenHash, expiresAt: MoreThan(new Date()) },
      relations: { account: true },
    });
    return session?.account ?? null;
  }

  create(
    manager: EntityManager,
    account: { email: string; fullName: string | null; role: AccountRole },
  ): Promise<AccountTable> {
    return manager.save(AccountTable, {
      ...account,
      dateOfBirth: null,
      sex: null,
      street: null,
      city: null,
      province: null,
      postalCode: null,
      emergencyName: null,
      emergencyPhone: null,
      guardianName: null,
      guardianPhone: null,
      emailVerifiedAt: null,
      passwordHash: null,
      createdAt: new Date(),
    });
  }

  async update(
    manager: EntityManager,
    accountId: number,
    changes: Partial<Omit<AccountTable, 'id'>>,
  ): Promise<void> {
    await manager.update(AccountTable, { id: accountId }, changes);
  }

  /** Also deletes the account's sessions, links and SSO identities. */
  async remove(manager: EntityManager, accountId: number): Promise<void> {
    await manager.delete(AccountTable, { id: accountId });
  }

  async listProviders(manager: EntityManager, accountId: number): Promise<SsoProvider[]> {
    const identities = await manager.findBy(AccountIdentityTable, { accountId });
    return [...new Set(identities.map((identity) => identity.provider))];
  }

  async addIdentity(manager: EntityManager, identity: AccountIdentityTable): Promise<void> {
    await manager.insert(AccountIdentityTable, identity);
  }

  async removeIdentities(manager: EntityManager, accountId: number): Promise<void> {
    await manager.delete(AccountIdentityTable, { accountId });
  }

  /** Add a session, and clear out the account's expired ones. */
  async addSession(manager: EntityManager, session: AccountSessionTable): Promise<void> {
    await manager.delete(AccountSessionTable, {
      accountId: session.accountId,
      expiresAt: LessThanOrEqual(new Date()),
    });
    await manager.insert(AccountSessionTable, session);
  }

  async removeSession(manager: EntityManager, tokenHash: string): Promise<void> {
    await manager.delete(AccountSessionTable, { tokenHash });
  }

  async removeSessions(manager: EntityManager, accountId: number): Promise<void> {
    await manager.delete(AccountSessionTable, { accountId });
  }

  async addToken(manager: EntityManager, token: AccountTokenTable): Promise<void> {
    await manager.insert(AccountTokenTable, token);
  }

  /** Use up an emailed link and give its account, or null if it is wrong, used or expired. */
  async takeToken(
    manager: EntityManager,
    tokenHash: string,
    purpose: AccountTokenPurpose,
  ): Promise<AccountTable | null> {
    const token = await manager.findOne(AccountTokenTable, {
      where: { tokenHash, purpose, expiresAt: MoreThan(new Date()) },
      relations: { account: true },
    });
    if (!token?.account) return null;
    // Two requests can both read the row. Only one of them deletes it.
    const { affected } = await manager.delete(AccountTokenTable, { tokenHash });
    return affected ? token.account : null;
  }

  async removeTokens(manager: EntityManager, accountId: number): Promise<void> {
    await manager.delete(AccountTokenTable, { accountId });
  }
}
