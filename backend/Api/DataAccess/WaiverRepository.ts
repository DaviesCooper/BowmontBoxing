import { type EntityManager, LessThan } from 'typeorm';
import { WaiverSignatureTable } from '../../Database/Tables/WaiverTables.js';

/** The queries for signed waivers. */
export class WaiverRepository {
  /** Gives the id of the new signature. */
  async add(manager: EntityManager, signature: Omit<WaiverSignatureTable, 'id'>): Promise<number> {
    const { identifiers } = await manager.insert(WaiverSignatureTable, signature);
    return identifiers[0]!.id;
  }

  findById(manager: EntityManager, id: number): Promise<WaiverSignatureTable | null> {
    return manager.findOneBy(WaiverSignatureTable, { id });
  }

  findLatest(manager: EntityManager, accountId: number): Promise<WaiverSignatureTable | null> {
    return manager.findOne(WaiverSignatureTable, { where: { accountId }, order: { id: 'DESC' } });
  }

  /** What someone signed before a signature, newest first, without the documents. */
  listBefore(
    manager: EntityManager,
    accountId: number,
    id: number,
  ): Promise<Pick<WaiverSignatureTable, 'id' | 'title' | 'signedAt'>[]> {
    return manager.find(WaiverSignatureTable, {
      select: { id: true, title: true, signedAt: true },
      where: { accountId, id: LessThan(id) },
      order: { id: 'DESC' },
    });
  }

  /** Everyone's last signature, by account, without the document. Of this version only, if given. */
  async listLatest(
    manager: EntityManager,
    version?: string,
  ): Promise<Map<number, Omit<WaiverSignatureTable, 'blocks' | 'account' | 'title' | 'signedName'>>> {
    const signatures = await manager.find(WaiverSignatureTable, {
      select: {
        id: true,
        accountId: true,
        version: true,
        memberName: true,
        signedBy: true,
        signedAt: true,
      },
      where: version === undefined ? {} : { version },
      order: { id: 'ASC' },
    });
    return new Map(signatures.map((signature) => [signature.accountId, signature]));
  }
}
