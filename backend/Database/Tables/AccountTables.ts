import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Staff can create accounts for other people. Admins can also choose who is staff. */
export type AccountRole = 'member' | 'staff' | 'admin';
export type Sex = 'female' | 'male' | 'x';
export type SsoProvider = 'google' | 'microsoft';
export type AccountTokenPurpose = 'setPassword' | 'confirmEmail';

/** One row for each person. */
@Entity('account')
export class AccountTable {
  @PrimaryGeneratedColumn({ type: 'int' })
  id!: number;

  /** Always lower case. */
  @Index({ unique: true })
  @Column({ type: 'nvarchar', length: 254 })
  email!: string;

  /** Null until the person proves they own the email. They cannot sign in before that. */
  @Column({ type: 'datetimeoffset', nullable: true })
  emailVerifiedAt!: Date | null;

  /** Null until a person who signed up by email finishes setting up. */
  @Column({ type: 'nvarchar', length: 100, nullable: true })
  fullName!: string | null;

  /** Null for a person who only uses Google or Microsoft. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  passwordHash!: string | null;

  @Column({ type: 'varchar', length: 20 })
  role!: AccountRole;

  // What the club must know about everyone. The details below are null until the
  // person gives them, which they must do before they can use their account.

  /** As YYYY-MM-DD. */
  @Column({ type: 'date', nullable: true })
  dateOfBirth!: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  sex!: Sex | null;

  @Column({ type: 'nvarchar', length: 200, nullable: true })
  street!: string | null;

  @Column({ type: 'nvarchar', length: 100, nullable: true })
  city!: string | null;

  /** Two letters, such as AB. */
  @Column({ type: 'char', length: 2, nullable: true })
  province!: string | null;

  /** As T2X 1Y4. */
  @Column({ type: 'char', length: 7, nullable: true })
  postalCode!: string | null;

  @Column({ type: 'nvarchar', length: 100, nullable: true })
  emergencyName!: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  emergencyPhone!: string | null;

  /** Only for a person who was a minor when they gave their details. */
  @Column({ type: 'nvarchar', length: 100, nullable: true })
  guardianName!: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  guardianPhone!: string | null;

  @Column({ type: 'datetimeoffset' })
  createdAt!: Date;
}

/** A Google or Microsoft login that belongs to an account. */
@Entity('accountIdentity')
export class AccountIdentityTable {
  @PrimaryColumn({ type: 'varchar', length: 20 })
  provider!: SsoProvider;

  /** The provider's permanent id for the person. Case matters, so it is compared as binary. */
  @PrimaryColumn({ type: 'varchar', length: 255, collation: 'Latin1_General_100_BIN2' })
  subject!: string;

  @Index()
  @Column({ type: 'int' })
  accountId!: number;

  @ManyToOne(() => AccountTable, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'accountId' })
  account?: AccountTable;
}

/** A signed-in browser. Holds a hash, so a leaked table cannot be used to sign in. */
@Entity('accountSession')
export class AccountSessionTable {
  @PrimaryColumn({ type: 'char', length: 64 })
  tokenHash!: string;

  @Index()
  @Column({ type: 'int' })
  accountId!: number;

  @ManyToOne(() => AccountTable, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'accountId' })
  account?: AccountTable;

  @Column({ type: 'datetimeoffset' })
  expiresAt!: Date;
}

/** A single-use link sent by email. Also stored as a hash. */
@Entity('accountToken')
export class AccountTokenTable {
  @PrimaryColumn({ type: 'char', length: 64 })
  tokenHash!: string;

  @Column({ type: 'varchar', length: 20 })
  purpose!: AccountTokenPurpose;

  @Index()
  @Column({ type: 'int' })
  accountId!: number;

  @ManyToOne(() => AccountTable, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'accountId' })
  account?: AccountTable;

  @Column({ type: 'datetimeoffset' })
  expiresAt!: Date;
}
