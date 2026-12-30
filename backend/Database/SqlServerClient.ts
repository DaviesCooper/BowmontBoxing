import { setTimeout as sleep } from 'node:timers/promises';
import { type DataSource, type EntityManager, QueryFailedError } from 'typeorm';
import { SharedConfig } from '../Configuration/SharedConfig.js';
import { log } from '../Utils/loggingHelpers.js';
import { createDataSource } from './createDataSource.js';

const config = SharedConfig.DatabaseConfig;

function isWakingUp(error: unknown): boolean {
  const cause = error instanceof QueryFailedError ? error.driverError : error;
  return (
    cause instanceof Error &&
    cause.name === 'ConnectionError' &&
    (('code' in cause && cause.code === 'ETIMEOUT') ||
      /not currently available/i.test(cause.message))
  );
}

/** The one way the rest of the program talks to the database. Connects on first use. */
export class SqlServerClient {
  private connecting: Promise<unknown> | undefined;

  constructor(private readonly dataSource: DataSource = createDataSource()) {}

  /**
   * Run `work` in one transaction: it commits if `work` succeeds and rolls back
   * if it throws. If the database is paused, this waits for it to wake up and
   * calls `work` again, so keep emails, payments and the like out of `work`.
   */
  transaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.whenAwake(() => this.dataSource.transaction(work));
  }

  /** Apply every migration that has not run yet, and give their names. */
  async migrate(): Promise<string[]> {
    const applied = await this.whenAwake(() =>
      this.dataSource.runMigrations({ transaction: 'each' }),
    );
    return applied.map((migration) => migration.name);
  }

  async close(): Promise<void> {
    await this.connecting?.catch(() => undefined);
    if (this.dataSource.isInitialized) await this.dataSource.destroy();
    this.connecting = undefined;
  }

  private async connect(): Promise<void> {
    this.connecting ??= this.dataSource.initialize().then(
      () => log.info('Database connected', { host: config.HOST, database: config.NAME }),
      (error: unknown) => {
        this.connecting = undefined;
        throw error;
      },
    );
    await this.connecting;
  }

  private async whenAwake<T>(work: () => Promise<T>): Promise<T> {
    const start = Date.now();
    const deadline = start + config.WAKE_TIMEOUT_MS;
    let retries = 0;
    for (;;) {
      try {
        await this.connect();
        const result = await work();
        if (retries) log.info('Database is awake', { retries, ms: Date.now() - start });
        return result;
      } catch (error) {
        if (!isWakingUp(error) || Date.now() + config.WAKE_RETRY_DELAY_MS > deadline) throw error;
        if (retries++ === 0) log.warn('Database is not answering yet, probably waking up', { error });
        await sleep(config.WAKE_RETRY_DELAY_MS);
      }
    }
  }
}
