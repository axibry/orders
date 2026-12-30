// Capitals of peoples who never were. Picked one by one, random settings give capitals that look like nobody's. So a seed does not
// make a capital. It makes a people with habits: a number they count in, a ratio they divide heights by, one kind of leaf, one curl,
// an ornament, a way with moldings, and one idea of what a capital is. Then each period of theirs builds on that idea with those habits.
//
// What comes out is an ordinary preset, so everything that works on those works on a find as well.
import { clamp, mix, randomFor } from './math.ts';
import type { Raw } from './settings.ts';

const { PI, ceil, floor, log, max, min, round, sqrt } = Math;

/** Their first capitals are low and plain, their last ones tall and rich. */
export const periods = ['early', 'high', 'late'] as const;
export type Period = (typeof periods)[number];

export interface People {
  seed: number;
  name: string;
  /** Their habits, in a sentence. */
  habits: string;
}

/** Choices that can be repeated. Each has a name and random numbers of its own, so that a new choice leaves all others as they were. */
const dice = (who: string) => {
  const roll = (what: string) => randomFor(`${who} ${what}`)();
  return {
    between: (what: string, from: number, to: number) => tidy(mix(from, to, roll(what))),
    one: <T>(what: string, options: readonly T[]) => options[floor(roll(what) * options.length)],
    chance: (what: string, share: number) => roll(what) < share,
  };
};
type Dice = ReturnType<typeof dice>;
const tidy = (x: number) => Number(x.toFixed(3));

// ---- Leaves ------------------------------------------------------------------------------------------------------------------

interface LeafKind {
  /** What it is called in the account of their habits. */
  called: string;
  counts: number[];
  /** Leaves that leave gaps between them have another ring look through from behind. */
  gappy: boolean;
  look(d: Dice): Raw;
}

const leafKinds: Record<string, LeafKind> = {
  lotus: {
    called: 'lotus petals', counts: [7, 8, 9, 10, 11, 12], gappy: true,
    look: (d) => ({ share: 1, base: d.between('base', 0.75, 0.95), widest: d.between('widest', 0.35, 0.55), tip: d.between('tip', 0, 0.25), hollow: -d.between('hollow', 0.02, 0.05), rib: d.between('rib', 0.012, 0.03), thick: 0.06, turnStart: d.between('start', 0.78, 0.88), turn: d.between('turn', 30, 95) }),
  },
  tongue: {
    called: 'blunt tongues', counts: [12, 13, 14, 15, 16, 18], gappy: false,
    look: (d) => ({ share: 0.98, base: 1, widest: d.between('widest', 0.82, 0.93), tip: d.between('tip', 0.85, 1), splay: d.between('splay', 0.4, 1), hollow: d.between('hollow', 0.04, 0.07), rim: d.between('rim', 0.025, 0.045), arch: d.between('arch', 0.2, 0.4), blunt: d.one('blunt', [0, 0.5, 1]), turnStart: d.between('start', 0.68, 0.8), turn: d.between('turn', 50, 105) }),
  },
  spoon: {
    called: 'spoon-shaped leaves', counts: [7, 8, 9, 10, 11], gappy: true,
    look: (d) => ({ base: d.between('base', 0.42, 0.62), widest: d.between('widest', 0.72, 0.85), tip: d.between('tip', 0.5, 0.95), hollow: d.one('side', [-1, 1]) * d.between('hollow', 0.02, 0.045), arch: d.between('arch', 0.2, 0.4), rib: d.between('rib', 0.02, 0.05), turnStart: d.between('start', 0.7, 0.8), turn: d.between('turn', 100, 170) }),
  },
  hook: {
    called: 'leaves that curl into hooks', counts: [5, 6, 7, 8, 9], gappy: true,
    look: (d) => ({ reach: d.between('reach', 1.3, 1.8), base: d.between('base', 0.6, 0.8), widest: d.between('widest', 0.28, 0.42), tip: d.between('tip', 0.15, 0.6), thick: d.between('thick', 0.075, 0.095), hollow: d.between('hollow', 0, 0.05), turnStart: d.between('start', 0.55, 0.66), turn: d.between('turn', 215, 280), tightness: d.between('tight', 1, 1.25) }),
  },
  acanthus: {
    called: 'lobed leaves', counts: [5, 6, 7, 8, 9], gappy: true,
    look: (d) => ({ share: 0.93, reach: 1.7, base: 0.92, widest: d.between('widest', 0.2, 0.4), tip: d.between('tip', 0.75, 0.95), hollow: 0.02, arch: 0.5, thick: 0.065, rib: d.between('rib', 0.015, 0.03), turnStart: d.between('start', 0.45, 0.6), turn: d.between('turn', 140, 180), tightness: d.between('tight', 1.8, 2.6), hang: 0.15, lobes: d.one('lobes', [2, 3, 4]), leaflets: d.one('leaflets', [3, 4, 5]), leafletTip: d.between('leafletTip', 0, 0.9), cut: d.between('cut', 0.3, 0.55), waist: d.between('waist', 0.08, 0.2), pipes: 0.03 }),
  },
  reed: {
    called: 'narrow reeds', counts: [16, 18, 20, 22, 24], gappy: false,
    look: (d) => ({ share: 0.97, base: d.between('base', 0.85, 1), widest: d.between('widest', 0.5, 0.75), tip: d.between('tip', 0.2, 0.95), hollow: d.one('side', [-0.03, 0.045]), rib: d.one('rib', [0, 0.02, 0.03]), turnStart: d.between('start', 0.76, 0.86), turn: d.between('turn', 90, 200) }),
  },
  palm: {
    called: 'palm fronds', counts: [7, 8, 9], gappy: true,
    look: (d) => ({ share: 0.98, reach: 1.4, base: d.between('base', 0.4, 0.55), widest: d.between('widest', 0.75, 0.85), tip: d.between('tip', 0.4, 0.8), hollow: -d.between('hollow', 0.03, 0.05), arch: d.between('arch', 0.3, 0.45), rib: d.between('rib', 0.04, 0.06), turnStart: d.between('start', 0.72, 0.8), turn: d.between('turn', 110, 160) }),
  },
};

// ---- A people ----------------------------------------------------------------------------------------------------------------

/** What a capital is to them, in their own words. */
const ideas = {
  cup: 'a cup of leaves',
  bud: 'a bud about to open',
  basket: 'a basket',
  hourglass: 'leaves that hang below and rise above',
  tower: 'cup upon cup',
  bundle: 'a bundle of stems tied with a cord',
  canopy: 'roof upon roof',
  scrolls: 'a scroll that carries the beam',
  branches: 'a tree with two branches',
  grove: 'a grove of stalks',
  beasts: 'two beasts that carry the beam',
} as const;
type Idea = keyof typeof ideas;
/** Some ideas leave more room for invention than others. */
const often: Idea[] = ['cup', 'cup', 'bud', 'bud', 'basket', 'basket', 'hourglass', 'hourglass', 'tower', 'tower', 'bundle', 'bundle', 'canopy', 'canopy', 'scrolls', 'branches', 'branches', 'grove', 'beasts', 'beasts'];

const ratios: [number, string][] = [[1.25, '5 : 4'], [4 / 3, '4 : 3'], [sqrt(2), 'the diagonal of a square to its side'], [1.5, '3 : 2'], [(1 + sqrt(5)) / 2, 'the golden section'], [5 / 3, '5 : 3']];
const numbers = ['', '', '', '', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'elevens', 'twelves', 'thirteens'];
const ornaments = { rosettes: 'rosettes', palmettes: 'palmettes', lotus: 'open flowers', scrolls: 'running scrolls', plait: 'plaited bands', lozenges: 'lozenges', stairs: 'stepped lozenges' } as const;

function habitsOf(seed: number) {
  const d = dice(`lost ${seed}`);
  const idea = d.one('idea', often);
  const kind = d.one('leaf', Object.keys(leafKinds));
  const { counts, look, called, gappy } = leafKinds[kind];
  const count = d.one('count', counts);
  const [ratio, ratioCalled] = d.one('ratio', ratios);
  // Rich beside plain: where they use a second leaf, it is of another sort.
  const other = d.one('other leaf', kind === 'acanthus' ? ['lotus', 'spoon', 'reed'] : kind === 'hook' || kind === 'palm' ? ['lotus', 'reed'] : ['acanthus', 'lotus', 'hook'].filter((x) => x !== kind));
  const partner = kind === 'lotus' ? d.one('partner', ['spoon', 'palm']) : 'lotus';
  return {
    seed, d, idea, kind, called, gappy, count, ratio, ratioCalled,
    /** The number they count in. Every other number goes with it, as far as it can. */
    base: count <= 13 ? count : count === 15 ? 5 : count / 2,
    leaf: look(dice(`lost ${seed} leaf`)),
    other: leafKinds[other].look(dice(`lost ${seed} other leaf`)),
    /** Leaves of another sort stand between theirs, if they like them to take turns. */
    partner: gappy && idea !== 'grove' && idea !== 'bud' && d.chance('take turns', 0.4) ? { called: leafKinds[partner].called, look: leafKinds[partner].look(dice(`lost ${seed} partner`)), rise: d.between('partner rises', 0.74, 0.92) } : undefined,
    wind: idea !== 'grove' && d.chance('winds', 0.22) ? d.one('hand', [-1, 1]) * d.between('wind', 22, 50) : 0,
    curl: { turns: d.between('turns', 1.9, 3.3), power: d.between('power', 1.2, 2.6), eye: d.between('eye', 0.12, 0.28), edge: d.between('edge', 0.05, 0.13), rounds: d.one('rounds', [1, 1, 2]), hollow: d.between('hollow of the curl', -0.2, 0.25), boss: d.between('boss', 0.2, 1) },
    cord: d.one('cord', ['plain', 'plain', 'pearls', 'pearls', 'rope', 'rope'] as const),
    cords: d.one('cords', [1, 1, 1, 2, 3]),
    ornament: d.one('ornament', ['rosettes', 'palmettes', 'lotus', 'scrolls', 'scrolls', 'plait', 'lozenges', 'stairs'] as const),
    shape: d.one('shape', ['trumpet', 'trumpet', 'cone', 'drum', 'pot', 'pot'] as const),
    plan: d.one('plan', ['square', 'square', 'round', 'round', 'many', 'concave'] as const),
    slab: d.one('slab', ['plain', 'steps', 'hollow', 'swell', 'lip'] as const),
  };
}
type Habits = ReturnType<typeof habitsOf>;

export function peopleOf(seed: number): People {
  const h = habitsOf(seed);
  const d = dice(`lost ${seed} name`);
  const name = d.one('start', ['Ash', 'Bel', 'Cad', 'Dor', 'El', 'Hal', 'Ith', 'Kar', 'Lam', 'Mer', 'Nor', 'Ol', 'Per', 'Qed', 'Ras', 'Sel', 'Tam', 'Ur', 'Var', 'Yem', 'Zan'])
    + d.one('middle', ['a', 'e', 'i', 'o', 'u', 'am', 'an', 'ar', 'en', 'er', 'il', 'in', 'on', 'or', 'ul', 'um', 'ur'])
    + d.one('end', ['ba', 'da', 'dis', 'ga', 'ket', 'la', 'lis', 'ma', 'mon', 'na', 'nis', 'ra', 'ret', 'sa', 'tha', 'tis', 'tum', 'va', 'ya']);
  const way = h.wind > 0 ? 'right' : 'left';
  const winding = !h.wind ? '' : h.idea === 'tower' ? ` Their leaves wind to the ${way}, and those of the next cup back again.` : ` All their leaves wind to the ${way}.`;
  return { seed, name, habits: `To them a capital was ${ideas[h.idea]}. They counted in ${numbers[h.base]}, divided heights by ${h.ratioCalled}, carved ${h.called}${h.partner ? ` with ${h.partner.called} between them` : ''}, and loved ${ornaments[h.ornament]}.${winding}` };
}

// ---- Parts of a capital ------------------------------------------------------------------------------------------------------

/** One storey, before it is known what it stands on. */
type Storey = Raw;

/** Put storeys on each other, from the bottom up. */
const stack = (...storeys: Storey[]): Raw => storeys.reduce((on, storey) => ({ ...storey, on }));

/** A share of a length, as they would take it: divided by their ratio as many times as comes nearest. */
const part = (h: Habits, length: number, share: number) => tidy(length / h.ratio ** round(-log(share) / log(h.ratio)));

/** The rings below a storey. Pearls are about as wide as high, and there are as many as go with the number they count in. */
function cordOf(h: Habits, size: number, count = h.cords): Raw {
  const high = tidy(clamp(size / (0.6 * count + 0.4), 0.06, 0.24));
  if (h.cord === 'plain') return { size: high, count };
  const wide = high * (h.cord === 'rope' ? 1.05 : h.d.one('pearl', [1, 1, 1.8]));
  return { size: high, count, cuts: inStep(h, (2 * PI * (1.045 + high / 2)) / wide, 72), ...(h.cord === 'rope' && { twist: (h.wind < 0 ? -1 : 1) * h.d.between('twist', 0.9, 1.4) }) };
}

/** About so many, but in step with the number they count in. */
function inStep(h: Habits, about: number, most: number) {
  const times = about / h.base;
  return clamp(times > 0.75 ? max(1, round(times)) * h.base : round(about), 3, floor(most / h.base) * h.base);
}

function bellOf(h: Habits, height: number, shape: Habits['shape'] | 'bud' | 'basket' = h.shape): Raw {
  const d = dice(`lost ${h.seed} bell`);
  const outline = {
    trumpet: () => ({ taper: d.between('taper', 0.02, 0.08), flare: d.between('flare', 0.25, 0.48), power: d.between('power', 2.5, 5) }),
    cone: () => ({ taper: d.between('steep', 0.18, 0.3), flare: d.between('lip', 0.06, 0.16), power: 4 }),
    drum: () => ({ taper: d.between('taper', 0.03, 0.08), flare: d.between('lip', 0.1, 0.2), power: 6 }),
    pot: () => ({ taper: 0, flare: d.between('flare', 0.18, 0.36), power: 8, bulge: d.between('bulge', 0.18, 0.36), belly: d.between('belly', 0.3, 0.45) }),
    bud: () => ({ taper: 0, flare: 0, bulge: d.between('bulge', 0.24, 0.38), belly: d.between('belly', 0.36, 0.5) }),
    basket: () => ({ taper: d.between('taper', 0.02, 0.1), flare: d.between('lip', 0.06, 0.16), power: 8, bulge: d.between('swell', 0.18, 0.34), belly: d.between('waist', 0.42, 0.62) }),
  }[shape]();
  return { height: tidy(height), neck: 0.95, ...outline, ...(h.wind && { wind: h.wind }) };
}

/** How far a bell reaches out at its lip. */
const lipOf = ({ bell }: Storey) => { const { neck, taper = 0, flare = 0 } = bell as Record<string, number>; return neck + taper + flare; };

interface Leaves {
  tiers: number;
  /** Turns all of them by half a step. */
  odd?: boolean;
  /** The lowest ring is of another sort. */
  mixed?: boolean;
}

/** Rings of leaves, each shorter than the last by their ratio, with the leaves of one between those of the next. `held` can keep them close to the bell. */
function ringsOf(h: Habits, { tiers, odd = false, mixed = false }: Leaves, held = (leaf: Raw) => leaf): Raw[] {
  const top = h.kind === 'acanthus' ? 0.94 : 0.97;
  const least = h.gappy && h.kind !== 'acanthus' && h.kind !== 'hook' ? 2 : 1; // through gaps, another ring looks out from behind
  const [count, step] = [max(least, tiers), min(h.ratio, 1.5)];
  return Array.from({ length: count }, (_, i): Raw => {
    const offset = (i + Number(odd)) % 2 ? 0.5 : 0;
    if (mixed && count > 1 && i === count - 1) return { ...held(h.other), count: h.count > 12 ? ceil(h.count / 2) : h.count, offset, rise: tidy(clamp(top / step ** i / 1.15, 0.28, 0.5)), standoff: 0.02 };
    return { ...held(h.leaf), count: h.count, offset, rise: tidy(top / step ** i), ...(i && { standoff: 0.015 }) };
  });
}

/** Two sorts of leaves that take turns. If there are more tiers, small ones stand at their feet. */
function pairsOf(h: Habits, { tiers, odd = false }: Leaves, held = (leaf: Raw) => leaf): Raw[] {
  const { look, rise } = h.partner!;
  const [here, between] = odd ? [0.5, 0] : [0, 0.5];
  const top = h.kind === 'acanthus' ? 0.94 : 0.97;
  const small = h.kind === 'lotus' ? h.leaf : look;
  return [
    { ...held(h.leaf), count: h.count, share: 0.6, offset: here, rise: top },
    { ...held(look), count: h.count, share: 0.42, offset: between, rise: tidy(top * rise) },
    ...(tiers > 1 ? [{ ...held(small), count: h.count, share: 0.62, offset: here, rise: tidy(clamp(0.7 / h.ratio, 0.4, 0.52)), standoff: 0.015 }] : []),
  ];
}

const leavesOf = (h: Habits, leaves: Leaves, held?: (leaf: Raw) => Raw) => (h.partner ? pairsOf : ringsOf)(h, leaves, held);

/** Leaves that lie close to the bell and only turn at their tips. */
const close = (from: number, turn: number) => (leaf: Raw): Raw => ({ ...leaf, turnStart: max(from, leaf.turnStart as number), turn: min(turn, leaf.turn as number) });

const cup = (h: Habits, height: number, leaves: Leaves): Storey =>
  ({ bell: bellOf(h, height), bead: cordOf(h, part(h, height, 0.12)), rings: leavesOf(h, leaves) });

/** A swelling bell with its leaves still closed round it. */
const bud = (h: Habits, height: number, tiers: number): Storey =>
  ({ bell: bellOf(h, height, 'bud'), bead: cordOf(h, part(h, height, 0.12)), rings: ringsOf(h, { tiers }, close(0.8, 55)) });

/** Round stems side by side. */
const stems = (h: Habits, height: number): Storey => ({
  bell: { height: tidy(height), neck: 0.95, taper: 0, flare: 0, ...(h.wind && { wind: h.wind }) },
  bead: cordOf(h, part(h, height, 0.2), 1),
  rings: [{ count: h.count, share: 1, base: 1, widest: 0.5, tip: 1, thick: 0.05, hollow: -tidy(clamp(0.8 / h.count, 0.03, 0.11)), rise: 1, turnStart: 0.96, turn: 0 }],
});

/** A bell upside down, whose leaves hang. */
const skirt = (h: Habits, height: number, tiers: number, bell = bellOf(h, height, h.shape === 'pot' ? 'cone' : h.shape)): Storey =>
  ({ hanging: true, bead: null, bell, rings: leavesOf(h, { tiers }, (leaf) => ({ ...close(0.82, 65)(leaf), reach: 1.4 })) });

/** Like a skirt, but low and wide. */
function roof(h: Habits, height: number, size = 1): Storey {
  const bell = { height: tidy(height), neck: 0.95, taper: 0.3, flare: h.d.between('eaves', 0.3, 0.55), power: h.d.between('curve of the eaves', 1.5, 3), ...(h.wind && { wind: h.wind }) };
  return { ...skirt(h, height, 1, bell), ...(size !== 1 && { size: tidy(size) }) };
}

/** Their ornament, for a band that is so high and goes round so far. There are as many of it as fit, in step with the number they count in. */
function ornament(h: Habits, high: number, around: number, endless = true): Raw {
  const d = dice(`lost ${h.seed} ornament`);
  const kind = h.ornament === 'plait' && !endless ? 'stairs' : h.ornament;
  /** So many that each is as wide as this share of its height. */
  const count = (shape: number) => inStep(h, around / (high * shape), 40);
  const fan = { kind: 'fans', tip: d.one('tip', [0.1, 0.8, 1]) };
  if (kind === 'rosettes') return { ...fan, spread: 360, rays: d.one('rays', [6, 8, 8, 10, 12, 16]), crown: 0, heart: d.between('heart', 0.15, 0.35), count: count(1.02) };
  if (kind === 'palmettes') return { ...fan, spread: d.between('spread', 170, 260), rays: d.one('rays', [5, 7, 7, 9]), crown: d.between('crown', 0.1, 0.35), heart: d.between('heart', 0.12, 0.2), curls: d.one('curls', [0, 0.8, 1]), links: d.one('links', [0, 1]), count: count(1.05) };
  if (kind === 'lotus') return { ...fan, tip: d.between('point', 0, 0.3), spread: d.between('narrow', 80, 125), rays: d.one('petals', [3, 5, 5, 7]), crown: 0.1, heart: 0.12, pendant: d.one('pendant', [0.75, 1, 1]), links: d.one('links', [0, 1]), count: count(1.35) };
  if (kind === 'plait') {
    const strands = d.one('strands', [2, 2, 3, 4]);
    return { kind, strands, thick: d.between('thick', 0.7, 0.95), eyes: d.one('eyes', [0, 0.9]), count: count([1.25, 0.9, 0.65][strands - 2]) }; // the more strands, the sooner each crosses the next
  }
  if (kind === 'scrolls') {
    const mirror = d.one('mirror', [0, 0, 1]);
    return { kind, turns: tidy(clamp(h.curl.turns / 2, 0.9, 1.5)), thick: d.between('thick', 0.6, 0.95), eye: h.curl.eye, mirror, count: count(mirror ? 2.2 : 1.35) };
  }
  return { kind: 'lozenges', steps: d.one('steps', [2, 2, 3]), stairs: kind === 'stairs' ? d.one('stairs', [2, 2, 3]) : 0, count: count(d.between('broad', 0.8, 1.15)) };
}

/** A low drum with their ornament round it. */
const band = (h: Habits, height: number): Storey => ({
  bell: { height: tidy(max(0.3, height)), neck: 1, taper: 0, flare: 0 },
  bead: cordOf(h, part(h, height, 0.35), 1),
  friezes: [{ ...ornament(h, max(0.3, height) - 0.08, 2 * PI), from: 0.02, to: 0.98, border: 0.03 }],
});

/** A swelling bell with a net all over it. The richer, the finer. */
function basket(h: Habits, height: number, richer: number): Storey {
  const d = dice(`lost ${h.seed} net`);
  const bell = bellOf(h, height, 'basket') as Record<string, number>;
  const net = d.one('net', ['scales', 'scales', 'plait', 'plait', 'lozenges', 'scrolls']);
  const count = inStep(h, d.between('meshes', 12, 17) + 2 * richer, 30);
  const mesh = (2 * PI * (bell.neck + 0.8 * bell.bulge)) / count; // as wide as this
  const rows = (shape: number, most: number) => clamp(round((0.94 * height) / (mesh * shape)), 1, most);
  const look: Raw =
    net === 'scales' ? { count, rows: rows(d.between('scale', 0.5, 0.8), 8), tip: d.one('tip', [0, 0.15, 0.8, 1]), rib: d.one('rib', [0, 0.02]) }
    : net === 'plait' ? { count, strands: clamp(1 + round((0.94 * height) / (0.5 * mesh)), 3, 9), thick: d.between('thick', 0.75, 0.95), eyes: d.one('eyes', [0, 0.9]) }
    : net === 'lozenges' ? { count, rows: max(1, 2 * rows(d.between('lozenge', 1.1, 1.6), 4) - 1), steps: d.one('steps', [1, 2, 3]), stairs: d.one('stairs', [0, 0, 2]) }
    : { count: max(6, round(count * 0.7)), rows: rows(1.05, 5), turns: 1.1, thick: d.between('thick', 0.6, 0.9), eye: h.curl.eye };
  return { bell, bead: cordOf(h, part(h, height, 0.12)), friezes: [{ kind: net, ...look, from: 0.03, to: 0.97, border: 0.04, relief: 0.05 }] };
}

/** A slab, so high. If it is rich, their ornament is on its face. */
function slab(h: Habits, half: number, high: number, { rich = false, plan = h.plan as string, deep = 0 } = {}): Raw {
  const f = (x: number) => tidy(clamp(x, 0.03, 0.6));
  const q = h.ratio;
  const [large, small] = [(high * q) / (1 + q), high / (1 + q)];
  const face = max(0.24, 0.72 * high);
  const moldings: Raw[] =
    rich ? [{ type: 'ovolo', h: f(face / 3.5), from: -0.05, to: 0 }, { type: 'flat', h: f(face), from: 0.02 }, { type: 'flat', h: f(face / 4.5), from: 0.07 }]
    : h.slab === 'plain' ? [{ type: 'flat', h: f(high) }]
    : h.slab === 'steps' ? [0, 1, 2].map((i) => ({ type: 'flat', h: f(high / q ** i / (1 + 1 / q + 1 / q / q)), from: tidy(0.06 * i) }))
    : h.slab === 'hollow' ? [{ type: 'cavetto', h: f(large), from: 0, to: 0.12 }, { type: 'flat', h: f(small), from: 0.12 }]
    : h.slab === 'swell' ? [{ type: 'ovolo', h: f(small), from: -0.06, to: 0.05 }, { type: 'flat', h: f(large), from: 0.07 }]
    : [{ type: 'flat', h: f(large) }, { type: 'flat', h: f(small), from: 0.06 }];
  const shape =
    plan === 'concave' ? { half: tidy(min(2.2, 1.14 * half + 0.08)), curve: tidy(0.2 * half), cut: h.d.one('cut', [0, 0.2, 0.35]) }
    : plan === 'many' ? { half: tidy(half), sides: clamp(h.base, 5, 13), bow: h.d.one('bow', [0, 0, 0.1, -0.08]) }
    : plan === 'oblong' ? { half: tidy(half), deep: tidy(deep) }
    : { half: tidy(half) };
  return { plan, ...shape, moldings, ...(rich && { frieze: { ...ornament(h, face - 0.03, plan === 'round' ? 2 * PI * half : 8 * half, plan === 'round'), from: 0.03, to: 0.97, border: 0, relief: 0.035 } }) };
}

/** Eggs in step with their leaves. */
const eggsOf = (h: Habits) => (h.d.chance('eggs', 0.7) ? h.count * (h.count < 12 ? 2 : 1) : 0);

/** A round cushion with a slab on it, for what ends in a narrow neck. */
const cushion = (h: Habits, high: number, rich = false): Storey =>
  ({ bell: null, bead: cordOf(h, 0.18), echinus: { height: tidy(h.d.between('cushion', 0.24, 0.4)), out: h.d.between('swell of the cushion', 0.2, 0.32), eggs: eggsOf(h) }, abacus: slab(h, 1.32, high, { rich }) });

/** Two scrolls that hang from one band. */
function scrolls(h: Habits, size = 1): Storey {
  const bead = cordOf(h, 0.2);
  const echinus = { height: h.d.between('cushion', 0.28, 0.42), out: 0.22, eggs: eggsOf(h) };
  const block = { height: h.d.between('block', 0.45, 0.8), half: h.d.between('apart', 1, 1.5), deep: 1.08 };
  const room = block.height + echinus.height + (bead.size as number) * (bead.count as number); // they hang down as far as the bead
  return { core: 'oblong', bell: null, bead, echinus, block, volutes: { attach: 'joined', ...h.curl, radius: tidy(room / 1.74) }, abacus: slab(h, block.half + 0.06, 0.26, { plan: 'oblong', deep: 1.08 }), ...(size !== 1 && { size }) };
}

/** Two scrolls that branch from one stem. */
function branches(h: Habits, tall: number, size = 1): Storey {
  const height = tidy(tall * h.d.between('height of the branches', 1.05, 1.5));
  return {
    core: 'oblong', bell: null, bead: cordOf(h, 0.16, 1),
    block: { height, half: tidy(max(0.5, height * h.d.between('stem', 0.28, 0.5))), deep: 0.78 },
    volutes: { attach: 'apart', ...h.curl, radius: tidy(max(0.5, height * h.d.between('reach of the branches', 0.42, 0.58))), turns: min(2.7, h.curl.turns), gap: h.d.between('gap', 0.05, 0.25), leaves: h.d.one('leaves between', [0, 3, 5, 7, 9]) },
    abacus: null,
    ...(size !== 1 && { size }),
  };
}

function beasts(h: Habits): Storey {
  const height = h.d.between('beast', 1, 1.3);
  const horns = h.d.one('horns', [{ horns: 0.5 }, { horns: 1.5 }, { horns: 1, coil: 1.2 }, { horns: 1.2, coil: 0.8 }, { horns: 0 }]);
  return {
    core: 'oblong', bell: null, bead: cordOf(h, 0.12, 1),
    block: { height, half: tidy(max(0.5, 0.38 * height)), deep: tidy(0.56 * height) },
    creatures: { kind: 'bull', ...horns, rise: h.d.between('rise', 0.8, 1.3), tuck: -h.d.between('tuck', 0, 14), locks: h.d.between('locks', 0.1, 0.18), collar: h.d.one('collar', [0, 0.28, 0.36]), studs: clamp(h.base, 5, 10) },
    abacus: null,
  };
}

// ---- Capitals ----------------------------------------------------------------------------------------------------------------

/** The capital of a period, as a preset. */
export function lostCapital(seed: number, period: Period): Raw {
  const h = habitsOf(seed);
  const { name, habits } = peopleOf(seed);
  return { title: `${name}, ${period}`, note: habits, seed, ...build(h, periods.indexOf(period)) };
}

/** All capitals of a people, by name, such as `lost:17-late`. */
export const findsOf = (seed: number) => periods.map((period) => ({ period, name: `lost:${seed}-${period}` }));

/** The capital that has such a name. Anything else has none. */
export function found(name: string): Raw | undefined {
  const [, seed, period] = /^lost:(\d+)-(\w+)$/.exec(name) ?? [];
  return periods.includes(period as Period) ? lostCapital(Number(seed), period as Period) : undefined;
}

/** Every capital of a people grows out of the one before: 0 is the first period, 2 the last. */
function build(h: Habits, age: number): Raw {
  const { d } = h;
  const tall = tidy(d.between('height', 0.92, 1.12) * [1.3, 1.6, 1.7][age]);
  const thick = part(h, tall, d.one('slab height', [0.16, 0.2, 0.25]));
  const over = h.kind === 'hook' || h.kind === 'acanthus' ? 0.2 : d.between('overhang', 0.05, 0.18);
  const rich = age === 2 && d.chance('rich slab', 0.6);
  /** With the slab on it that carries the beam. */
  const under = (storey: Storey, half = lipOf(storey) + over): Storey => ({ ...storey, abacus: slab(h, half, thick, { rich }) });
  const frieze = () => band(h, part(h, tall, 0.34));
  const leaves = (tiers: number, height = tall, more: Partial<Leaves> = {}) => cup(h, height, { tiers, ...more });
  const [first, last] = [age === 0, age === 2];
  /** Late capitals go one way or another. */
  const way = <T,>(...ways: (() => T)[]) => d.one('late', ways)();

  switch (h.idea) {
    case 'cup':
      if (first) return under(leaves(1));
      if (!last) return stack(frieze(), under(leaves(2)));
      return way(
        () => stack(frieze(), under(leaves(3, tall, { mixed: true }))),
        () => stack(skirt(h, part(h, tall, 0.6), 1), under(leaves(3, tall, { mixed: true }))),
        () => stack(leaves(2), frieze(), under(leaves(1, part(h, tall, 0.62), { odd: true }))),
      );
    case 'bud': {
      const over = 0.05 + d.between('overhang', 0.05, 0.18);
      if (first) return under(bud(h, tall, 2), 1.05 + over);
      if (!last) return stack(frieze(), under(bud(h, tall, 3), 1.05 + over));
      return way(
        () => stack(frieze(), bud(h, tall, 3), under(band(h, part(h, tall, 0.3)), 1.05 + over)),
        () => stack(skirt(h, part(h, tall, 0.6), 1), under(bud(h, tall, 3), 1.05 + over)),
        () => stack(bud(h, tall, 3), under(leaves(1, part(h, tall, 0.62)))),
      );
    }
    case 'basket': {
      const main = basket(h, tall, age);
      if (first) return under(main);
      if (!last) return stack(frieze(), under(main));
      return way(
        () => stack(leaves(1, part(h, tall, 0.6)), under(main)),
        () => stack(skirt(h, part(h, tall, 0.6), 1), under(main)),
        () => stack(basket(h, part(h, tall, 0.8), age), scrolls(h)),
      );
    }
    case 'hourglass':
      if (first) return stack(skirt(h, tall, 1), cushion(h, thick));
      if (!last) return stack(skirt(h, part(h, tall, 0.65), 1), under(leaves(1)));
      return way(
        () => stack(skirt(h, part(h, tall, 0.8), 2), frieze(), under(leaves(2))),
        () => stack(skirt(h, part(h, tall, 0.8), 2), under(basket(h, tall, 1))),
      );
    case 'tower': {
      if (first) return under(leaves(1));
      const each = tall * (last ? 0.62 : 0.72);
      const cups = Array.from({ length: age + 1 }, (_, i): Storey => ({ ...leaves(1, each, { odd: i % 2 > 0 }), ...(i && { size: tidy(clamp(h.ratio ** -0.35, 0.78, 0.94)) }) }));
      // Where leaves wind, those of the next storey wind back.
      if (h.wind) cups.forEach((cup, i) => i % 2 && ((cup.bell as Raw).wind = -h.wind));
      return stack(...cups.slice(0, -1), under(cups.at(-1)!));
    }
    case 'bundle': {
      // The cord that ties them goes round several times.
      const tied = (storey: Storey): Storey => ({ ...storey, bead: cordOf(h, part(h, tall, 0.22), d.one('rounds of the cord', [3, 4, 5])) });
      const crown = tied(d.one('crown', [() => ({ ...bud(h, tall * 0.85, 2) }), () => leaves(2, tall * 0.85)])());
      const [below, half] = [part(h, tall, last ? 0.45 : 0.55), max(1.1, lipOf(crown)) + over];
      if (first) return stack(stems(h, below), under(crown, half));
      if (!last) return stack(frieze(), stems(h, below), under(crown, half));
      return way(
        () => stack(stems(h, below), tied(leaves(1, below)), stems(h, below), under(crown, half)),
        () => stack(stems(h, below), tied(frieze()), stems(h, below), under(crown, half)),
        () => stack(skirt(h, below, 1), stems(h, below), under(crown, half)),
      );
    }
    case 'canopy': {
      const smaller = h.ratio ** -0.4;
      if (first) return stack(roof(h, tall * 0.75), cushion(h, thick));
      if (!last) return stack(roof(h, tall * 0.6), roof(h, tall * 0.6, smaller), cushion(h, thick));
      return way(
        () => stack(roof(h, tall * 0.52), roof(h, tall * 0.52, smaller), roof(h, tall * 0.52, smaller), cushion(h, thick, rich)),
        () => stack(roof(h, tall * 0.6), roof(h, tall * 0.6, smaller), under(leaves(1, part(h, tall, 0.7)))),
        () => stack(frieze(), roof(h, tall * 0.6), roof(h, tall * 0.6, smaller), cushion(h, thick, rich)),
      );
    }
    case 'scrolls':
      if (first) return stack(frieze(), scrolls(h));
      if (!last) return stack(skirt(h, tall, 1), scrolls(h));
      return way(
        () => stack(skirt(h, tall, 2), frieze(), scrolls(h)),
        () => stack(skirt(h, part(h, tall, 0.8), 1), scrolls(h), scrolls(h, 0.8)),
      );
    case 'branches': {
      const lower = d.chance('hangs', 0.5) ? skirt(h, tall * 0.9, age) : leaves(age, tall * 0.8);
      if (first) return branches(h, tall);
      if (!last) return stack(lower, branches(h, tall));
      return way(
        () => stack(lower, frieze(), branches(h, tall)),
        () => {
          const plate = slab(h, 0.95, part(h, tall, 0.12), { plan: 'oblong', deep: 0.8 });
          return stack(skirt(h, part(h, tall, 0.7), 1), { ...branches(h, tall * 0.9), abacus: plate }, branches(h, tall * 0.9, 0.74));
        },
      );
    }
    case 'grove': {
      if (first) return under(leaves(2));
      const { bell, bead } = leaves(1, tall * 1.25);
      const grown = {
        bell: { ...(bell as Raw), neck: 0.98, taper: 0.07, flare: 0.14, power: 5, bulge: 0 }, bead,
        rings: ringsOf(h, { tiers: 2 }).map((ring, i) => ({ ...ring, rise: i ? 0.33 : 0.52 })),
        volutes: { attach: 'stalks', ...h.curl, rise: 0.53, reach: 0.83, radius: 0.23, turns: min(2.4, h.curl.turns) },
        abacus: { ...slab(h, 1.28, 0.32, { plan: 'concave' }), half: 1.56, curve: 0.28, cut: h.d.one('cut', [0, 0.15, 0.2]), flower: { size: 0.2, petals: clamp(h.base, 5, 12) } },
      };
      return last ? stack(frieze(), grown) : grown;
    }
    case 'beasts': {
      // They lie on a slab of their own.
      const plinth = (storey: Storey): Storey => ({ ...storey, abacus: slab(h, max(1.3, lipOf(storey) + over), part(h, tall, 0.14)) });
      if (first) return stack(plinth(frieze()), beasts(h));
      if (!last) return stack(plinth(leaves(1)), beasts(h));
      return way(
        () => stack(skirt(h, part(h, tall, 0.6), 1), plinth(leaves(2)), beasts(h)),
        () => stack(plinth(basket(h, tall, 1)), beasts(h)),
        () => stack(frieze(), plinth(leaves(2)), beasts(h)),
      );
    }
  }
}
