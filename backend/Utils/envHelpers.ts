/**
 * Read an environment variable as text. Spaces around the value are removed.
 * An absent or empty variable gives the default, or throws if there is none.
 */
export function parseStringArg(argName: string, defaultValue?: string): string {
  const value = process.env[argName]?.trim() || defaultValue;
  if (value === undefined) throw new Error(`Missing required env var: ${argName}`);
  return value;
}

/** Read an environment variable as a whole number. */
export function parseIntArg(argName: string, defaultValue?: number): number {
  const value = parseStringArg(argName, defaultValue?.toString());
  if (!/^-?\d+$/.test(value)) {
    throw new Error(`${argName} was expected to be an integer, got '${value}'`);
  }
  return Number(value);
}

/** Read an environment variable that must be one of a few words. */
export function parseChoiceArg<T extends string>(
  argName: string,
  choices: readonly T[],
  defaultValue?: T,
): T {
  const value = parseStringArg(argName, defaultValue);
  const choice = choices.find((item) => item === value);
  if (!choice) throw new Error(`${argName} was expected to be ${choices.join(' or ')}, got '${value}'`);
  return choice;
}

/** Read an environment variable as true or false. */
export function parseBooleanArg(argName: string, defaultValue?: boolean): boolean {
  const value = parseStringArg(argName, defaultValue?.toString()).toLowerCase();
  if (['true', 'yes', '1'].includes(value)) return true;
  if (['false', 'no', '0'].includes(value)) return false;
  throw new Error(`${argName} was expected to be true or false, got '${value}'`);
}
