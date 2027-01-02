// Capitals of peoples who never were. Picked one by one, random settings give capitals that look like nobody's. So a seed does not
// make a capital. It makes a people with habits: a number they count in, a ratio they divide heights by, one kind of leaf, one curl,
// an ornament, a way with moldings, and one idea of what a capital is. Then each period of theirs builds on that idea with those habits.
//
// What comes out is an ordinary preset, so everything that works on those works on a find as well.
import { clamp, mix, randomFor } from './math.ts';
import type { Raw } from './settings.ts';

const { PI, ceil, floor, log, max, min, round, sqrt } = Math;

/** Their first capitals are bare, the next show all that is theirs, and the last are the richest, or plain again. */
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

/** Petals that lie on a pot or on a bell all the way, for the peoples to whom that is what a capital is. */
const petalKinds: Record<'pot' | 'bell', LeafKind> = {
  pot: {
    called: 'petals drawn out to a point', counts: [12, 14, 15, 16, 18], gappy: false,
    look: (d) => ({ share: 1, reach: 3, base: d.between('base', 0.55, 0.7), widest: d.between('widest', 0.6, 0.7), tip: d.between('tip', 0.35, 0.7), ogee: d.between('ogee', 0.35, 0.65), hollow: d.one('side', [1, 1, -1]) * d.between('hollow', 0.022, 0.04), rim: d.between('rim', 0.026, 0.04), flutes: d.one('flutes', [1, 2, 2, 3]), thick: 0.04, turnStart: 0.97, turn: 0 }),
  },
  bell: {
    called: 'long petals with thick lips', counts: [12, 13, 14, 15, 16, 18], gappy: false,
    look: (d) => ({ share: 1, reach: 3, base: 0.95, widest: d.between('widest', 0.7, 0.8), tip: d.between('tip', 0.75, 1), hollow: -d.between('hollow', 0.045, 0.075), rim: d.one('rim', [0, 0.045, 0.05]), rib: d.one('rib', [0, 0.016, 0.03]), arch: 0.1, thick: 0.07, blunt: d.between('lip', 0.45, 0.7), round: 1, turnStart: d.between('start', 0.76, 0.82), turn: d.between('turn', 60, 95), tightness: 1 }),
  },
};

/** Arches, for the peoples to whom a capital is made of those. */
const archKinds: Record<string, { called: string; look(d: Dice): Raw }> = {
  round: { called: 'round arches', look: (d) => ({ tip: 1, spring: d.between('spring', 0.25, 0.5) }) },
  pointed: { called: 'pointed arches', look: (d) => ({ tip: d.between('tip', 0, 0.3), spring: d.between('spring', 0.2, 0.4) }) },
  tall: { called: 'arches on high legs', look: (d) => ({ tip: d.between('tip', 0.4, 0.9), spring: d.between('spring', 0.5, 0.65) }) },
};
/** What grows on a casket, for the peoples to whom a capital is one. */
const growths = { boughs: 'boughs that end in scrolls', tongues: 'tongues that hang over the neck', both: 'boughs that end in scrolls, with tongues below them' } as const;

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
  pot: 'a pot that brims over',
  bell: 'a bell that hangs from a cord',
  arches: 'arch upon arch',
  casket: 'a casket',
} as const;
type Idea = keyof typeof ideas;
/** Some ideas leave more room for invention than others. */
const often: Idea[] = ['cup', 'cup', 'bud', 'bud', 'basket', 'basket', 'hourglass', 'hourglass', 'tower', 'tower', 'bundle', 'bundle', 'canopy', 'canopy', 'scrolls', 'branches', 'branches', 'grove', 'beasts', 'beasts'];
/** These came later, and the last two later still. Each pair is a choice of its own, so that all other peoples kept what they had. */
const later = ['pot', 'bell'] as const;
const latest = ['arches', 'casket'] as const;

const ratios: [number, string][] = [[1.25, '5:4'], [4 / 3, '4:3'], [sqrt(2), 'the diagonal of a square to its side'], [1.5, '3:2'], [(1 + sqrt(5)) / 2, 'the golden section'], [5 / 3, '5:3']];
const numbers = ['', '', '', '', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'elevens', 'twelves', 'thirteens'];
const ornaments = {
  rosettes: 'rosettes', palmettes: 'palmettes', lotus: 'open flowers', scrolls: 'running scrolls', plait: 'plaited bands', lozenges: 'lozenges', stairs: 'stepped lozenges', frets: 'stepped frets',
  foliage: 'curling foliage', ivy: 'ivy', straps: 'woven straps', ribbon: 'looped ribbons',
} as const;

function habitsOf(seed: number) {
  const d = dice(`lost ${seed}`);
  const petals = d.chance('a later idea', 0.16) ? d.one('which', later) : undefined;
  const walled = !petals && d.chance('an idea later still', 0.15) ? d.one('which of these', latest) : undefined;
  const idea: Idea = petals ?? walled ?? d.one('idea', often);
  const kind = petals ? 'petal' : d.one('leaf', Object.keys(leafKinds));
  const { counts, look, called, gappy } = petals ? petalKinds[petals] : leafKinds[kind];
  const arch = archKinds[d.one('arch', Object.keys(archKinds))];
  const growth = d.one('growth', Object.keys(growths) as (keyof typeof growths)[]);
  const count = d.one('count', counts);
  const base = count <= 13 ? count : count === 15 ? 5 : count / 2;
  /** What has walls has as many sides as they count in. But a square goes with fours, eights and twelves, and most caskets are square anyway. */
  const sides = !walled ? undefined : base % 4 === 0 || (walled === 'casket' && (base > 8 || d.chance('a square casket', 0.6))) ? 4 : base;
  const [ratio, ratioCalled] = d.one('ratio', ratios);
  // Rich beside plain: where they use a second leaf, it is of another sort.
  const other = d.one('other leaf', kind === 'acanthus' ? ['lotus', 'spoon', 'reed'] : kind === 'hook' || kind === 'palm' ? ['lotus', 'reed'] : ['acanthus', 'lotus', 'hook'].filter((x) => x !== kind));
  const partner = kind === 'lotus' ? d.one('partner', ['spoon', 'palm']) : 'lotus';
  /** Do they end with towers? Few did: Persepolis, some temples in Egypt, the cave at Karli. Were it more, nobody would marvel at them. */
  const towers = d.chance('towers', 0.1);
  return {
    seed, d, idea, kind, gappy, count, many: count, ratio, ratioCalled,
    called: walled === 'arches' ? arch.called : walled ? growths[growth] : called,
    arch: arch.look(dice(`lost ${seed} arch`)), growth,
    /** The number they count in. Every other number goes with it, as far as it can. */
    base,
    sides,
    leaf: look(dice(`lost ${seed} leaf`)),
    other: leafKinds[other].look(dice(`lost ${seed} other leaf`)),
    /** Leaves of another sort stand between theirs, if they like them to take turns. */
    partner: gappy && !walled && idea !== 'grove' && idea !== 'bud' && d.chance('take turns', 0.4) ? { called: leafKinds[partner].called, look: leafKinds[partner].look(dice(`lost ${seed} partner`)), rise: d.between('partner rises', 0.74, 0.92) } : undefined,
    wind: !walled && idea !== 'grove' && idea !== 'pot' && d.chance('winds', 0.22) ? d.one('hand', [-1, 1]) * d.between('wind', 22, 50) : 0,
    curl: { turns: d.between('turns', 1.9, 3.3), power: d.between('power', 1.2, 2.6), eye: d.between('eye', 0.12, 0.28), edge: d.between('edge', 0.05, 0.13), rounds: d.one('rounds', [1, 1, 2]), hollow: d.between('hollow of the curl', -0.2, 0.25), boss: d.between('boss', 0.2, 1) },
    cord: d.one('cord', ['plain', 'plain', 'pearls', 'pearls', 'rope', 'rope'] as const),
    cords: d.one('cords', [1, 1, 1, 2, 3]),
    /** Thin discs between their pearls. */
    reels: d.chance('reels', 0.35) ? d.one('so many reels', [1, 2]) : 0,
    ornament: walled ? d.one('grown or woven', ['foliage', 'foliage', 'ivy', 'ivy', 'straps', 'straps', 'ribbon'] as const) : d.chance('frets', 0.1) ? 'frets' as const : d.one('ornament', ['rosettes', 'palmettes', 'lotus', 'scrolls', 'scrolls', 'plait', 'lozenges', 'stairs'] as const),
    /** Is their curling foliage so broad that only grooves are left between its scrolls? */
    broad: d.chance('broad scrolls', 0.5),
    shape: d.one('shape', ['trumpet', 'trumpet', 'cone', 'drum', 'pot', 'pot'] as const),
    plan: walled ? (sides === 4 ? 'square' as const : 'many' as const) : d.one('plan', ['square', 'square', 'round', 'round', 'many', 'concave'] as const),
    slab: d.one('slab', ['plain', 'steps', 'hollow', 'swell', 'lip'] as const),
    eggs: d.chance('eggs', 0.7),
    /** Do bells that hang swell and draw in before they turn out? */
    swings: d.chance('swings', 0.35),
    /** What falls from the corners of a slab, and strengthens the narrow neck below it. */
    falls: d.one('falls', ['scrolls', 'leaves'] as const),
    towers,
    /** Or do they grow plain again, as Doric capitals did, and those of the English at the end of the Middle Ages? Then this is what they keep. */
    keeps: !towers && d.chance('grows plain again', 0.11) ? d.one('keeps', ['leaves', 'leaves', 'ornament', 'ornament', 'nothing'] as const) : undefined,
    /** Is it so early that nothing is carved yet that need not be? */
    plain: false,
  };
}
type Habits = ReturnType<typeof habitsOf>;

/** What they have of their habits at first: few leaves, broad and neither cut nor hollowed, that hardly turn, one plain cord and a plain slab. */
function atFirst(h: Habits): Habits {
  const { lobes, leaflets, leafletTip, cut, waist, pipes, rib, rim, flutes, ogee, ...leaf } = h.leaf;
  return {
    ...h, plain: true,
    count: h.count >= 8 && h.count % 2 === 0 ? h.count / 2 : h.count,
    leaf: { ...leaf, hollow: min(0, leaf.hollow as number), arch: tidy(0.5 * ((leaf.arch as number) ?? 0.25)), turn: tidy(0.6 * (leaf.turn as number)) },
    partner: undefined, wind: 0, cord: 'plain', cords: 1, slab: 'plain', plan: h.plan === 'concave' ? 'square' : h.plan, eggs: false,
  };
}

export function peopleOf(seed: number): People {
  const h = habitsOf(seed);
  const d = dice(`lost ${seed} name`);
  const name = d.one('start', ['Ash', 'Bel', 'Cad', 'Dor', 'El', 'Hal', 'Ith', 'Kar', 'Lam', 'Mer', 'Nor', 'Ol', 'Per', 'Qed', 'Ras', 'Sel', 'Tam', 'Ur', 'Var', 'Yem', 'Zan'])
    + d.one('middle', ['a', 'e', 'i', 'o', 'u', 'am', 'an', 'ar', 'en', 'er', 'il', 'in', 'on', 'or', 'ul', 'um', 'ur'])
    + d.one('end', ['ba', 'da', 'dis', 'ga', 'ket', 'la', 'lis', 'ma', 'mon', 'na', 'nis', 'ra', 'ret', 'sa', 'tha', 'tis', 'tum', 'va', 'ya']);
  const way = h.wind > 0 ? 'right' : 'left';
  const winding = !h.wind ? '' : h.idea === 'tower' ? ` Their leaves wind to the ${way}, and those of the next cup back again.` : ` All their leaves wind to the ${way}.`;
  const loved = h.ornament === 'foliage' && h.broad ? 'broad scrolls' : ornaments[h.ornament];
  const givenUp = { leaves: 'everything but narrow leaves', ornament: `everything but their ${loved}`, nothing: 'all ornament' };
  const end = h.towers ? 'built towers' : h.keeps ? `gave up ${givenUp[h.keeps]}${h.idea === 'beasts' ? ', and made two scrolls of the beasts' : ''}` : '';
  return { seed, name, habits: `To them a capital was ${ideas[h.idea]}. They counted in ${numbers[h.base]}, divided heights by ${h.ratioCalled}, carved ${h.called}${h.partner ? ` with ${h.partner.called} between them` : ''}, and loved ${loved}.${winding}${end && ` Late in their history they ${end}.`}` };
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
  const reels = h.cord === 'pearls' ? h.reels : 0;
  const wide = high * (h.cord === 'rope' ? 1.05 : reels ? 1.8 + 0.5 * reels : h.d.one('pearl', [1, 1, 1.8]));
  return { size: high, count, cuts: inStep(h, (2 * PI * (1.045 + high / 2)) / wide, 72), ...(reels && { reels }), ...(h.cord === 'rope' && { twist: (h.wind < 0 ? -1 : 1) * h.d.between('twist', 0.9, 1.4) }) };
}

/** About so many, but in step with the number they count in. */
function inStep(h: Habits, about: number, most: number) {
  const times = about / h.base;
  return clamp(times > 0.75 ? max(1, round(times)) * h.base : round(about), 3, floor(most / h.base) * h.base);
}

function bellOf(h: Habits, height: number, shape: Habits['shape'] | 'bud' | 'basket' | 'swing' = h.shape): Raw {
  const d = dice(`lost ${h.seed} bell`);
  /** What swells or flares does so less on a low bell, or its leaves stick out like wings. */
  const low = (x: number) => tidy(x * clamp(height / 1.3, 0.5, 1));
  const outline = {
    trumpet: () => ({ taper: d.between('taper', 0.02, 0.08), flare: d.between('flare', 0.25, 0.48), power: d.between('power', 2.5, 5) }),
    cone: () => ({ taper: d.between('steep', 0.18, 0.3), flare: d.between('lip', 0.06, 0.16), power: 4 }),
    drum: () => ({ taper: d.between('taper', 0.03, 0.08), flare: d.between('lip', 0.1, 0.2), power: 6 }),
    pot: () => ({ taper: 0, flare: low(d.between('flare', 0.18, 0.36)), power: 8, bulge: low(d.between('bulge', 0.18, 0.36)), belly: d.between('belly', 0.3, 0.45) }),
    bud: () => ({ taper: 0, flare: 0, bulge: low(d.between('bulge', 0.24, 0.38)), belly: d.between('belly', 0.36, 0.5) }),
    basket: () => ({ taper: d.between('taper', 0.02, 0.1), flare: d.between('lip', 0.06, 0.16), power: 8, bulge: low(d.between('swell', 0.18, 0.34)), belly: d.between('waist', 0.42, 0.62) }),
    swing: () => ({ taper: d.between('taper', 0.04, 0.08), flare: low(d.between('swing', 0.28, 0.42)), power: d.between('late', 5, 7), bulge: low(d.between('shoulder', 0.18, 0.3)), belly: d.between('high', 0.3, 0.42) }),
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
  /** They reach half way up, and leave the rest of the bell bare. */
  low?: boolean;
  /** They close round a bud. Even the shortest reach past its belly, or they would stick out like wings. */
  closed?: boolean;
}

/** Rings of leaves, each shorter than the last by their ratio, with the leaves of one between those of the next. `held` can keep them close to the bell. */
function ringsOf(h: Habits, { tiers, odd = false, mixed = false, low = false, closed = false }: Leaves, held = (leaf: Raw) => leaf): Raw[] {
  const top = low ? part(h, 1, 0.55) : h.kind === 'acanthus' ? 0.94 : 0.97;
  if (h.plain) return [{ ...held(h.leaf), count: h.count, offset: odd ? 0.5 : 0, rise: top }]; // and the bare bell between them
  const least = h.gappy && h.kind !== 'acanthus' && h.kind !== 'hook' ? 2 : 1; // through gaps, another ring looks out from behind
  const [count, step] = [max(least, tiers), min(h.ratio, closed && tiers > 2 ? 1.26 : 1.5)];
  return Array.from({ length: count }, (_, i): Raw => {
    const offset = (i + Number(odd)) % 2 ? 0.5 : 0;
    if (mixed && count > 1 && i === count - 1) return { ...held(h.other), count: h.count > 12 ? ceil(h.count / 2) : h.count, offset, rise: tidy(clamp(top / step ** i / 1.15, 0.28, 0.5)), standoff: 0.03 };
    return { ...held(h.leaf), count: h.count, offset, rise: tidy(top / step ** i), ...(i && { standoff: 0.03 }) };
  });
}

/** Two sorts of leaves that take turns. If there are more tiers, small ones stand at their feet. */
function pairsOf(h: Habits, { tiers, odd = false }: Leaves, held = (leaf: Raw) => leaf): Raw[] {
  const { look, rise } = h.partner!;
  const [here, between] = odd ? [0.5, 0] : [0, 0.5];
  const top = h.kind === 'acanthus' ? 0.94 : 0.97;
  const small = h.kind === 'lotus' ? h.leaf : look;
  const low = h.shape === 'pot' ? 0.62 : clamp(0.7 / h.ratio, 0.4, 0.52); // past the belly of a pot, as on a bud
  return [
    { ...held(h.leaf), count: h.count, share: 0.6, offset: here, rise: top },
    { ...held(look), count: h.count, share: 0.42, offset: between, rise: tidy(top * rise) },
    ...(tiers > 1 ? [{ ...held(small), count: h.count, share: 0.62, offset: here, rise: tidy(low), standoff: 0.015 }] : []),
  ];
}

const leavesOf = (h: Habits, leaves: Leaves, held?: (leaf: Raw) => Raw) => (h.partner ? pairsOf : ringsOf)(h, leaves, held);

/** Leaves that lie close to the bell and only turn at their tips. */
const close = (from: number, turn: number) => (leaf: Raw): Raw => ({ ...leaf, arch: min(0.35, (leaf.arch as number) ?? 0.25), turnStart: max(from, leaf.turnStart as number), turn: min(turn, leaf.turn as number) });

/** Hooks reach far out. The higher the bell, the thicker they have to be, or stone would break. */
const stout = (height: number) => (leaf: Raw): Raw => ((leaf.turn as number) > 200 ? { ...leaf, thick: tidy(max(leaf.thick as number, 0.058 * height)) } : leaf);

const cup = (h: Habits, height: number, leaves: Leaves): Storey =>
  ({ bell: bellOf(h, height), bead: cordOf(h, part(h, height, 0.12)), rings: leavesOf(h, leaves, stout(height)) });

/** A swelling bell with its leaves still closed round it. */
const bud = (h: Habits, height: number, tiers: number): Storey =>
  ({ bell: bellOf(h, height, 'bud'), bead: cordOf(h, part(h, height, 0.12)), rings: ringsOf(h, { tiers, closed: true }, close(0.8, 55)) });

/** Round stems side by side, as many as they count, or it would be no bundle. */
const stems = (h: Habits, height: number, many = h.many): Storey => ({
  bell: { height: tidy(height), neck: 0.95, taper: 0, flare: 0, ...(h.wind && { wind: h.wind }) },
  bead: cordOf(h, part(h, height, 0.2), 1),
  rings: [{ count: many, share: 1, base: 1, widest: 0.5, tip: 1, thick: 0.05, hollow: -tidy(clamp(0.8 / many, 0.03, 0.11)), rise: 1, turnStart: 0.96, turn: 0 }],
});

/** A bell upside down, whose leaves hang. */
const skirt = (h: Habits, height: number, tiers = 1, bell = bellOf(h, height, h.swings ? 'swing' : h.shape === 'pot' ? 'cone' : h.shape)): Storey =>
  ({ hanging: true, bead: null, bell, rings: leavesOf(h, { tiers }, (leaf) => ({ ...close(0.82, 65)(leaf), reach: 1.4 })) });

/** Like a skirt, but low and wide. */
function roof(h: Habits, height: number, size = 1): Storey {
  const low = clamp(height, 0.5, 1); // as steep as a high one
  const bell = { height: tidy(height), neck: 0.95, taper: tidy(0.3 * low), flare: tidy(low * h.d.between('eaves', 0.3, 0.55)), power: h.d.between('curve of the eaves', 1.5, 3), ...(h.wind && { wind: h.wind }) };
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
  // Broad scrolls need a field of their own, wide enough for two side by side.
  if (kind === 'foliage' || kind === 'ivy') return { kind: 'foliage', ...foliageOf(h, high * d.between('curls', 0.33, 0.43)), pendant: kind === 'foliage' && h.broad ? 0 : d.one('pendant', [0, 0, 1]), count: count(1.5) };
  if (kind === 'ribbon' && endless && high > 0.3) return { kind, rows: d.one('crossings', [0, 2, 2, 3]), wide: d.between('wide', 0.55, 0.75), edge: d.between('edge', 0.12, 0.2), stem: d.one('stem', [0, 0.6]), count: count(0.9) };
  if (kind === 'straps' || kind === 'ribbon') {
    const rows = high > 0.3 ? 3 : 2;
    return { kind: 'straps', rows, thick: d.between('thick', 0.5, 0.75), eyes: d.one('eyes', [0, 0.6, 0.6]), count: inStep(h, (around * rows) / (high * d.between('long', 0.7, 1)), 240) };
  }
  if (kind === 'frets') {
    const stairs = d.one('flights', [0, 3, 4, 5, 6]);
    return { kind, stairs, legs: d.one('legs', [3, 4, 4, 5]), thick: d.between('thick', 0.5, 0.65), count: count(stairs ? d.between('long', 2, 2.6) : 1.25) };
  }
  return { kind: 'lozenges', steps: d.one('steps', [2, 2, 3]), stairs: kind === 'stairs' ? d.one('stairs', [2, 2, 3]) : 0, count: count(d.between('broad', 0.8, 1.15)) };
}

/** Foliage that fills a wall, with curls or sprays as large as this. */
function foliageOf(h: Habits, size: number): Raw {
  const d = dice(`lost ${h.seed} foliage`);
  return {
    size: tidy(clamp(size, 0.05, 0.5)), turns: tidy(clamp(h.curl.turns / 2, 0.9, 1.5)), thick: d.between('thick', 0.75, 1),
    spray: h.ornament === 'ivy' ? d.one('leaves of a spray', [3, 3, 5, 7]) : 0,
    ...(h.ornament === 'foliage' && h.broad && { groove: d.between('groove', 0.008, 0.016) }),
  };
}

/** A low drum with their ornament round it. Ribbons need a higher one, and come down from behind what lies on it. */
function band(h: Habits, height: number): Storey {
  const ribbons = h.ornament === 'ribbon';
  const high = ribbons ? max(0.5, 1.5 * height) : max(0.3, height);
  const edges = ribbons ? { from: 0, to: 1, border: 0 } : { from: 0.02, to: 0.98, border: 0.03 };
  return { bell: { height: tidy(high), neck: 1, taper: 0, flare: 0 }, bead: cordOf(h, part(h, height, 0.35), 1), friezes: [{ ...ornament(h, high - 0.08, 2 * PI), ...edges }] };
}

/** A swelling bell with a net all over it. The richer, the finer. */
function basket(h: Habits, height: number, richer: number): Storey {
  const d = dice(`lost ${h.seed} net`);
  const bell = bellOf(h, height, 'basket') as Record<string, number>;
  const bead = cordOf(h, part(h, height, 0.12));
  if (h.plain) return { bell, bead };
  const net = h.ornament === 'frets' ? 'frets' : d.one('net', ['scales', 'scales', 'plait', 'plait', 'lozenges', 'scrolls']);
  const count = inStep(h, d.between('meshes', 12, 17) + 2 * richer, 30);
  const mesh = (2 * PI * (bell.neck + 0.8 * bell.bulge)) / count; // as wide as this
  const rows = (shape: number, most: number) => clamp(round((0.94 * height) / (mesh * shape)), 1, most);
  const look: Raw =
    net === 'scales' ? { count, rows: rows(d.between('scale', 0.5, 0.8), 8), tip: d.one('tip', [0, 0.15, 0.8, 1]), rib: d.one('rib', [0, 0.02]) }
    : net === 'plait' ? { count, strands: clamp(1 + round((0.94 * height) / (0.5 * mesh)), 3, 9), thick: d.between('thick', 0.75, 0.95), eyes: d.one('eyes', [0, 0.9]) }
    : net === 'lozenges' ? { count, rows: max(1, 2 * rows(d.between('lozenge', 1.1, 1.6), 4) - 1), steps: d.one('steps', [1, 2, 3]), stairs: d.one('stairs', [0, 0, 2]) }
    : net === 'frets' ? { count: inStep(h, 0.6 * count, 24), rows: clamp(round((0.94 * height * 2.2 * 0.6) / mesh), 2, 6), stairs: d.one('flights', [0, 3, 4, 5]), legs: d.one('legs', [3, 4]), thick: 0.55 }
    : { count: max(6, round(count * 0.7)), rows: rows(1.05, 5), turns: 1.1, thick: d.between('thick', 0.6, 0.9), eye: h.curl.eye };
  return { bell, bead, friezes: [{ kind: net, ...look, from: 0.03, to: 0.97, border: 0.04, relief: 0.05 }] };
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
    : plan === 'many' ? { half: tidy(half), sides: h.sides ?? clamp(h.base, 5, 13), bow: h.sides ? 0 : h.d.one('bow', [0, 0, 0.1, -0.08]) }
    : plan === 'oblong' ? { half: tidy(half), deep: tidy(deep) }
    : { half: tidy(half) };
  return { plan, ...shape, moldings, ...(rich && { frieze: { ...ornament(h, face - 0.03, plan === 'round' ? 2 * PI * half : 8 * half, plan === 'round'), from: 0.03, to: 0.97, border: 0, relief: 0.035 } }) };
}

/** Eggs in step with their leaves. */
const eggsOf = (h: Habits) => (h.eggs ? h.count * (h.count < 12 ? 2 : 1) : 0);

/** A round cushion with a slab on it, for what ends in a narrow neck. The first ones swell the most. */
function cushion(h: Habits, high: number, rich = false): Storey {
  const out = h.d.between('swell of the cushion', 0.2, h.plain ? 0.5 : 0.32);
  return { bell: null, bead: cordOf(h, h.plain ? 0.12 : 0.18), echinus: { height: tidy(h.d.between('cushion', 0.24, 0.4)), out, eggs: eggsOf(h) }, abacus: slab(h, max(1.32, 1.06 + out), high, { rich }) };
}

/** Two scrolls that hang from one band. */
function scrolls(h: Habits, size = 1, rich = false): Storey {
  const bead = cordOf(h, 0.2);
  const echinus = { height: h.d.between('cushion', 0.28, 0.42), out: 0.22, eggs: eggsOf(h) };
  const block = { height: h.d.between('block', 0.45, 0.8) * (h.plain ? 0.8 : 1), half: h.d.between('apart', 1, 1.5), deep: 1.08 };
  const room = block.height + echinus.height + (bead.size as number) * (bead.count as number); // they hang down as far as the bead
  return { core: 'oblong', bell: null, bead, echinus, block, volutes: { attach: 'joined', ...h.curl, radius: tidy(room / 1.74), ...(h.plain && { straps: 0, leaves: 0 }) }, abacus: slab(h, block.half + 0.06, 0.26, { rich, plan: 'oblong', deep: 1.08 }), ...(size !== 1 && { size }) };
}

/** Two scrolls that branch from one stem. The first ones are short and broad, with a plain slab on them. */
function branches(h: Habits, tall: number, size = 1): Storey {
  const height = tidy(h.plain ? tall * 0.85 : tall * h.d.between('height of the branches', 1.05, 1.5));
  const reach = h.d.between('reach of the branches', 0.42, 0.58);
  return {
    core: 'oblong', bell: null, bead: cordOf(h, 0.16, 1),
    block: { height, half: tidy(max(0.5, height * h.d.between('stem', 0.28, 0.5))), deep: 0.78 },
    volutes: { attach: 'apart', ...h.curl, radius: tidy(max(0.5, height * (h.plain ? 0.6 : reach))), turns: min(2.7, h.curl.turns), gap: h.d.between('gap', 0.05, 0.25), leaves: h.plain ? 0 : h.d.one('leaves between', [3, 5, 7, 7, 9]) },
    abacus: h.plain ? slab(h, 1.3, 0.24, { plan: 'oblong', deep: 0.95 }) : null,
    ...(size !== 1 && { size }),
  };
}

/** Two beasts back to back. The first ones are smooth, with short horns. Later ones have manes, and the last ones collars. */
function beasts(h: Habits, rich = false): Storey {
  const height = h.d.between('beast', 1, 1.3) * (h.plain ? 0.9 : 1);
  const horns = h.d.one('horns', [{ horns: 0.5 }, { horns: 1.5 }, { horns: 1, coil: 1.2 }, { horns: 1.2, coil: 0.8 }, { horns: 0 }]);
  const look = h.plain ? { horns: min(0.5, horns.horns), mane: 0, beard: 0, collar: 0 } : { ...horns, collar: rich ? h.d.one('collar', [0.24, 0.28, 0.36]) : 0 };
  return {
    core: 'oblong', bell: null, bead: cordOf(h, 0.12, 1),
    block: { height: tidy(height), half: tidy(max(0.5, 0.38 * height)), deep: tidy(0.56 * height) },
    creatures: { kind: 'bull', ...look, rise: h.d.between('rise', 0.8, 1.3), tuck: -h.d.between('tuck', 0, 14), locks: h.d.between('locks', 0.1, 0.18), studs: clamp(h.base, 5, 10) },
    abacus: null,
  };
}

/** What has neither bell nor bead lies flat on what is below. */
const flat = (abacus: Raw, size = 1): Storey => ({ bell: null, bead: null, abacus, ...(size !== 1 && { size }) });

/** Discs that step out, one on another. */
const discs = (half: number, high: number, count: number, step = 0.13): Raw =>
  ({ plan: 'round', half: tidy(half), moldings: Array.from({ length: count }, (_, i) => ({ type: 'flat', h: tidy(high / count), ...(i && { from: tidy(step * i) }) })) });

/** A pot. Rows of petals stand round its foot, and tongues reach down to them from its mouth. */
function pot(h: Habits, height: number, rows: number, { tongues = false, belt = false } = {}): Storey {
  const d = dice(`lost ${h.seed} pot`);
  const belly = d.between('belly', 0.46, 0.54);
  const girdle = belt ? max(0.1, 0.12 / height) : 0; // of pearls, above the petals
  const bell = { height: tidy(height), neck: 0.86, taper: 0, flare: 0, bulge: tidy(clamp(height * d.between('bulge', 0.36, 0.48), 0.24, 0.56)), belly };
  const { rim, flutes, ...bare } = h.leaf;
  const behind = { ...bare, hollow: 0.02, thick: 0.025, offset: 0.5 };
  const petals = [{ ...h.leaf, count: h.count, rise: tidy(0.88 * belly) }, { ...behind, count: h.count, rise: tidy(0.96 * belly) }, { ...behind, count: 2 * h.count, rise: tidy(0.985 * belly) }].slice(0, rows);
  const tongue = { hanging: true, count: 2 * h.count, share: 0.96, rise: tidy(1 - belly - girdle - 0.04), base: 0.5, widest: 0.8, tip: 1, hollow: 0.03, rim: 0.02, thick: 0.04, blunt: 0.4, round: 0.3, turnStart: 0.97, turn: 0, reach: 3 };
  return {
    bell, bead: cordOf(h, part(h, height, 0.14)), rings: [...petals, ...(tongues ? [tongue] : [])],
    ...(belt && { friezes: [{ kind: 'pearls', count: inStep(h, 54, 72), from: belly, to: tidy(belly + girdle), border: 0.03, relief: 0.04, lift: 0.03 }] }),
  };
}

/**
 * What stands on a pot: a narrow neck, and a square slab. What falls from the corners of that carries them and strengthens the neck, so the
 * neck can be as narrow and high as they like. Lobed leaves hang from the slab and lie on the shoulders of the pot. Those that curl in spring
 * from the neck, so there the slab is thin, and spreads from the neck in a curve.
 */
function lidded(h: Habits, below: Storey, high: number, { rich = false, spills = true, neck = 0.3, steps = 1 } = {}): Storey[] {
  const d = dice(`lost ${h.seed} lid`);
  const { height, neck: mouth, bulge, belly } = below.bell as Record<string, number>;
  const half = tidy((mouth + bulge) * d.between('half', 1, 1.05));
  const drop = neck + height * (1 - belly);
  const narrow = flat(discs(0.72, neck, steps));
  if (!spills) return [narrow, flat(slab(h, half, high, { rich, plan: 'square' }))];
  if (h.falls === 'leaves') {
    const leaf = { lobes: d.one('lobes', [2, 3, 3, 4]), leaflets: d.one('leaflets', [3, 4, 5]), leafletTip: d.between('leafletTip', 0.2, 0.9), cut: d.between('cut', 0.25, 0.38), pipes: 0.05 };
    const falls = { kind: 'leaves', drop: tidy(drop + d.between('hem', -0.05, 0.12)), wide: tidy(half * d.between('wide', 0.66, 0.84)), ...leaf, turnStart: d.between('start', 0.6, 0.68), turn: d.between('turn', 170, 240) };
    return [narrow, flat({ ...slab(h, half, high, { rich, plan: 'square' }), falls })];
  }
  const rise = d.between('rise', 0.42, 0.62);
  const falls = {
    kind: 'scrolls', drop: tidy(rise + drop + 0.2 * height), rise, inset: 0.05, ...h.curl, turns: min(2.4, h.curl.turns), edge: d.between('edge', 0.12, 0.2),
    radius: tidy(half * d.between('radius', 0.22, 0.27)), flutes: d.one('flutes', [1, 2, 3, 3]), lobes: d.one('frill', [0, 7, 9, 11]), leaflets: d.one('spray', [3, 5, 7, 7, 9]),
  };
  const bell = { height: tidy(rise - 0.05), neck: 0.8, taper: 0, flare: tidy(0.6 * (half - 0.8)), power: 1.6 };
  return [narrow, { bell, bead: null, abacus: { ...slab(h, half + 0.05, rich ? 0.6 * high : max(0.14, 0.4 * high), { rich, plan: 'square' }), falls } }];
}

/** A bell that hangs from a cord. It swells below that, draws in, and turns out again at its lip, and so do its petals. Small ones look out between them. */
function swung(h: Habits, height: number, tiers: number): Storey {
  const d = dice(`lost ${h.seed} swing`);
  const low = (x: number) => tidy(x * clamp(height / 1.4, 0.5, 1));
  const deep = d.chance('deep', 0.5); // then it swells and draws in as far as at Bedsa, not as little as at Sankissa
  const bell = { height: tidy(height), neck: tidy(1 - low(0.18)), taper: d.between('taper', 0.05, 0.1), flare: low(d.between('lip', 0.32, 0.48)), power: d.between('late', 5, 7), bulge: low(d.between('swell', 0.3, 0.42) + (deep ? 0.18 : 0)), belly: d.between('belly', 0.3, 0.45), ...(deep && { waist: low(d.between('waist', 0.12, 0.2)) }), ...(h.wind && { wind: h.wind }) };
  const small = { ...h.leaf, share: 0.6, offset: 0.5, rise: 1, hollow: -0.01, rim: 0, rib: 0, thick: 0.03, blunt: 1, turnStart: 0.8, turn: 60 };
  return { hanging: true, bead: null, bell, rings: [{ ...h.leaf, count: h.count, rise: tiers > 1 ? 0.96 : 1 }, { ...small, count: h.count }].slice(0, tiers) };
}

/** A ribbed cushion in an open box, and slabs on it that step out. */
function boxed(h: Habits, steps: number): Storey[] {
  const d = dice(`lost ${h.seed} box`);
  const high = d.between('box', 0.5, 0.72);
  const ribs = { count: min(40, 2 * h.count), share: 1, rise: 1, base: 1, widest: 0.97, tip: 1, hollow: -0.05, thick: 0.03, turnStart: 0.97, turn: 0, reach: 3 };
  const square = (half: number, moldings: Raw[], more: Raw = {}) => ({ plan: 'square', half: tidy(half), moldings, ...more });
  const step = d.between('step', 0.15, 0.2);
  return [
    { bell: null, bead: cordOf(h, 0.17, 1), abacus: square(1.08, [{ type: 'flat', h: 0.13 }]), size: 0.75 },
    { bell: { height: high, neck: 0.8, taper: 0, flare: 0, bulge: d.between('cushion', 0.16, 0.24), belly: 0.5 }, bead: null, rings: [ribs], size: 1.04 },
    flat(square(1, [{ type: 'flat', h: 0.13 }], { falls: { kind: 'posts', drop: high, inset: 0, wide: d.between('posts', 0.11, 0.17) } })),
    flat(square(0.99, Array.from({ length: steps }, (_, i) => ({ type: 'flat', h: 0.12, ...(i && { from: tidy(step * i) }) }))), 1.28),
  ];
}

/**
 * Tiers of niches that open out from the neck to the slab. Each is higher than the one below it by their ratio, or lower. All round there are
 * as many arches as they count, or twice or three times as many, and each leg stands on the point of an arch below. Some peoples let their
 * legs run down through two tiers, and some put small columns under the lowest ones. The last tier can lie behind an upright wall with
 * foliage above its arches, and niches can be `filled` with that as well.
 */
function arches(h: Habits, height: number, tiers: number, { wall = false, filled = false } = {}): Storey {
  const d = dice(`lost ${h.seed} arches`);
  const sides = h.sides!;
  const columns = !h.plain && d.one('columns', [0, 0, 1]) ? part(h, height, 0.3) : 0;
  const growth = min(h.ratio, 1.5) ** d.one('grows', [1, 1, -1]);
  // Each tier has its share of the height, and so has the wall above the last arches.
  const shares = Array.from({ length: tiers }, (_, i) => growth ** i);
  const wallShare = wall ? shares.at(-1)! * d.between('above', 0.35, 0.5) : 0;
  const share = (height - columns) / (shares.reduce((a, b) => a + b) + wallShare);
  const above = share * wallShare;
  const half = tidy(1 + clamp(d.between('lean', 0.3, 0.5) * (height - columns - above), 0.2, 0.55));
  // As many on each side as make arches a little higher than wide.
  const unit = sides === 4 ? h.base / 4 : 1;
  const count = unit * clamp(round((PI * (1 + half) * tiers) / (0.85 * (height - columns - above) * sides * unit)), ceil(6 / (sides * unit)), floor(24 / (sides * unit)));
  const deep = d.between('deep', 0.03, 0.06);
  const look = { ...h.arch, pier: d.between('pier', 0.12, 0.2), head: d.between('head', 0.65, 0.85), rim: h.plain ? 0 : d.one('rim', [0, 0.025, 0.035]), ...(filled && { foliage: foliageOf(h, 0.12) }) };
  return {
    bell: null, bead: cordOf(h, part(h, height, 0.12)),
    niches: {
      plan: 'rings', half, sides, count, bow: d.between('bow', 0.8, 1.5), open: h.plain ? 0 : d.one('open', [0, 1, 1]), deep,
      neck: columns ? { height: columns, deep, column: d.between('column', 0.05, 0.08) } : null,
      tiers: shares.map((times) => ({ ...look, height: tidy(share * times), plate: tidy(clamp(0.06 * share * times, 0.02, 0.05)) })),
      face: wall ? { height: tidy(above), rim: max(look.rim, 0.035), foliage: foliageOf(h, 0.3 * above), ...(d.one('loops', [0, 1]) && { loops: 1 }) } : null,
    },
  };
}

/** A block that is rounded in below, down to the neck. Boughs grow on its sides, or tongues hang over the neck, and foliage fills what is left. */
function casket(h: Habits, height: number, filled = false): Storey {
  const d = dice(`lost ${h.seed} casket`);
  const cube = { height: tidy(height * d.between('height', 0.88, 1.12)), half: d.between('half', 1.26, 1.5), sides: h.sides, round: d.between('round', 0.34, h.plain ? 0.8 : 0.5), corner: d.one('corner', [0, 0, 0.15]) };
  const bead = cordOf(h, part(h, height, 0.12));
  if (h.plain) return { bell: null, bead, cube };
  const tongues = h.growth === 'boughs' ? null : { out: d.between('out', 0.25, 0.4), rise: tidy(height * d.between('rise', 0.13, 0.2)) };
  const boughs = h.growth === 'tongues' ? null : { size: tidy(height * d.between('size', 0.11, 0.17)), leaf: d.one('leaf', [0, 0.9, 1.1]), arch: d.one('arch', [0, 0.2, 0.25]), turns: d.between('turns', 1, 1.9) };
  return { bell: null, bead, cube: { ...cube, tongues, boughs, ...((filled || !boughs) && { foliage: foliageOf(h, height * d.between('curls', 0.12, 0.2)) }) } };
}

// ---- Plain endings -----------------------------------------------------------------------------------------------------------

/** Their leaf, uncut and so narrow that it is nearly a flute. */
function narrow(h: Habits, rise = 0.96): Raw {
  const { base, widest, tip, hollow } = h.leaf as Record<string, number>;
  return { count: inStep(h, 25, 40), share: 1, base: max(0.75, base), widest: max(0.5, widest), tip, splay: 1, hollow: hollow < 0 ? -0.05 : 0.05, thick: 0.035, arch: 0.05, rise, turnStart: 0.95, turn: 0 };
}

/**
 * The last capital of a people that grew plain again. It must not look like the first one, which was broad and heavy. So this one has thin slabs,
 * fine rings, an outline in one sweep, and at most one kind of carving.
 */
function plainAgain(habits: Habits): Raw {
  const h: Habits = { ...habits, partner: undefined, wind: 0, cord: 'plain', eggs: false, slab: habits.slab === 'plain' ? 'lip' : habits.slab };
  const { d, keeps } = h;
  const tall = d.between('height', 1.06, 1.29);
  const thin = part(h, tall, 0.15);
  const ringed = (count = d.one('fine rings', [1, 2, 3])) => cordOf(h, 0.08, count);
  const smooth = (height: number, outline: Raw = {}): Raw => ({ height: tidy(height), neck: 0.95, taper: 0, flare: 0, ...outline });
  const sweep = (height: number, flare = d.between('last flare', 0.24, 0.36)) => smooth(height, { taper: 0.03, flare, power: d.between('last curve', 2.2, 3.2) });
  const under = (storey: Storey, half = lipOf(storey) + 0.08): Storey => ({ ...storey, abacus: slab(h, half, thin) });
  const oblong = (half: number, deep: number) => slab(h, half, thin, { plan: 'oblong', deep });
  /** With what they keep on it. A band of ornament is so high, and lies at the foot, or below the lip if it reaches out as far as `lip`. */
  const dressed = (storey: Storey, high = 0.3, lip = 0): Storey => {
    if (keeps === 'nothing') return storey;
    if (keeps === 'leaves') return { ...storey, rings: [narrow(h)] };
    const share = high / (storey.bell as Record<string, number>).height;
    const from = lip ? 0.97 - share : 0.05;
    const { curls, pendant, links, ...simple } = ornament(h, high - 0.05, 2 * PI * (lip || 1));
    return { ...storey, friezes: [{ ...simple, from: tidy(from), to: tidy(from + share), border: 0.025, relief: 0.035 }] };
  };
  const drum = (height: number) => dressed({ bell: smooth(height), bead: ringed(1) }, height - 0.04);
  const plinth = () => drum(h.ornament === 'ribbon' ? 0.5 : 0.36);
  const cap = (height: number, out: number): Storey => ({ bell: null, bead: ringed(3), echinus: { height, out }, abacus: slab(h, 1.05 + out, thin) });
  const curl = { ...h.curl, rounds: 1, edge: 0.045, hollow: 0.1, eye: min(0.16, h.curl.eye) };
  /** Two scrolls at the ends of a low block. */
  const bracket = (half: number, height: number, radius: number, turns: number): Storey => ({
    core: 'oblong', bell: null, bead: ringed(1), echinus: { height: 0.2, out: 0.13 }, block: { height, half, deep: 1 },
    volutes: { attach: 'joined', ...curl, radius, turns, straps: 0, leaves: 0 }, abacus: oblong(half + 0.04, 1),
  });
  /** On a low drum, if there is anything to carve on that. */
  const raised = (storey: Storey) => (keeps === 'nothing' ? storey : stack(drum(0.42), storey));

  switch (h.idea) {
    case 'cup':
      return under(dressed({ bell: sweep(tall), bead: ringed() }));
    case 'bud':
      return under(dressed({ bell: smooth(0.9 * tall, { bulge: 0.17, belly: 0.42 }), bead: ringed() }), 1.16);
    case 'basket': // pressed flat in the end, like a Doric cushion
      return keeps === 'nothing' ? stack(drum(0.36), cap(0.34, 0.28)) : under(dressed({ bell: smooth(tall, { taper: 0.05, flare: 0.1, power: 8, bulge: 0.2, belly: 0.5 }), bead: ringed() }, 0.3, 1.12), 1.2);
    case 'hourglass': {
      const below = (height: number): Storey => ({ hanging: true, bead: null, bell: sweep(height) });
      return keeps === 'ornament'
        ? stack(below(0.45 * tall), drum(0.32), under({ bell: sweep(0.5 * tall), bead: ringed(1) }))
        : stack(dressed(below(0.5 * tall)), under(dressed({ bell: sweep(0.55 * tall), bead: ringed(3) })));
    }
    case 'tower': {
      const [count, share] = keeps === 'nothing' ? [3, 0.34] : [2, 0.55];
      return stack(...Array.from({ length: count }, (_, i): Storey => {
        const last = i === count - 1;
        const cup: Storey = { bell: sweep(share * tall, 0.27), bead: ringed(4 - count), ...(i && { size: 0.9 }) };
        const done = keeps === 'leaves' || last ? dressed(cup, 0.26) : cup;
        return last ? under(done) : done;
      }));
    }
    case 'bundle': {
      const top = keeps === 'ornament' ? under(drum(0.34), 1.16) : under(dressed({ bell: sweep((keeps === 'leaves' ? 0.65 : 0.5) * tall), bead: ringed(3) }));
      return stack({ ...stems(h, 0.42 * tall, h.many > 12 ? h.many : 2 * h.many), bead: ringed(1) }, top);
    }
    case 'canopy': {
      const eaves = (height: number): Storey => ({ hanging: true, bead: null, bell: smooth(height, { taper: 0.2, flare: 0.27, power: 2 }) });
      const roofs = keeps === 'leaves' ? [dressed(eaves(0.6 * tall))] : keeps === 'ornament' ? [drum(0.32), eaves(0.5 * tall)] : [eaves(0.33 * tall), { ...eaves(0.33 * tall), size: 0.92 }];
      return stack(...roofs, cap(0.2, 0.18));
    }
    case 'scrolls':
      return raised(bracket(1.02, 0.44, 0.42, min(2.4, h.curl.turns)));
    case 'branches': // wide apart, with the slab right on top of them
      return raised({
        core: 'oblong', bell: null, bead: ringed(2), block: { height: tidy(0.8 * tall), half: 1, deep: 0.62 },
        volutes: { attach: 'apart', ...curl, radius: tidy(0.71 * tall), turns: 1.25, power: 1, gap: 0.4, leaves: 0 }, abacus: oblong(1.3, 0.95),
      });
    case 'grove': {
      const stalks: Storey = {
        bell: smooth((keeps === 'ornament' ? 1.05 : 1.2) * tall, { neck: 0.98, taper: 0.07, flare: 0.14, power: 5 }), bead: ringed(2), rings: keeps === 'leaves' ? [narrow(h, 0.34)] : [],
        volutes: { attach: 'stalks', ...curl, rise: 0.4, reach: 0.83, radius: 0.24, turns: 1.6, helix: d.one('helices', [0, 0.8]), leaves: 0 },
        abacus: { ...slab(h, 1.28, 0.16, { plan: 'concave' }), half: 1.56, curve: 0.28 },
      };
      return keeps === 'ornament' ? stack(drum(0.36), stalks) : stalks;
    }
    case 'beasts': // two small scrolls where their heads were
      return raised(bracket(1.3, 0.38, 0.38, 1.25));
    case 'pot': { // nothing falls any more, so its neck is thick and low
      const round = dressed({ bell: smooth(0.85 * tall, { bulge: 0.3, belly: 0.5 }), bead: ringed() }, 0.28);
      return stack(round, flat(discs(0.86, 0.1, 1)), flat(slab(h, 1.2, thin, { plan: 'round' })));
    }
    case 'arches': { // one tier, with arches as narrow as flutes
      const many = inStep(h, 18, 24);
      const tier = (height: number): Storey => ({ bell: null, bead: ringed(1), niches: { plan: 'rings', half: tidy(1 + d.between('last lean', 0.14, 0.22)), sides: many, count: 1, open: 0, tiers: [{ ...h.arch, height: tidy(height), plate: 0, spring: 0.6, pier: 0.16, head: 0.85 }] }, abacus: slab(h, 1.34, thin, { plan: 'round' }) });
      return keeps === 'nothing' ? tier(0.8 * tall) : stack(keeps === 'leaves' ? dressed({ bell: smooth(0.55 * tall), bead: ringed() }) : plinth(), tier(0.5 * tall));
    }
    case 'casket': { // no more than a bowl
      const bowl = (height: number): Storey => ({ bell: null, bead: ringed(1), cube: { height: tidy(height), half: 1.24, sides: h.sides, round: 0.9, corner: 0.2 }, abacus: slab(h, 1.3, thin) });
      return keeps === 'nothing' ? bowl(0.7 * tall) : stack(keeps === 'leaves' ? dressed({ bell: smooth(0.6 * tall), bead: ringed() }) : plinth(), bowl(0.48 * tall));
    }
    case 'bell': {
      const plain = dressed({ hanging: true, bead: null, bell: smooth(0.85 * tall, { taper: 0.04, flare: 0.3, power: 6, bulge: 0.16, belly: 0.36 }) });
      return stack({ bell: null, bead: ringed() }, plain, { bell: null, bead: ringed(1), abacus: slab(h, 1.2, thin) });
    }
  }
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

/**
 * Every capital of a people grows out of the one before: 0 is the first period, 2 the last. Real ones went much the same way. First came the
 * bare idea, such as a cushion with a slab on it. Then it was worked out. In the end, builders joined what had been apart, as the Romans did
 * with leaves and scrolls: that made capitals richer, but hardly any taller. A few peoples end otherwise, with towers or with less and less.
 */
function build(habits: Habits, age: number): Raw {
  const { d } = habits;
  const h = age ? habits : atFirst(habits);
  const [last, soars] = [age === 2, age === 2 && h.towers];
  if (last && h.keeps) return plainAgain(h);
  const tall = tidy(d.between('height', 0.92, 1.12) * (soars ? 1.6 : [1.15, 1.5, 1.4][age]));
  const thick = part(h, tall, h.plain ? 0.25 : d.one('slab height', [0.16, 0.2, 0.25]));
  const over = h.kind === 'hook' || h.kind === 'acanthus' ? 0.2 : d.between('overhang', 0.05, 0.18);
  const rich = last && (!!h.sides || d.chance('rich slab', 0.75)); // what has walls has no other place for straps
  /** With the slab on it that carries the beam. */
  const under = (storey: Storey, half = lipOf(storey) + over): Storey => ({ ...storey, abacus: slab(h, half, thick, { rich }) });
  /** A bell with nothing on it. */
  const bare = (share: number): Storey => ({ ...cup(h, part(h, tall, share), { tiers: 1 }), rings: [] });
  const frieze = () => band(h, part(h, tall, 0.34));
  const leaves = (tiers: number, share = 1, more: Partial<Leaves> = {}) => cup(h, share === 1 ? tall : part(h, tall, share), { tiers, ...more });
  const hanging = (share: number, tiers = 1) => skirt(h, part(h, tall, share), tiers);
  type Way = () => Raw;
  /** What they build first, and next. Late capitals go one way or another, and so do towers. */
  const grown = (early: Way, high: Way, late: Way[], towers: Way[]) => (soars ? d.one('tower', towers) : last ? d.one('late', late) : age ? high : early)();

  switch (h.idea) {
    case 'cup':
      return grown(
        () => under(leaves(1, 1, { low: d.chance('bare bell', 0.5) })),
        () => under(leaves(2)),
        [
          () => stack(frieze(), under(leaves(3, 1, { mixed: true }))),
          () => stack(hanging(0.5), under(leaves(2, 1, { mixed: true }))),
          () => stack(leaves(2, 0.7), scrolls(h, 0.9, rich)),
        ],
        [
          () => stack(hanging(0.6), leaves(3, 1, { mixed: true }), frieze(), under(leaves(1, 0.62, { odd: true }))),
          () => stack(leaves(2), frieze(), leaves(2, 0.62, { odd: true }), scrolls(h, 0.9)),
        ],
      );
    case 'bud': {
      const half = 1.1 + d.between('overhang', 0.05, 0.18);
      return grown(
        () => under(bud(h, tall, 1), half),
        () => under(bud(h, tall, 2), half),
        [
          () => stack(frieze(), under(bud(h, tall, 3), half)),
          () => stack(hanging(0.5), under(bud(h, tall, 3), half)),
          () => stack(bud(h, tall, 3), under(band(h, part(h, tall, 0.3)), half)),
        ],
        [
          () => stack(hanging(0.6), bud(h, tall, 3), frieze(), under(leaves(1, 0.62))),
          () => stack(frieze(), bud(h, tall, 3), leaves(1, 0.62), under(bud(h, part(h, tall, 0.5), 2), half)),
        ],
      );
    }
    case 'basket':
      return grown(
        () => under(basket(h, tall, 0)),
        () => under(basket(h, tall, 1)),
        [
          () => stack(leaves(1, 0.55), under(basket(h, tall, 2))),
          () => stack(hanging(0.5), under(basket(h, tall, 2))),
          () => stack(basket(h, tall * 0.8, 2), scrolls(h, 0.9, rich)),
        ],
        [
          () => stack(hanging(0.6), basket(h, tall, 2), frieze(), scrolls(h)),
          () => stack(leaves(1, 0.6), basket(h, tall, 2), leaves(1, 0.6), scrolls(h, 0.9)),
        ],
      );
    case 'hourglass':
      return grown(
        () => stack(hanging(0.6), under(bare(0.5))),
        () => stack(hanging(0.55), under(leaves(1, 0.7))),
        [
          () => stack(hanging(0.5, 2), frieze(), under(leaves(2, 0.7))),
          () => stack(hanging(0.8, 2), frieze(), cushion(h, thick, rich)),
          () => stack(hanging(0.6, 2), under(basket(h, tall * 0.8, 2))),
          () => stack(hanging(0.5, 2), leaves(1, 0.6), scrolls(h, 0.9, rich)),
        ],
        [
          () => stack(hanging(0.8, 2), frieze(), leaves(2), scrolls(h, 0.9)),
          () => stack(hanging(0.8, 2), leaves(1, 0.7), { ...hanging(0.5), size: 0.85 }, under(leaves(1, 0.6))),
        ],
      );
    case 'tower': {
      const cups = (count: number, share: number, tiers = 1) => {
        const all = Array.from({ length: count }, (_, i): Storey => ({ ...leaves(tiers, share, { odd: i % 2 > 0 }), ...(i && { size: tidy(clamp(h.ratio ** -0.35, 0.78, 0.94)) }) }));
        // Where leaves wind, those of the next storey wind back.
        if (h.wind) all.forEach((cup, i) => i % 2 && ((cup.bell as Raw).wind = -h.wind));
        return [...all.slice(0, -1), under(all.at(-1)!)];
      };
      return grown(
        () => under(leaves(1)),
        () => stack(...cups(2, 0.6)),
        [() => stack(...cups(3, 0.5)), () => stack(frieze(), ...cups(2, 0.6)), () => stack(...cups(2, 0.7, 2))],
        [() => stack(...cups(4, 0.7))],
      );
    }
    case 'bundle': {
      // The cord that ties them goes round several times.
      const tied = (storey: Storey): Storey => ({ ...storey, bead: cordOf(h, part(h, tall, 0.22), d.one('rounds of the cord', [3, 4, 5])) });
      const crown = tied(d.one('crown', [() => bud(h, tall * 0.8, 2), () => leaves(2, 0.8)])());
      const half = max(1.1, lipOf(crown)) + over;
      const bound = (share: number) => stems(h, part(h, tall, share));
      return grown(
        () => stack(bound(0.7), cushion(h, thick)),
        () => stack(bound(0.4), under(crown, half)),
        [
          () => stack(bound(0.35), frieze(), under(crown, half)),
          () => stack(hanging(0.5), bound(0.35), under(crown, half)),
        ],
        [
          () => stack(bound(0.45), tied(leaves(1, 0.45)), bound(0.45), under(crown, half)),
          () => stack(bound(0.45), tied(frieze()), bound(0.45), under(crown, half)),
          () => stack(hanging(0.6), bound(0.45), tied(frieze()), bound(0.45), under(crown, half)),
        ],
      );
    }
    case 'canopy': {
      const smaller = h.ratio ** -0.4;
      const roofs = (count: number, share: number) => Array.from({ length: count }, (_, i) => roof(h, tall * share, i ? smaller : 1));
      return grown(
        () => stack(...roofs(1, 0.75), cushion(h, thick)),
        () => stack(...roofs(2, 0.5), cushion(h, thick)),
        [
          () => stack(frieze(), ...roofs(2, 0.5), cushion(h, thick, rich)),
          () => stack(...roofs(2, 0.5), under(leaves(1, 0.55))),
          () => stack(...roofs(3, 0.48), cushion(h, thick, rich)),
        ],
        [
          () => stack(...roofs(5, 0.55), cushion(h, thick, rich)),
          () => stack(frieze(), ...roofs(3, 0.55), under(leaves(2, 0.75))),
        ],
      );
    }
    case 'scrolls':
      return grown(
        () => scrolls(h),
        () => stack(frieze(), scrolls(h)),
        [
          () => stack(hanging(0.6), scrolls(h, 1, rich)),
          () => stack(leaves(2, 0.7), scrolls(h, 1, rich)),
        ],
        [
          () => stack(hanging(0.8, 2), frieze(), scrolls(h), scrolls(h, 0.8)),
          () => stack(leaves(2), scrolls(h), scrolls(h, 0.8), scrolls(h, 0.8)),
        ],
      );
    case 'branches': {
      const lower = (share: number, tiers: number) => (d.chance('hangs', 0.5) ? hanging(share, tiers) : leaves(tiers, share));
      const plate = slab(h, 0.95, part(h, tall, 0.12), { plan: 'oblong', deep: 0.8 });
      return grown(
        () => branches(h, tall),
        () => branches(h, tall),
        [
          () => stack(lower(0.55, 1), branches(h, tall)),
          () => stack(frieze(), branches(h, tall)),
        ],
        [
          () => stack(lower(0.8, 2), frieze(), branches(h, tall)),
          () => stack(hanging(0.6), { ...branches(h, tall * 0.9), abacus: plate }, branches(h, tall * 0.9, 0.74)),
        ],
      );
    }
    case 'grove': {
      /** Stalks with scrolls at their ends grow behind the leaves. */
      const grove = (helix: number): Storey => {
        const { bell, bead } = leaves(1);
        return {
          bell: { ...(bell as Raw), height: tidy(tall * (last ? 1.3 : 1.15)), neck: 0.98, taper: 0.07, flare: 0.14, power: 5, bulge: 0 }, bead,
          rings: ringsOf(h, { tiers: last ? 2 : 1 }).slice(-2).map((ring, i, { length }) => ({ ...ring, rise: length > 1 && !i ? 0.52 : 0.33 })),
          volutes: { attach: 'stalks', ...h.curl, rise: 0.53, reach: 0.83, radius: 0.23, turns: min(2.4, h.curl.turns), helix },
          abacus: { ...slab(h, 1.28, 0.32, { plan: 'concave' }), half: 1.56, curve: 0.28, cut: d.one('cut', [0, 0.15, 0.2]), ...(last && { flower: { size: 0.2, petals: clamp(h.base, 5, 12) } }) },
        };
      };
      return grown(
        () => under(leaves(1, 1, { low: true })),
        () => grove(0),
        [() => grove(0.85), () => stack(frieze(), grove(0.85))],
        [() => stack(hanging(0.6), frieze(), grove(0.85)), () => stack(leaves(2), frieze(), grove(0.85))],
      );
    }
    case 'beasts': {
      // They lie on a slab of their own.
      const plinth = (storey: Storey): Storey => ({ ...storey, abacus: slab(h, max(1.3, lipOf(storey) + over), part(h, tall, 0.14)) });
      return grown(
        () => stack(cushion(h, part(h, tall, 0.14)), beasts(h)),
        () => stack(plinth(leaves(1, 0.6)), beasts(h)),
        [
          () => stack(plinth(leaves(2, 0.8)), beasts(h, true)),
          () => stack(plinth(basket(h, tall * 0.7, 2)), beasts(h, true)),
          () => stack(frieze(), plinth(leaves(1, 0.55)), beasts(h, true)),
        ],
        [
          () => stack(hanging(0.6), leaves(2), plinth(frieze()), beasts(h, true)),
          () => stack(frieze(), basket(h, tall, 2), plinth(leaves(1, 0.55)), beasts(h, true)),
        ],
      );
    }
    case 'pot': {
      const steps = d.one('steps of the neck', [1, 2, 3]);
      const neck = d.between('neck', 0.28, 0.5);
      const lid = max(0.42, thick);
      const full = pot(h, 0.8 * tall, 3, { tongues: true, belt: true });
      const first = pot(h, 0.72 * tall, 1);
      const next = pot(h, 0.76 * tall, 2, { tongues: true });
      return grown(
        () => stack({ ...first, rings: d.chance('bare pot', 0.5) ? [] : first.rings }, ...lidded(h, first, thick, { spills: false, neck: 0.12 })),
        () => stack(next, ...lidded(h, next, thick, { neck: 0.8 * neck, steps })),
        [
          () => stack(full, ...lidded(h, full, lid, { rich, neck, steps })),
          () => stack(frieze(), full, ...lidded(h, full, lid, { rich, neck, steps })),
          () => stack(hanging(0.5), next, ...lidded(h, next, lid, { rich, neck, steps })),
        ],
        [
          () => stack(frieze(), full, ...lidded(h, full, 0.24, { neck, steps }), { ...next, size: 0.86 }, ...lidded(h, next, lid, { neck, steps })),
          () => stack(hanging(0.6), full, ...lidded(h, full, 0.24, { neck, steps }), { ...next, size: 0.86 }, ...lidded(h, next, lid, { neck, steps })),
        ],
      );
    }
    case 'arches': {
      const on = (storey: Storey) => under(storey, (storey.niches as Record<string, number>).half + over);
      return grown(
        () => on(arches(h, 0.85 * tall, 1)),
        () => on(arches(h, tall, 2)),
        [
          () => stack(frieze(), on(arches(h, tall, 2, { wall: true }))),
          ...(h.ornament === 'ribbon' ? [] : [
            () => on(arches(h, 1.3 * tall, 3, { wall: true, filled: true })),
            () => stack(leaves(1, 0.6), on(arches(h, 0.9 * tall, 2, { filled: true }))),
          ]),
        ],
        [
          () => stack(leaves(2), frieze(), on(arches(h, 1.2 * tall, 3, { wall: true, filled: true }))),
          () => stack(hanging(0.6), arches(h, 0.8 * tall, 2), frieze(), on(arches(h, tall, 3, { wall: true }))),
        ],
      );
    }
    case 'casket': {
      const on = (storey: Storey) => under(storey, (storey.cube as Record<string, number>).half + over);
      return grown(
        () => on(casket(h, 0.8 * tall)),
        () => on(casket(h, 0.85 * tall)),
        [
          () => stack(frieze(), on(casket(h, 0.95 * tall, true))),
          ...(h.ornament === 'ribbon' ? [] : [
            () => stack(leaves(1, 0.6), on(casket(h, 0.9 * tall, true))),
            () => stack(hanging(0.5), on(casket(h, 0.9 * tall, true))),
          ]),
        ],
        [
          () => stack(leaves(2), frieze(), on(casket(h, tall, true))),
          () => stack(frieze(), casket(h, 0.8 * tall, true), frieze(), on({ ...casket(h, 0.6 * tall), size: 0.9 })),
        ],
      );
    }
    case 'bell': {
      const ring: Storey = { bell: null, bead: cordOf(h, 0.14, 1) };
      /** A slab with a cord below it, hardly wider than the lip of the bell. */
      const hung = (high: number, more = false): Storey => ({ bell: null, bead: cordOf(h, 0.15, more ? 2 : 1), abacus: slab(h, d.between('half of the slab', 1.24, 1.4), high, { rich: more }) });
      return grown(
        () => stack(swung(h, 0.85 * tall, 0), hung(thick)),
        () => stack(ring, swung(h, 0.9 * tall, 1), hung(thick)),
        [
          () => stack(ring, swung(h, tall, 2), hung(max(0.4, thick), true)),
          () => stack(ring, swung(h, tall, 1), ...boxed(h, d.one('slabs', [3, 4]))),
          () => stack(frieze(), swung(h, 0.9 * tall, 2), cushion(h, thick, rich)),
        ],
        [
          () => stack(frieze(), swung(h, tall, 2), frieze(), ...boxed(h, 4)),
          () => stack(ring, swung(h, 0.9 * tall, 2), leaves(1, 0.6), scrolls(h, 0.9)),
        ],
      );
    }
  }
}
