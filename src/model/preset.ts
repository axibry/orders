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

export const moldingTypes = ['flat', 'ovolo', 'cavetto'] as const;

/** One table for each plan. */
export const abacusSettings = {
  square: {
    half: [1.36, 0.7, 2, 'half the width of the square'],
  },
  oblong: {
    half: [1.36, 0.7, 3, 'half the width from side to side'],
    deep: [1.2, 0.7, 2, 'half the width from front to back'],
  },
  concave: {
    half: [1.54, 0.9, 2.2, 'half the width, up to where the sides meet in the corners'],
    curve: [0.35, 0.05, 0.6, 'how far the sides curve in'],
    cut: [0.12, 0, 0.5, 'width of the cut corners; 0 leaves them pointed'],
  },
} as const satisfies Record<string, Table>;

export const flowerSettings = {
  size: [0.28, 0.1, 0.5, 'radius of the flower in the middle of each side; smaller if the abacus is too low for it'],
  petals: [6, 4, 16, 'number of its petals'],
} as const satisfies Table;

export const echinusSettings = {
  height: [0.36, 0.1, 0.8, 'height of the cushion'],
  out: [0.2, 0.05, 0.6, 'how far it swells out'],
  eggs: [0, 0, 32, 'eggs carved into it, with darts between them; 0 leaves it plain'],
} as const satisfies Table;

export const blockSettings = {
  height: [0.6, 0.2, 4, 'height of the block'],
  half: [1.15, 0.5, 2.5, 'half its width from side to side; joined volutes have their eyes under its ends, and those that stand apart have their foot between them'],
  deep: [1.1, 0.5, 2, 'half its width from front to back'],
} as const satisfies Table;

/** What all volutes have. Most lengths are shares of the radius, so that a volute keeps its looks at any size. */
const spiralSettings = ([radius, least, most]: [number, number, number], turns: number, power: number) =>
  ({
    radius: [radius, least, most, 'from the middle of the eye to the edge of the volute, where its spiral begins; smaller if there is no room'],
    turns: [turns, 1.25, 4, 'how often the band winds round'],
    power: [power, 1, 3.5, 'how the turns draw together: evenly at 1; the higher, the sooner'],
    eye: [0.17, 0.06, 0.4, 'radius of the eye, as a share of the radius'],
    edge: [0.07, 0.02, 0.2, 'width of the raised edge where the spiral begins, as a share of the radius; it has a spiral of its own, and narrows on the way in'],
    rounds: [1, 1, 3, 'rounds that the raised edge is carved into'],
    hollow: [0.2, -0.3, 0.4, 'depth of the channel between the edges, as a share of its width; below 0 it bulges'],
    boss: [0.5, 0, 1, 'how far the eye bulges, as a share of its own radius'],
  }) satisfies Record<string, Setting>;

/** One table for each way to attach volutes. */
export const voluteSettings = {
  /** Aeolic: they stand side by side on the block, with a palmette between them. */
  apart: {
    ...spiralSettings([1.6, 0.5, 2.5], 2.5, 1.5),
    gap: [0.09, 0.01, 0.4, 'half the space between the two volutes, where the palmette is rooted, as a share of the radius'],
    leaves: [5, 0, 11, 'leaves of the palmette, besides the two that lie on the volutes; 0 leaves it out'],
  },
  /** Ionic: one band joins them across the top of the block. */
  joined: {
    ...spiralSettings([0.84, 0.2, 1.6], 3.6, 2.9),
    waist: [0.3, 0, 0.6, 'how much the bolsters, the rolls at the sides, narrow in the middle'],
    straps: [3, 0, 6, 'bands tied round their middle'],
    leaves: [4, 0, 7, 'leaves of the small palmettes that fill the corners beside the volutes; 0 leaves them out'],
  },
  /** Corinthian: they spring from eight stalks between the leaves, two for each corner of the abacus and two for the middle of each side. */
  stalks: {
    ...spiralSettings([0.23, 0.08, 0.4], 2, 1.6),
    rise: [0.52, 0.2, 0.8, 'height of the stalks, up to where they open, as a share of the bell'],
    reach: [0.9, 0.5, 1, 'how far the volutes reach out toward the corners of the abacus'],
    helix: [0.85, 0, 1.2, 'size of the helices, the volutes beside the middle of each side, as a share of the others; 0 leaves them out'],
    leaves: [7, 0, 9, 'leaflets on the leaves from which the volutes spring; 0 leaves those out'],
  },
} as const satisfies Record<string, Table>;

/** One table for each kind of creature. Creatures stand where volutes would. */
export const creatureSettings = {
  /** Persian: the front halves of two bulls, back to back. The top of the block is the saddle between their heads, in which the beam lies. */
  bull: {
    rise: [1, 0.7, 1.4, 'how high the heads stand above the saddle'],
    tuck: [0, -25, 2, 'how far the heads are drawn in, in degrees; below 0 they reach out'],
    horns: [1, 0, 1.6, 'length of the horns; 0 leaves them out'],
    locks: [0.125, 0.08, 0.25, 'width of each lock of hair: the wider, the fewer there are, and the larger their curls'],
    mane: [0.36, 0, 0.55, 'length of the locks on the neck and along the saddle; 0 leaves them out'],
    beard: [0.38, 0, 0.55, 'length of those beside the jaw; 0 leaves them out'],
    collar: [0.28, 0, 0.4, 'width of the collar; 0 leaves it out'],
    studs: [6, 0, 10, 'studs on each side of the collar'],
  },
} as const satisfies Record<string, Table>;

type OneOf<T extends Record<string, Table>, Key extends string> = { [K in keyof T]: Record<Key, K> & Values<T[K]> }[keyof T];

export type Bell = Values<typeof bellSettings>;
export type Bead = Values<typeof beadSettings>;
export type Ring = Values<typeof ringSettings>;
export type Echinus = Values<typeof echinusSettings>;
export type Block = Values<typeof blockSettings>;
export type Spiral = Values<ReturnType<typeof spiralSettings>>;
export type Volutes = OneOf<typeof voluteSettings, 'attach'>;
export type Creatures = OneOf<typeof creatureSettings, 'kind'>;
export type Molding = Values<typeof moldingSettings> & { type: (typeof moldingTypes)[number] };
export type Flower = Values<typeof flowerSettings>;
type Planned = OneOf<typeof abacusSettings, 'plan'>;
export type Abacus = Planned & { moldings: Molding[]; flower: Flower | null };

/** A preset with every default filled in. What is null is left out of the capital. */
export interface Preset {
  title: string;
  note: string;
  seed: number;
  /** Lathed, or with an oblong block on top. */
  core: 'lathed' | 'oblong';
  bell: Bell | null;
  bead: Bead | null;
  rings: Ring[];
  echinus: Echinus | null;
  block: Block | null;
  volutes: Volutes | null;
  creatures: Creatures | null;
  abacus: Abacus | null;
}

/** A table and the path of its settings. If a choice of kind decides whether it applies, `kind` is that choice. */
interface TableAt {
  at: string;
  table: Table;
  kind?: string;
}

const kinds = (at: string, tables: Record<string, Table>): TableAt[] => Object.entries(tables).map(([kind, table]) => ({ at, table, kind }));

/** Every table there is. */
export const allTables: TableAt[] = [
  { at: 'bell.', table: bellSettings },
  { at: 'bead.', table: beadSettings },
  { at: 'rings.0.', table: ringSettings },
  { at: 'echinus.', table: echinusSettings },
  { at: 'block.', table: blockSettings },
  ...kinds('volutes.', voluteSettings),
  ...kinds('creatures.', creatureSettings),
  ...kinds('abacus.', abacusSettings),
  { at: 'abacus.flower.', table: flowerSettings },
  { at: 'abacus.moldings.0.', table: moldingSettings },
];

/** The tables that a preset uses, each with a title and the values it has there. */
export function tablesIn({ bell, bead, rings, echinus, block, volutes, creatures, abacus }: Preset): (TableAt & { title: string; values: object })[] {
  const all: [title: string, at: string, table: Table, values: object | null | undefined][] = [
    ['Bell', 'bell.', bellSettings, bell],
    ['Bead', 'bead.', beadSettings, bead],
    ...rings.map((ring, i): (typeof all)[number] => [`Ring ${i}`, `rings.${i}.`, ringSettings, ring]),
    ['Echinus', 'echinus.', echinusSettings, echinus],
    ['Block', 'block.', blockSettings, block],
    [`Volutes, ${volutes?.attach}`, 'volutes.', voluteSettings[volutes?.attach ?? 'apart'], volutes],
    [`Creatures, ${creatures?.kind}`, 'creatures.', creatureSettings[creatures?.kind ?? 'bull'], creatures],
    [`Abacus, ${abacus?.plan}`, 'abacus.', abacusSettings[abacus?.plan ?? 'square'], abacus],
    ['Flower', 'abacus.flower.', flowerSettings, abacus?.flower],
    ...(abacus?.moldings ?? []).map((molding, i): (typeof all)[number] => [`Molding ${i}, ${molding.type}`, `abacus.moldings.${i}.`, moldingSettings, molding]),
  ];
  return all.flatMap(([title, at, table, values]) => (values ? [{ title, at, table, values }] : []));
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
  /** A structural choice. */
  const oneOf = <T extends string>(at: string, value: unknown, options: readonly T[]): T => {
    if (!options.includes(value as T)) problems.push(`${at}: expected ${options.map((option) => JSON.stringify(option)).join(' or ')}`);
    return options.includes(value as T) ? (value as T) : options[0];
  };
  /** A part whose choice of kind decides which settings it has. The kind alone will do: "square" is short for { "plan": "square" }. */
  const kindOf = <T>(at: string, given: unknown, key: string, tables: Record<string, Table>, others: string[] = []) => {
    const all: Raw = typeof given === 'string' ? { [key]: given } : isObject(given) ? given : {};
    const kind = oneOf(`${at}.${key}`, all[key], Object.keys(tables));
    return { all, values: { [key]: kind, ...numbers(`${at}.`, all, tables[kind], [key, ...others]) } as T };
  };

  unknownKeys('', raw, ['title', 'note', 'seed', 'core', 'bell', 'bead', 'rings', 'echinus', 'block', 'volutes', 'creatures', 'abacus'], problems);

  const volutes = raw.volutes ? kindOf<Volutes>('volutes', raw.volutes, 'attach', voluteSettings).values : null;
  const creatures = raw.creatures ? kindOf<Creatures>('creatures', raw.creatures, 'kind', creatureSettings).values : null;
  const onBlock = volutes !== null && volutes.attach !== 'stalks';
  const core = raw.core === undefined ? (onBlock || creatures ? 'oblong' : 'lathed') : oneOf('core', raw.core, ['lathed', 'oblong']);
  if (creatures && volutes) problems.push('creatures: they stand where the volutes are. Set one of the two to null');
  if (creatures && core === 'lathed') problems.push('creatures: they take the place of a block: "core": "oblong"');
  if (onBlock && core === 'lathed') problems.push(`volutes: when they are ${volutes.attach}, they need a block to lie on: "core": "oblong"`);
  if (volutes && !onBlock && (core === 'oblong' || raw.bell === null)) problems.push('volutes: stalks need a bell to grow on, and "core": "lathed"');
  if (raw.block && core === 'lathed') problems.push('block: only a capital with "core": "oblong" has one');

  if (raw.rings !== undefined && !Array.isArray(raw.rings)) problems.push('rings: expected a list of rings of leaves');
  const rings = Array.isArray(raw.rings) ? raw.rings : [];
  if (rings.length && raw.bell === null) problems.push('rings: leaves need a bell to grow on, and here there is none');

  const readAbacus = (given: unknown): Abacus => {
    const { all, values } = kindOf<Planned>('abacus', isObject(given) ? { plan: 'square', ...given } : given, 'plan', abacusSettings, ['moldings', 'flower']);
    const moldings = all.moldings === undefined ? defaultMoldings : Array.isArray(all.moldings) ? all.moldings : [];
    if (!moldings.length) problems.push('abacus.moldings: expected a list with at least one molding');
    return {
      ...values,
      flower: all.flower ? numbers('abacus.flower.', all.flower, flowerSettings) : null,
      moldings: moldings.map((given: unknown, i) => {
        const at = `abacus.moldings.${i}.`;
        const type = isObject(given) ? given.type : undefined;
        if (!moldingTypes.includes(type as Molding['type'])) problems.push(`${at}type: expected one of ${moldingTypes.join(', ')}`);
        const values = numbers(at, given, moldingSettings, ['type']);
        if (!isObject(given) || given.to === undefined) values.to = values.from;
        return { ...values, type: type as Molding['type'] };
      }),
    };
  };

  const preset: Preset = {
    title: text('title', raw.title),
    note: text('note', raw.note),
    seed: readNumber('seed', raw.seed, seedSetting, problems),
    core,
    bell: raw.bell === null ? null : numbers('bell.', raw.bell, bellSettings),
    bead: raw.bead === null ? null : numbers('bead.', raw.bead, beadSettings),
    rings: rings.map((ring, i) => numbers(`rings.${i}.`, ring, ringSettings)),
    echinus: raw.echinus ? numbers('echinus.', raw.echinus, echinusSettings) : null,
    block: core === 'oblong' ? numbers('block.', raw.block ?? undefined, blockSettings) : null,
    volutes,
    creatures,
    abacus: raw.abacus === null ? null : readAbacus(raw.abacus ?? {}),
  };
  if (problems.length) throw new Mistake(problems.join('\n'));
  return preset;
}

/**
 * A preset with every number picked at random, however odd the result. For finding settings that break something.
 * Half of them are no more than a bell with leaves and an abacus. The others mix whatever parts there are.
 * Each choice has a random sequence of its own, so a new setting leaves all others as they were.
 */
export function randomPreset(seed: number): Raw {
  const pick = (at: string, table: Table): Raw =>
    Object.fromEntries(
      Object.entries(table).map(([key, [normal, min, max]]) => {
        const next = randomFor(`${seed} ${at}${key}`);
        // What is off unless asked for stays off half of the time, because that is a case of its own.
        if (normal === min && next() < 0.5) return [key, min];
        return [key, whole.has(key) ? Math.round(mix(min, max, next())) : Number(mix(min, max, next()).toFixed(3))];
      }),
    );
  const chance = (what: string) => randomFor(`${seed} ${what}`)();
  const oneOf = <T>(what: string, options: T[]) => options[Math.floor(chance(what) * options.length)];
  const rings = 1 + Math.floor(chance('rings') * 3);
  const plain: Raw = { title: `Random ${seed}`, seed, bell: pick('bell.', bellSettings), rings: Array.from({ length: rings }, (_, i) => pick(`rings.${i}.`, ringSettings)) };
  if (chance('mixed') < 0.5) return plain;

  const attach = oneOf('volutes', [undefined, ...(Object.keys(voluteSettings) as Volutes['attach'][])]);
  const core = attach === 'apart' || attach === 'joined' ? 'oblong' : 'lathed';
  // Creatures take the place of some volutes on a block. The beam lies between their heads, without an abacus.
  const kind = core === 'oblong' && chance('creatures') < 0.3 ? oneOf('creature', Object.keys(creatureSettings) as Creatures['kind'][]) : undefined;
  const plan = kind ? undefined : oneOf('abacus', core === 'oblong' ? [undefined, ...(Object.keys(abacusSettings) as Abacus['plan'][])] : (Object.keys(abacusSettings) as Abacus['plan'][]));
  return {
    ...plain,
    ...(core === 'oblong' && { core, block: pick('block.', blockSettings), ...(chance('bell') < 0.5 && { bell: null, rings: [] }) }),
    bead: pick('bead.', beadSettings),
    ...(chance('echinus') < 0.5 && { echinus: pick('echinus.', echinusSettings) }),
    ...(kind ? { creatures: { kind, ...pick('creatures.', creatureSettings[kind]) } } : attach && { volutes: { attach, ...pick('volutes.', voluteSettings[attach]) } }),
    abacus: plan ? { plan, ...pick('abacus.', abacusSettings[plan]), ...(chance('flower') < 0.5 && { flower: pick('abacus.flower.', flowerSettings) }) } : null,
  };
}

/** Repeatable random numbers that belong to a name (FNV-1a). */
const randomFor = (name: string) => random([...name].reduce((hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), 0x01000193), 0x811c9dc5));
