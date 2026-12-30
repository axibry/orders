// A preset is a JSON file: which parts exist, plus the numbers that stretch them.
// The tables below are the only list of settings. Defaults, validation, sliders and random presets all read them.
import { mix, random } from './math.ts';
import { isObject, readNumber, readNumbers, Mistake, unknownKeys, whole, type Raw, type Setting, type Table, type Values } from './settings.ts';

// Lengths are in neck radii.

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
  reach: [1, 0.2, 3, 'how far the tip may project; 1 stops at the line from bead to abacus edge'],
  standoff: [0, 0, 0.15, 'extra gap between the leaf and whatever it lies against'],
  // The character of the leaf that fills it.
  base: [0.9, 0.3, 1, 'width at the foot, as a share of the widest point'],
  widest: [0.7, 0.1, 0.97, 'where along the leaf it is widest'],
  tip: [0.7, 0, 1, 'outline of the tip, from pointed (0) to round (1)'],
  splay: [0, 0, 1, 'how much the leaf widens as it leans out; at 1, tips stay as close to each other as feet'],
  hollow: [0, -0.12, 0.12, 'shape of the face: hollow above 0, bulging below'],
  rim: [0, 0, 0.08, 'width of a flat border round a hollow face; 0 leaves it out'],
  arch: [0.25, 0, 0.8, 'how far the sides droop where the leaf turns over, as a share of its half width'],
  rib: [0, 0, 0.08, 'height of the midrib; 0 leaves it out'],
  thick: [0.06, 0.02, 0.12, 'how far the leaf stands out from what it lies against'],
  blunt: [0, 0, 1, 'how the leaf ends: 0 thins out to an edge, 1 swells to three times its thickness and is cut off'],
  turnStart: [0.75, 0.3, 0.97, 'where along the leaf the turn begins; delayed if the tip would not fit'],
  turn: [140, 0, 300, 'how far the tip turns, in degrees: 90 is level, 180 points down'],
  tightness: [1.6, 1, 4, 'an even curl at 1; higher saves the curl for the end of the turn'],
  hang: [0, 0, 0.6, 'share of the turned part that hangs straight once the turn is done'],
  vary: [0, 0, 1, 'how much each leaf differs from the next, as if carved by hand'],
  // What a nested leaf is made of. Its outline and its curve are those of the plain leaf above. It has no rim and no blunt end.
  lobes: [0, 0, 5, 'lobes on each side, which make the leaf an acanthus; 0 leaves it plain'],
  leaflets: [5, 3, 7, 'leaflets in each lobe'],
  leafletTip: [0.2, 0, 1, 'outline of the leaflets, from pointed and Greek (0) to round and Roman (1)'],
  cut: [0.4, 0.1, 0.8, 'how deep the lobes are cut into leaflets'],
  waist: [0.15, 0, 0.3, 'how far the leaflets draw together between the foot and the lobes, as a share of the half width'],
  pipes: [0.03, 0, 0.06, 'height of the pipes, the ridges that run down from the eyes between the lobes; 0 leaves them out'],
} as const satisfies Table;

export const moldingSettings = {
  h: [0.1, 0.02, 0.6, 'height'],
  from: [0, -0.4, 0.4, 'overhang at the bottom edge, from the half width'],
  to: [0, -0.4, 0.4, 'overhang at the top edge; same as `from` if left out'],
} as const satisfies Table;

export const abacusSettings = {
  half: [1.36, 0.7, 2, 'half the width of the square'],
} as const satisfies Table;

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

const seedSetting: Setting = [1, 0, 2 ** 31, 'picks the small differences that `vary` makes'];

const defaultMoldings = [
  { type: 'flat', h: 0.13 },
  { type: 'ovolo', h: 0.1, from: 0, to: 0.075 },
  { type: 'flat', h: 0.05, from: 0.09 },
];

/** Check a raw preset and fill in its defaults. If something is wrong with it, throws a Mistake that lists every problem, not only the first. */
export function readPreset(raw: Raw): Preset {
  const problems: string[] = [];
  const numbers = <T extends Table>(at: string, given: unknown, table: T, others?: string[]) => readNumbers(at, given, table, problems, others);
  const text = (at: string, value: unknown) => {
    if (value !== undefined && typeof value !== 'string') problems.push(`${at}: expected text`);
    return typeof value === 'string' ? value : '';
  };

  // Structural choices that have only one option so far.
  const only = (at: string, value: unknown, option: unknown) => {
    if (value !== undefined && value !== option) problems.push(`${at}: only ${JSON.stringify(option)} exists so far`);
  };

  unknownKeys('', raw, ['title', 'note', 'seed', 'core', 'bell', 'bead', 'rings', 'volutes', 'abacus'], problems);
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
    seed: readNumber('seed', raw.seed, seedSetting, problems),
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
  if (problems.length) throw new Mistake(problems.join('\n'));
  return preset;
}

/**
 * A preset with every number picked at random, however odd the result. For finding settings that break something.
 * Each number has a random sequence of its own, so a new setting leaves all others as they were.
 */
export function randomPreset(seed: number): Raw {
  const pick = (at: string, table: Table) =>
    Object.fromEntries(
      Object.entries(table).map(([key, [normal, min, max]]) => {
        const next = randomFor(`${seed} ${at}${key}`);
        // What is off unless asked for stays off half of the time, because that is a case of its own.
        if (normal === min && next() < 0.5) return [key, min];
        return [key, whole.has(key) ? Math.round(mix(min, max, next())) : Number(mix(min, max, next()).toFixed(3))];
      }),
    );
  const rings = 1 + Math.floor(randomFor(`${seed} rings`)() * 3);
  return { title: `Random ${seed}`, seed, bell: pick('bell.', bellSettings), rings: Array.from({ length: rings }, (_, i) => pick(`rings.${i}.`, ringSettings)) };
}

/** Repeatable random numbers that belong to a name (FNV-1a). */
const randomFor = (name: string) => random([...name].reduce((hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), 0x01000193), 0x811c9dc5));
