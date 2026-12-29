// A preset is a JSON file: which parts exist, plus the numbers that stretch them.
// The tables below are the only list of settings. Defaults, validation, sliders and random presets all read them.

/** Default, smallest, largest, and what the setting does. Lengths are in neck radii. */
export type Setting = readonly [def: number, min: number, max: number, help: string];
type Table = Record<string, Setting>;
type Values<T extends Table> = { -readonly [K in keyof T]: number };

export const bellSettings = {
  height: [1.75, 0.8, 3, 'height of the bell, from the bead to the abacus'],
  neck: [0.93, 0.8, 1, 'radius at the foot, tucked inside the bead'],
  taper: [0.1, 0, 0.3, 'straight widening from foot to lip'],
  flare: [0.16, 0, 0.6, 'extra widening that curves out toward the lip'],
  power: [4, 1, 8, 'how late the flare begins'],
} as const satisfies Table;

export const beadSettings = {
  size: [0.15, 0.06, 0.3, 'height of the bead'],
  count: [1, 1, 5, 'beads stacked one on another'],
} as const satisfies Table;

export const ringSettings = {
  // The slot: where a leaf may go.
  count: [16, 3, 40, 'leaves in the ring; any whole number'],
  offset: [0, 0, 1, 'turns the ring by this many steps; 0.5 puts leaves between those of another ring'],
  share: [0.95, 0.2, 1, 'leaf width as a share of its step round the ring; at 1, neighbours touch'],
  rise: [0.92, 0.2, 1, 'height of the leaf as a share of the bell'],
  reach: [1, 0.2, 2, 'how far the tip may project; 1 stops at the line from bead to abacus edge'],
  standoff: [0, 0, 0.15, 'extra gap between the leaf and whatever it lies against'],
  // The character of the leaf that fills it.
  base: [0.9, 0.3, 1, 'width at the foot, as a share of the widest point'],
  widest: [0.7, 0.1, 0.9, 'where along the leaf it is widest'],
  tip: [0.7, 0, 1, 'outline of the tip, from pointed (0) to round (1)'],
  hollow: [0, -0.12, 0.12, 'shape of the face: hollow above 0, bulging below'],
  rib: [0, 0, 0.08, 'height of the midrib; 0 leaves it out'],
  thick: [0.06, 0.02, 0.12, 'how far the leaf stands out from what it lies against'],
  turnStart: [0.75, 0.3, 0.97, 'where along the leaf the turn begins; delayed if the tip would not fit'],
  turn: [140, 0, 300, 'how far the tip turns, in degrees: 90 is level, 180 points down'],
  tightness: [1.6, 1, 4, 'an even curl at 1; higher saves the curl for the tip'],
  vary: [0, 0, 1, 'how much each leaf differs from the next, as if carved by hand'],
} as const satisfies Table;

export const moldingSettings = {
  h: [0.1, 0.02, 0.6, 'height'],
  from: [0, -0.4, 0.4, 'overhang at the bottom edge, from the half width'],
  to: [0, -0.4, 0.4, 'overhang at the top edge; same as `from` if left out'],
} as const satisfies Table;

export const abacusSettings = {
  half: [1.36, 0.9, 2, 'half the width of the square'],
} as const satisfies Table;

/** Settings that count things, so they must be whole numbers. */
export const whole = new Set(['count', 'seed']);

export const moldingTypes = ['flat', 'ovolo', 'cavetto'] as const;

export type Bell = Values<typeof bellSettings>;
export type Bead = Values<typeof beadSettings>;
export type Ring = Values<typeof ringSettings>;
export type Molding = Values<typeof moldingSettings> & { type: (typeof moldingTypes)[number] };
export type Abacus = { plan: 'square'; half: number; moldings: Molding[] };

/** A preset with every default filled in. */
export interface Preset {
  title: string;
  note: string;
  seed: number;
  bell: Bell;
  bead: Bead | null;
  rings: Ring[];
  abacus: Abacus;
}

/** A preset as written in its file, before defaults. */
export type RawPreset = { [key: string]: unknown };

const defaultMoldings = [
  { type: 'flat', h: 0.13 },
  { type: 'ovolo', h: 0.1, from: 0, to: 0.075 },
  { type: 'flat', h: 0.05, from: 0.09 },
];

export class PresetError extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(`This preset has ${problems.length} problem${problems.length > 1 ? 's' : ''}:\n  ${problems.join('\n  ')}`);
    this.name = 'PresetError';
    this.problems = problems;
  }
}

/** Check a raw preset and fill in its defaults. Throws a PresetError that lists every problem, not only the first. */
export function readPreset(raw: RawPreset): Preset {
  const problems: string[] = [];
  const isObject = (x: unknown): x is RawPreset => typeof x === 'object' && x !== null && !Array.isArray(x);

  const known = (at: string, given: RawPreset, names: string[]) => {
    for (const key of Object.keys(given)) {
      if (names.includes(key)) continue;
      const near = nearest(key, names);
      problems.push(`${at}${key}: no such setting${near ? `; did you mean ${near}?` : `. Known here: ${names.join(', ')}`}`);
    }
  };

  const numbers = <T extends Table>(at: string, given: unknown, table: T, others: string[] = []) => {
    if (given !== undefined && !isObject(given)) problems.push(`${at.slice(0, -1)}: expected an object`);
    const source = isObject(given) ? given : {};
    known(at, source, [...Object.keys(table), ...others]);
    const out: Record<string, number> = {};
    for (const [key, setting] of Object.entries(table)) out[key] = number(at + key, source[key], setting);
    return out as Values<T>;
  };

  const number = (at: string, value: unknown, [def, min, max]: Setting) => {
    if (value === undefined) return def;
    const integer = whole.has(at.split('.').at(-1)!);
    if (typeof value !== 'number' || !Number.isFinite(value) || (integer && !Number.isInteger(value))) {
      problems.push(`${at}: expected a ${integer ? 'whole ' : ''}number, got ${JSON.stringify(value)}`);
    } else if (value < min || value > max) {
      problems.push(`${at}: ${value} is outside ${min} to ${max}`);
    } else return value;
    return def;
  };

  const text = (at: string, value: unknown) => {
    if (value !== undefined && typeof value !== 'string') problems.push(`${at}: expected text`);
    return typeof value === 'string' ? value : '';
  };

  // Structural choices that have only one option so far.
  const only = (at: string, value: unknown, option: unknown) => {
    if (value !== undefined && value !== option) problems.push(`${at}: only ${JSON.stringify(option)} exists so far`);
  };

  known('', raw, ['title', 'note', 'seed', 'core', 'bell', 'bead', 'rings', 'volutes', 'abacus']);
  only('core', raw.core, 'lathed');
  only('volutes', raw.volutes, null);

  const rings = Array.isArray(raw.rings) ? raw.rings : [];
  if (!rings.length) problems.push('rings: expected a list with at least one ring of leaves');

  const abacus = typeof raw.abacus === 'string' ? { plan: raw.abacus } : isObject(raw.abacus) ? raw.abacus : {};
  only('abacus.plan', abacus.plan, 'square');
  const moldings = abacus.moldings === undefined ? defaultMoldings : Array.isArray(abacus.moldings) ? abacus.moldings : [];
  if (!moldings.length) problems.push('abacus.moldings: expected a list with at least one molding');

  const preset: Preset = {
    title: text('title', raw.title),
    note: text('note', raw.note),
    seed: number('seed', raw.seed, [1, 0, 2 ** 31, '']),
    bell: numbers('bell.', raw.bell, bellSettings),
    bead: raw.bead === null ? null : numbers('bead.', raw.bead, beadSettings),
    rings: rings.map((ring, i) => numbers(`rings.${i}.`, ring, ringSettings)),
    abacus: {
      plan: 'square',
      half: numbers('abacus.', abacus, abacusSettings, ['plan', 'moldings']).half,
      moldings: moldings.map((given: unknown, i) => {
        const at = `abacus.moldings.${i}.`;
        const type = isObject(given) ? given.type : undefined;
        if (!moldingTypes.includes(type as Molding['type'])) problems.push(`${at}type: expected one of ${moldingTypes.join(', ')}`);
        const values = numbers(at, given, moldingSettings, ['type']);
        if (!isObject(given) || given.to === undefined) values.to = values.from;
        return { ...values, type: type as Molding['type'] };
      }),
    },
  };
  if (problems.length) throw new PresetError(problems);
  return preset;
}

/** Change one setting by its path, such as `rings.1.turnStart`. Returns a copy; the result still has to pass readPreset. */
export function withSetting(raw: RawPreset, path: string, value: unknown): RawPreset {
  const copy = structuredClone(raw);
  const keys = path.split('.');
  let at: any = copy;
  for (const [i, key] of keys.slice(0, -1).entries()) {
    // A shorthand such as "abacus": "square" has to become an object before a number can go inside it.
    if (typeof at[key] === 'string' && key === 'abacus') at[key] = { plan: at[key] };
    if (at[key] === undefined && !Array.isArray(at)) at[key] = {};
    if (typeof at[key] !== 'object' || at[key] === null) {
      const where = keys.slice(0, i + 1).join('.');
      throw new PresetError([`${path}: there is no ${where}${Array.isArray(at) ? ` (the list has ${at.length})` : ''}`]);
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
