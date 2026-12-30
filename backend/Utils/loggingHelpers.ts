import { AsyncLocalStorage } from 'node:async_hooks';
import { SharedConfig } from '../Configuration/SharedConfig.js';

const { FORMAT, LEVEL } = SharedConfig.LoggingConfig;
const LEVELS = ['debug', 'info', 'warn', 'error', 'silent'];

type Level = 'debug' | 'info' | 'warn' | 'error';
type Fields = Record<string, unknown>;

/** Fields that go on every line written while one request is handled. */
const context = new AsyncLocalStorage<Fields>();

export function withLogContext<T>(fields: Fields, work: () => T): T {
  return context.run(fields, work);
}

/** A database or email error can quote the address it failed on. */
function hideEmails(value: unknown): unknown {
  return typeof value === 'string' ? value.replace(/[^\s@()<>'"]+@[^\s@()<>'"]+/g, '[email]') : value;
}

/**
 * The parts of an error that are safe to log. The rest can hold secrets: an SSO
 * error, for one, carries the person's claims, and a query error its parameters.
 */
function describeError(error: unknown): unknown {
  if (!(error instanceof Error)) return hideEmails(String(error));
  const extra = error as Error & Fields;
  return {
    name: error.name,
    message: hideEmails(error.message),
    code: extra.code,
    // What Google or Microsoft say is wrong, such as invalid_client.
    providerError: extra.error,
    providerMessage: hideEmails(extra.error_description),
    stack: error.stack?.split('\n').filter((line) => /^\s+at /.test(line)).map((line) => line.trim()),
    cause: error.cause === undefined ? undefined : describeError(error.cause),
  };
}

function formatText(time: string, level: Level, message: string, fields: Fields): string {
  const { error, ...rest } = fields;
  const pairs = Object.entries(rest)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => ` ${key}=${typeof value === 'string' && /^[^\s"=]+$/.test(value) ? value : JSON.stringify(value)}`);
  const line = `${time.slice(11, 23)} ${level.toUpperCase().padEnd(5)} ${message}${pairs.join('')}`;
  return error === undefined ? line : `${line}\n${JSON.stringify(error, null, 2)}`;
}

function write(level: Level, message: string, fields: Fields = {}): void {
  if (LEVELS.indexOf(level) < LEVELS.indexOf(LEVEL)) return;
  const time = new Date().toISOString();
  const all: Fields = { ...context.getStore(), ...fields };
  if ('error' in all) all.error = describeError(all.error);
  console.log(
    FORMAT === 'json'
      ? JSON.stringify({ time, level, message, ...all })
      : formatText(time, level, message, all),
  );
}

/**
 * The program's log. Never put a password, a token, a cookie, a query string or an
 * email address in it. Say who by `accountId`. The one exception is the emailed
 * links, at debug level, which is for development only.
 */
export const log = {
  debug: (message: string, fields?: Fields) => write('debug', message, fields),
  info: (message: string, fields?: Fields) => write('info', message, fields),
  warn: (message: string, fields?: Fields) => write('warn', message, fields),
  error: (message: string, fields?: Fields) => write('error', message, fields),
};
