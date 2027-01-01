// Settings as data: tables of numbers that can be read, checked, explained and changed by path.

/** Default, smallest, largest, and what the setting does. */
export type Setting = readonly [def: number, min: number, max: number, help: string];
export type Table = Record<string, Setting>;
export type Values<T extends Table> = { -readonly [K in keyof T]: number };

/** Settings as written in a file or on a command line, before they are checked. */
export type Raw = { [key: string]: unknown };

/** Settings that count things, so they must be whole numbers. */
export const whole = new Set(['count', 'seed', 'lobes', 'leaflets', 'leaves', 'rounds', 'straps', 'eggs', 'petals', 'studs', 'sides', 'rows', 'rays', 'strands', 'steps', 'stairs', 'mirror', 'cuts', 'flutes', 'reels', 'legs', 'foils', 'fold', 'columns', 'spray']);

/** Something is wrong with what was asked for, not with the code. The message says what, one problem to a line. */
export class Mistake extends Error {
  name = 'Mistake';
}

export const isObject = (x: unknown): x is Raw => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Read a whole table, filling in defaults. `others` names keys that are allowed but read elsewhere. */
export function readNumbers<T extends Table>(at: string, given: unknown, table: T, problems: string[], others: string[] = []) {
  if (given !== undefined && !isObject(given)) problems.push(`${at.slice(0, -1)}: expected an object`);
  const source = isObject(given) ? given : {};
  unknownKeys(at, source, [...Object.keys(table), ...others], problems);
  return Object.fromEntries(Object.entries(table).map(([key, setting]) => [key, readNumber(at + key, source[key], setting, problems)])) as Values<T>;
}

export function readNumber(at: string, value: unknown, [def, min, max]: Setting, problems: string[]) {
  if (value === undefined) return def;
  const integer = whole.has(at.split('.').at(-1)!);
  if (typeof value !== 'number' || !Number.isFinite(value) || (integer && !Number.isInteger(value))) {
    problems.push(`${at}: expected a ${integer ? 'whole ' : ''}number, got ${JSON.stringify(value)}`);
  } else if (value < min || value > max) {
    problems.push(`${at}: ${value} is outside ${min} to ${max}`);
  } else return value;
  return def;
}

export function unknownKeys(at: string, given: Raw, names: string[], problems: string[]) {
  for (const key of Object.keys(given)) {
    if (names.includes(key)) continue;
    const near = nearest(key, names);
    problems.push(`${at}${key}: no such setting${near ? `; did you mean ${near}?` : `. Known here: ${names.join(', ')}`}`);
  }
}

/** Parts that can be written as one word, such as "abacus": "square", and the setting that this word stands for. */
const shorthands: Record<string, string> = { abacus: 'plan', volutes: 'attach', creatures: 'kind' };

/** Change one setting by its path, such as `rings.1.turnStart`. Returns a copy, which still has to be checked. */
export function withSetting(raw: Raw, path: string, value: unknown): Raw {
  const copy = structuredClone(raw);
  const keys = path.split('.');
  let at: any = copy;
  for (const [i, key] of keys.slice(0, -1).entries()) {
    // A shorthand has to become an object before a number can go inside it.
    if (typeof at[key] === 'string' && shorthands[key]) at[key] = { [shorthands[key]]: at[key] };
    if (at[key] === undefined && !Array.isArray(at)) at[key] = {};
    if (typeof at[key] !== 'object' || at[key] === null) {
      const where = keys.slice(0, i + 1).join('.');
      throw new Mistake(`${path}: there is no ${where}${Array.isArray(at) ? ` (the list has ${at.length})` : ''}`);
    }
    at = at[key];
  }
  at[keys.at(-1)!] = value;
  return copy;
}

function nearest(word: string, options: string[]) {
  const distance = (a: string, b: string) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  };
  const [best] = options.map((o) => ({ o, d: distance(word.toLowerCase(), o.toLowerCase()) })).sort((a, b) => a.d - b.d);
  return best && best.d <= Math.max(2, word.length / 3) ? best.o : undefined;
}
