import { parseBooleanArg, parseChoiceArg, parseIntArg, parseStringArg } from '../Utils/envHelpers.js';

/** The Docker image sets this. Local runs, Docker Compose included, are not production. */
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

/**
 * The configuration that every entry point needs. Read once, at import, so a
 * missing variable stops the program before it does anything.
 *
 * Code on the migrate path (Commands/migrate, Migrations/env and what they import)
 * uses this module and never ApiConfig, so migrating needs only these variables.
 */
export const SharedConfig = {
  IS_PRODUCTION,

  DatabaseConfig: {
    HOST: parseStringArg('DATABASE_HOST'),
    PORT: parseIntArg('DATABASE_PORT', 1433),
    USER: parseStringArg('DATABASE_USER'),
    PASSWORD: parseStringArg('DATABASE_PASSWORD'),
    NAME: parseStringArg('DATABASE_NAME'),

    /** True only for the local container, whose certificate is self-signed. */
    TRUST_SERVER_CERTIFICATE: parseBooleanArg('DATABASE_TRUST_SERVER_CERTIFICATE', false),

    CONNECT_TIMEOUT_MS: 15_000,

    /** An open connection stops the free Azure SQL database from pausing, so idle ones close. */
    IDLE_TIMEOUT_MS: 30_000,

    /** A paused database rejects connections while it wakes, which can take about a minute. */
    WAKE_TIMEOUT_MS: 90_000,
    WAKE_RETRY_DELAY_MS: 3_000,
  },

  LoggingConfig: {
    /** At debug, the log holds the links that are emailed. Never use it in production. */
    LEVEL: parseChoiceArg(
      'LOG_LEVEL',
      ['debug', 'info', 'warn', 'error', 'silent'],
      IS_PRODUCTION ? 'info' : 'debug',
    ),

    /** JSON can be searched by field in Azure. Text is easier to read in a terminal. */
    FORMAT: parseChoiceArg('LOG_FORMAT', ['json', 'text'], IS_PRODUCTION ? 'json' : 'text'),
  },
} as const;
