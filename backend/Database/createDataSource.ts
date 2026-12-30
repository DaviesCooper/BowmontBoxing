import path from 'node:path';
import { DataSource } from 'typeorm';
import { SharedConfig } from '../Configuration/SharedConfig.js';
import { TABLES } from './Tables/index.js';

const config = SharedConfig.DatabaseConfig;

/** The connection settings, shared by the API and the migrations. */
export function createDataSource(): DataSource {
  return new DataSource({
    type: 'mssql',
    host: config.HOST,
    port: config.PORT,
    username: config.USER,
    password: config.PASSWORD,
    database: config.NAME,
    connectionTimeout: config.CONNECT_TIMEOUT_MS,
    pool: { min: 0, idleTimeoutMillis: config.IDLE_TIMEOUT_MS },
    options: { encrypt: true, trustServerCertificate: config.TRUST_SERVER_CERTIFICATE },
    entities: TABLES,
    migrations: [path.join(import.meta.dirname, '../Migrations/versions/*.{js,ts}')],
    // Migrations own the schema. The API never changes it.
    synchronize: false,
  });
}
