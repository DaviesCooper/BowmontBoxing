import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AccountTable } from './AccountTables.js';

export type WaiverSigner = 'self' | 'guardian';

/** One signing of the waiver. Rows are only ever added, so they show who agreed to what, and when. */
@Entity('waiverSignature')
export class WaiverSignatureTable {
  @PrimaryGeneratedColumn({ type: 'int' })
  id!: number;

  @Index()
  @Column({ type: 'int' })
  accountId!: number;

  @ManyToOne(() => AccountTable, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'accountId' })
  account?: AccountTable;

  /** Which wording was signed. See Configuration/waiver.ts. */
  @Column({ type: 'varchar', length: 40 })
  version!: string;

  @Column({ type: 'nvarchar', length: 200 })
  title!: string;

  /** The whole signed document as JSON (FilledBlock[]): its exact wording, answers and drawings. */
  @Column({ type: 'nvarchar', length: 'max' })
  blocks!: string;

  /** The name of the member it is for, as it was then. */
  @Column({ type: 'nvarchar', length: 100 })
  memberName!: string;

  /** Who signed: the member, or a minor's guardian. */
  @Column({ type: 'nvarchar', length: 100 })
  signedName!: string;

  @Column({ type: 'varchar', length: 10 })
  signedBy!: WaiverSigner;

  @Column({ type: 'datetimeoffset' })
  signedAt!: Date;
}
