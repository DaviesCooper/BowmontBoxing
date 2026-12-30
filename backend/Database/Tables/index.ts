import {
  AccountIdentityTable,
  AccountSessionTable,
  AccountTable,
  AccountTokenTable,
} from './AccountTables.js';
import { WaiverSignatureTable } from './WaiverTables.js';

/**
 * Every table class. TypeORM only knows the tables listed here: one that is left
 * out is treated as deleted when a migration is generated.
 */
export const TABLES: Function[] = [
  AccountTable,
  AccountIdentityTable,
  AccountSessionTable,
  AccountTokenTable,
  WaiverSignatureTable,
];
