// A preset is a JSON file: which parts exist, plus the numbers that stretch them.
// The tables below are the only list of settings. Defaults, validation, sliders and random presets all read them.
import { mix, randomFor } from './math.ts';
import { isObject, readNumber, readNumbers, Mistake, unknownKeys, whole, type Raw, type Setting, type Table, type Values } from './settings.ts';

// Lengths are in neck radii.

export const bellSettings = {
  height: [1.75, 0.3, 3, 'height of the bell, from the bead to the abacus'],
  neck: [0.93, 0.8, 1, 'radius at the foot, tucked inside the bead'],
  taper: [0.1, 0, 0.3, 'straight widening from foot to lip'],
  flare: [0.16, 0, 0.6, 'extra widening that curves out toward the lip'],
  power: [4, 1, 8, 'how late the flare begins'],
  bulge: [0, 0, 0.8, 'how far it swells out between foot and lip, like a pot'],
  belly: [0.4, 0.2, 0.8, 'where it swells out most, as a share of its height'],
  waist: [0, 0, 0.3, 'how far it is drawn in between there and the lip, so that its outline is an S'],
  wind: [0, -90, 90, 'how far the leaves wind round it on their way up, in degrees'],
} as const satisfies Table;

/** For a capital that stands on another. */
export const standingSettings = {
  size: [1, 0.5, 1.5, 'size of a capital next to the one that it stands on'],
} as const satisfies Table;

export const beadSettings = {
  size: [0.15, 0.06, 0.3, 'height of the bead'],
  count: [1, 1, 5, 'beads stacked one on another'],
  cuts: [0, 0, 72, 'pearls that each bead is cut into; 0 leaves it plain'],
  twist: [0, -2, 2, 'how far the cuts lean, which makes a rope of the pearls'],
  reels: [0, 0, 3, 'thin discs between one pearl and the next'],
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
  ogee: [0, 0, 1, 'how far the tip is drawn out into a fine point, like that of a lotus petal'],
  splay: [0, 0, 1, 'how much the leaf widens as it leans out; at 1, tips stay as close to each other as feet'],
  hollow: [0, -0.12, 0.12, 'shape of the face: hollow above 0, bulging below'],
  rim: [0, 0, 0.08, 'width of the border of the face: flat round a hollow, a raised round beside a bulge; 0 leaves it out'],
  flutes: [1, 1, 4, 'hollows or bulges side by side, on a face with a border'],
  arch: [0.25, 0, 0.8, 'how far the sides droop where the leaf turns over, as a share of its half width'],
  rib: [0, 0, 0.08, 'height of the midrib; 0 leaves it out'],
  thick: [0.06, 0.02, 0.12, 'how far the leaf stands out from what it lies against'],
  blunt: [0, 0, 1, 'how the leaf ends: 0 thins out to an edge, 1 swells to three times its thickness and is cut off'],
  round: [0, 0, 1, 'how far a blunt end is rounded off, like a lip; at 0 it is cut off square'],
  turnStart: [0.75, 0.3, 0.97, 'where along the leaf the turn begins; delayed if the tip would not fit'],
  turn: [140, 0, 300, 'how far the tip turns, in degrees: 90 is level, 180 points down'],
  tightness: [1.6, 1, 4, 'an even curl at 1; higher saves the curl for the end of the turn'],
  hang: [0, 0, 0.6, 'share of the turned part that hangs straight once the turn is done'],
  vary: [0, 0, 1, 'how much each leaf differs from the next, as if carved by hand'],
  // What a nested leaf is made of. Its outline and its curve are those of the plain leaf above. It has no border and no blunt end.
  lobes: [0, 0, 5, 'lobes on each side, which make the leaf an acanthus; 0 leaves it plain'],
  leaflets: [5, 3, 7, 'leaflets in each lobe'],
  leafletTip: [0.2, 0, 1, 'outline of the leaflets, from pointed and Greek (0) to round and Roman (1)'],
  cut: [0.4, 0.1, 0.8, 'how deep the lobes are cut into leaflets'],
  waist: [0.15, 0, 0.3, 'how far the leaflets draw together between the foot and the lobes, as a share of the half width'],
  pipes: [0.03, 0, 0.06, 'height of the pipes, the ridges that run down from the eyes between the lobes; 0 leaves them out'],
} as const satisfies Table;

/** Foliage that fills a field: leaves that wind into curls, and small ones in the gaps. */
export const foliageSettings = {
  size: [0.12, 0.05, 0.5, 'radius of the largest curls; smaller ones fill what is left'],
  turns: [1.2, 0.8, 2.5, 'how often each winds round its eye; broad scrolls always do so once'],
  thick: [0.8, 0.4, 1, 'width of the leaves, as a share of the room between their turns'],
  spray: [0, 0, 7, 'pointed leaves that spread from one point in the place of each curl, like ivy; 0 leaves it a curl'],
  buds: [1, 0, 1, 'size of the small leaves in the gaps; 0 leaves them out'],
  groove: [0, 0, 0.04, 'width of the grooves between broad scrolls that fill the whole field; at 0 the leaves are narrow and stand on stems'],
  relief: [0.04, 0.02, 0.1, 'how far it stands out'],
} as const satisfies Table;

/** Boughs on the sides of a cube. Each rises from the neck and forks: into a scroll at a lower corner, and a smaller one in the middle. */
export const boughSettings = {
  size: [0.2, 0.08, 0.4, 'radius of the scrolls at the lower corners'],
  inner: [0.95, 0, 1.2, 'size of those in the middle, next to them; 0 leaves them out'],
  rise: [0.65, 0.2, 1.4, 'how high the scrolls lie, compared with where the sides begin to stand upright'],
  turns: [1.25, 0.8, 2.5, 'how often each winds round its eye'],
  thick: [0.94, 0.5, 1, 'width of the boughs, as a share of the room between their turns'],
  leaf: [0.9, 0, 1.5, 'width of the leaf round each outer scroll, as a share of its radius; 0 leaves it out'],
  arch: [0.2, 0, 0.4, 'width of the broad leaves that rise from there and meet at the top; 0 leaves them out'],
  collar: [0.8, 0, 2, 'width of the collar on each bough; 0 leaves it out'],
  relief: [0.07, 0.03, 0.15, 'how far they stand out'],
} as const satisfies Table;

/** Leaves like tongues, which spring from the neck below a cube and hang over, one on each side of every bough. */
export const tongueSettings = {
  out: [0.35, 0.1, 0.6, 'how far they reach out from the neck'],
  rise: [0.24, 0.08, 0.5, 'how high they rise above it on their way'],
  tip: [0.45, 0.1, 1, 'width of their tips, compared with that at the neck'],
  hollow: [0.07, 0, 0.2, 'how far the stone below them is hollowed out'],
} as const satisfies Table;

/** What all friezes have. */
const bandSettings = (count: number, rows: number) =>
  ({
    from: [0.08, 0, 0.9, 'where its lower edge lies on the bell, as a share of the height of that'],
    to: [0.92, 0.1, 1, 'where its upper edge lies'],
    border: [0.04, 0, 0.1, 'width of the plain rounds that run along both edges; 0 leaves them out'],
    count: [count, 3, 40, 'how often the pattern comes round the bell'],
    rows: [rows, 1, 8, 'rows of it, one above the other'],
    relief: [0.05, 0.02, 0.1, 'how far it stands out'],
    lift: [0, 0, 0.15, 'how far all of it stands off what it lies on, on a ground of its own'],
  }) satisfies Record<string, Setting>;

/** One table for each kind of frieze. */
export const friezeSettings = {
  /** Rays that spread from a heart: rosettes, palmettes, lotus flowers, and all that lies between them. */
  fans: {
    ...bandSettings(12, 1),
    rays: [7, 1, 16, 'rays of each fan'],
    spread: [220, 30, 360, 'how far they spread, in degrees; at 360 it is a rosette'],
    crown: [0.2, 0, 0.7, 'how much shorter the rays get from the middle to the sides'],
    tip: [0.8, 0, 1, 'outline of the rays, from pointed (0) to round (1)'],
    heart: [0.2, 0, 0.5, 'radius of the knob in the middle, as a share of the length of the rays; 0 leaves it out'],
    curls: [0, 0, 1, 'size of the two scrolls from which a fan springs; 0 leaves them out'],
    pendant: [0, 0, 1, 'size of the fans that hang between the others, as a share of those; 0 leaves them out'],
    links: [0, 0, 1, 'thickness of the bows that join the fans; 0 leaves them out'],
  },
  /** Running scrolls: a cord winds out of each eye and into the next. */
  scrolls: {
    ...bandSettings(10, 1),
    turns: [1.25, 0.5, 2.5, 'how often each cord winds round the eye'],
    thick: [0.75, 0.3, 1, 'width of the cord, as a share of the room between its turns'],
    eye: [0.14, 0.05, 0.4, 'radius of the eye, as a share of that of the scroll'],
    mirror: [0, 0, 1, 'at 1, every second scroll winds the other way'],
  },
  /** A plait, or basketwork if there are many strands. */
  plait: {
    ...bandSettings(16, 1),
    strands: [2, 2, 9, 'strands that go over and under each other'],
    thick: [0.75, 0.3, 1, 'width of the strands, as a share of the room for them'],
    eyes: [0.8, 0, 1, 'size of the knobs in the gaps, as a share of the room there; 0 leaves them out'],
  },
  /** Scales that overlap, like those of a fish or a pine cone. */
  scales: {
    ...bandSettings(16, 4),
    tip: [0.8, 0, 1, 'outline of the scales, from pointed (0) to round (1)'],
    rib: [0, 0, 0.05, 'height of a rib down their middle; 0 leaves it out'],
  },
  /** Lozenges, or stepped ones as on mud brick walls. */
  lozenges: {
    ...bandSettings(14, 1),
    steps: [2, 1, 4, 'how many lie one on another, each smaller than the last'],
    stairs: [0, 0, 6, 'stairs on each of their four sides; 0 makes them straight'],
  },
  /** A string of pearls, or a rope. */
  pearls: {
    ...bandSettings(36, 1),
    count: [36, 3, 72, 'pearls round the bell'],
    reels: [0, 0, 3, 'thin discs between one pearl and the next, which draws the pearls out'],
    twist: [0, -2, 2, 'how far they lean, which makes a rope of them'],
  },
  /** Stepped frets, as in Mexico: stairs that run out into a hook. Without stairs they are a key pattern. */
  frets: {
    ...bandSettings(12, 1),
    stairs: [5, 0, 8, 'stairs in each flight; 0 leaves them out'],
    legs: [4, 2, 7, 'legs of the hook, each at a right angle to the last; fewer if there is no room'],
    thick: [0.55, 0.3, 0.8, 'width of its legs, as a share of the way from one to the next'],
  },
  /** Foliage as in the Alhambra: broad leaves that wind into curls. */
  foliage: {
    ...foliageSettings,
    ...bandSettings(16, 1),
    relief: foliageSettings.relief,
    pendant: [0, 0, 1, 'at 1, every second one hangs from the upper edge'],
  },
  /** Straight straps that cross on a slant, go over and under each other, and turn back at the edges. */
  straps: {
    ...bandSettings(64, 2),
    count: [64, 4, 240, 'how often they cross on their way round'],
    thick: [0.6, 0.3, 0.9, 'width of the straps, as a share of the room for them'],
    eyes: [0.6, 0, 1, 'size of the squares in the gaps, as a share of the room there; 0 leaves them out'],
  },
  /** A ribbon that runs down and up again in loops like the letter U, with straps on it, and a stem in each loop. */
  ribbon: {
    ...bandSettings(8, 2),
    count: [8, 3, 24, 'loops of the ribbon round the bell; the middle of the front lies between two of them'],
    rows: [2, 0, 4, 'how often the straps on it cross from one of its edges to the other; 0 leaves it plain'],
    border: [0, 0, 0.1, 'width of the plain rounds that run along both edges of the frieze; 0 leaves them out'],
    wide: [0.64, 0.3, 0.9, 'width of the ribbon, as a share of the room for it'],
    slot: [0.45, 0.1, 0.9, 'how much of what it leaves free lies inside the loops, and not between them'],
    edge: [0.14, 0, 0.3, 'width of the rounds along its edges, as a share of its own; 0 leaves them out'],
    thick: [0.6, 0.3, 0.9, 'width of the straps, as a share of the room for them'],
    eyes: [0, 0, 1, 'size of the squares in their gaps, as a share of the room there; 0 leaves them out'],
    stem: [0.6, 0, 0.9, 'width of the stem in each loop, as a share of the room there; 0 leaves it out'],
  },
} as const satisfies Record<string, Table>;

export const moldingSettings = {
  h: [0.1, 0.02, 0.6, 'height'],
  from: [0, -0.4, 0.6, 'overhang at the bottom edge, from the half width'],
  to: [0, -0.4, 0.6, 'overhang at the top edge; same as `from` if left out'],
} as const satisfies Table;

export const moldingTypes = ['flat', 'ovolo', 'cavetto', 'torus'] as const;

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
  round: {
    half: [1.36, 0.7, 2, 'radius of the disc'],
  },
  many: {
    half: [1.36, 0.7, 2, 'half the width, from the axis to the middle of a side'],
    sides: [8, 3, 24, 'number of sides; the middle of one faces the viewer'],
    bow: [0, -0.3, 0.3, 'how far each side curves out, like a petal, or in if less than 0'],
  },
} as const satisfies Record<string, Table>;

export const flowerSettings = {
  size: [0.28, 0.1, 0.5, 'radius of the flower in the middle of each side; smaller if the abacus is too low for it'],
  petals: [6, 4, 16, 'number of its petals'],
} as const satisfies Table;

const { count: _count, offset: _offset, share: _share, rise: _rise, reach: _reach, standoff: _standoff, ...leafSettings } = ringSettings;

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

/** What hangs from an abacus and falls over whatever is below. */
const hangingSettings = (drop: number, least = 0.4) =>
  ({
    drop: [drop, least, 2.5, 'how far down they fall from the underside of the abacus'],
    inset: [0.03, 0, 0.6, 'how far they stay in from the edge of the abacus'],
    deep: [0.3, 0.12, 0.8, 'depth of the stone behind them, which keeps them from breaking off'],
  }) satisfies Record<string, Setting>;

/** One table for each kind of what falls from an abacus. */
export const fallSettings = {
  /** Leaves like any others, but with a wall of stone behind them. */
  leaves: {
    count: [4, 3, 8, 'leaves that fall from the abacus'],
    offset: [0.5, 0, 1, 'turns them by this many steps; at 0.5, four of them hang from the corners of a square'],
    wide: [0.75, 0.2, 1.6, 'width of each leaf at its widest'],
    ...hangingSettings(1.2),
    sway: [0.12, 0, 0.6, 'how far they swing in toward the axis, if there is room, before they lie on what is below'],
    ...leafSettings,
    base: [0.7, 0.3, 1, leafSettings.base[3]],
    widest: [0.75, 0.1, 0.97, leafSettings.widest[3]],
    thick: [0.12, 0.06, 0.25, leafSettings.thick[3]],
    turnStart: [0.66, 0.4, 0.97, leafSettings.turnStart[3]],
    turn: [200, 0, 300, leafSettings.turn[3]],
  },
  /** Leaves that spring from the neck, arch over to the corners of a square, fall along them and curl in. Two meet at each corner. */
  scrolls: {
    ...hangingSettings(1.3),
    rise: [0.5, 0.2, 1.2, 'how far below the abacus they spring from the neck, at most half of drop'],
    flutes: [3, 1, 5, 'hollows that run along each of them'],
    lobes: [8, 0, 12, 'small round lobes along its inner edge; 0 leaves them out'],
    leaflets: [7, 0, 11, 'leaflets of the spray that rises between two of them; 0 leaves it out'],
    ...spiralSettings([0.34, 0.1, 0.6], 2, 1.6),
    edge: [0.14, 0.02, 0.3, 'width of the raised edge where the spiral begins, as a share of the radius; it has a spiral of its own, and narrows on the way in'],
  },
  /** Square posts under the corners. With a cushion between them and a plate below, they make an open box, as at Bedsa. */
  posts: {
    drop: hangingSettings(0.4, 0.1).drop,
    inset: hangingSettings(0.4).inset,
    wide: [0.12, 0.05, 0.4, 'width of each post'],
  },
} as const satisfies Record<string, Table>;

export const echinusSettings = {
  height: [0.36, 0.1, 0.8, 'height of the cushion'],
  out: [0.2, 0.05, 0.6, 'how far it swells out'],
  eggs: [0, 0, 32, 'eggs carved into it, with darts between them; 0 leaves it plain'],
} as const satisfies Table;

/** Tiers of niches, as in the Alhambra and under the domes of Islam, with a table for each way in which their legs can stand. */
export const nicheSettings = {
  /** The grid of the Alhambra's largest capitals, from a neck with eight sides to a square block. It has four tiers, and always a face. */
  square: {
    half: [1.58, 1.4, 1.9, 'half the width of the block; the grid on which the legs stand is drawn to fit'],
    hang: [0.075, 0, 0.11, 'half the width of what hangs between two columns: two legs with a niche between them, or a single leg at 0'],
    deep: [0.04, 0.01, 0.1, 'how far walls lie behind the arches in front of them'],
    rosettes: [0, 0, 0.9, 'size of the rosettes cut into its flat corners from below, as a share of the room there; 0 leaves them out'],
  },
  /** Rings of legs, which begin as a circle and end as the outline of a slab. It can have any number of tiers. */
  rings: {
    half: [1.5, 0.6, 3, 'half the width at the top, from the middle of one side to that of the other'],
    sides: [4, 3, 32, 'number of sides at the top'],
    count: [3, 1, 8, 'legs on each side; there are at least six all round'],
    bow: [1, 0.5, 2.5, 'how the tiers share the way out: at 1 all lean out alike, above that the upper ones more'],
    open: [1, 0, 1, 'at 1, legs run down through two tiers, and the niches between them are open; at 0, every tier stands on a plate'],
    deep: [0.04, 0.01, 0.1, 'how far walls lie behind the arches in front of them'],
  },
} as const satisfies Record<string, Table>;

/** One tier of them, from the feet of its legs to those of the next. */
export const tierSettings = {
  height: [0.5, 0.15, 2, 'height of the tier'],
  plate: [0.03, 0, 0.15, 'how far the feet of the next tier stand above its arches: on a plate, or on the points if there is none'],
  spring: [0.3, 0, 0.9, 'how much of an arch is upright at least; it curves as compasses draw it, or less if there is no room'],
  tip: [0.6, 0, 1, 'outline of the arches, from pointed (0) to round (1)'],
  pier: [0.15, 0.05, 0.45, 'half the width of a leg, as a share of the way from its middle to the point of an arch'],
  head: [0.75, 0.3, 1, 'height of the panels at the back of its niches, as a share of that of the arches'],
  rim: [0, 0, 0.08, 'width of the border along its arches, where legs have a front; 0 leaves it out'],
} as const satisfies Table;

/** A wall below them, with small columns in front of it. What grows on it fills the first niches as well. */
export const neckSettings = {
  height: [0.5, 0.1, 2, 'height of the wall below the first tier'],
  deep: [0.04, 0.01, 0.12, 'how far it lies behind the legs above it, and so how deep the first niches are'],
  column: [0.07, 0, 0.2, 'half the width of the small columns under the legs; 0 leaves them out'],
} as const satisfies Table;

/** An upright face in front of the last niches. */
export const faceSettings = {
  height: [0.2, 0.02, 2, 'how high it rises above the last tier'],
  deep: [0.035, 0.01, 0.1, 'how far it stands out in front of the niches'],
  pier: [0.235, 0.1, 0.45, 'half the width of a leg, as a share of the way from its middle to the point of an arch'],
  rim: [0.05, 0, 0.1, 'width of the border along its lower edge, round all the openings; 0 leaves it out'],
  loops: [0, 0, 1, 'size of the loops that the border ties above the tallest openings, as a share of the room there, below a band along the top; 0 leaves out both'],
} as const satisfies Table;

/** A cube whose lower part is rounded in, so that it leads from a round neck to a square slab. */
export const cubeSettings = {
  height: [1.5, 0.3, 3, 'height of the cube'],
  half: [1.5, 0.8, 2.5, 'half its width'],
  sides: [4, 3, 12, 'number of its sides; the middle of one faces the viewer'],
  round: [0.4, 0.05, 1, 'how much of its height is rounded in, down to the neck'],
  corner: [0, 0, 0.6, 'radius of its upright edges; 0 makes them sharp'],
} as const satisfies Table;

export const blockSettings = {
  height: [0.6, 0.2, 4, 'height of the block'],
  half: [1.15, 0.5, 2.5, 'half its width from side to side; joined volutes have their eyes under its ends, and those that stand apart have their foot between them'],
  deep: [1.1, 0.5, 2, 'half its width from front to back'],
} as const satisfies Table;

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
    coil: [0, 0, 1.5, 'how often the horns wind round beside the head, which makes a ram of the bull'],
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
/** Do its leaves grow down from the top of the bell, or up from its foot? */
export type Ring = Values<typeof ringSettings> & { hanging: boolean };
export type Frieze = OneOf<typeof friezeSettings, 'kind'>;
export type Echinus = Values<typeof echinusSettings>;
export type Foliage = Values<typeof foliageSettings>;
type Grown = { foliage: Foliage | null };
type Grid = OneOf<typeof nicheSettings, 'plan'>;
/** Tiers from the bottom up, on a neck or on whatever is below. */
export type Niches = Grid & { neck: (Values<typeof neckSettings> & Grown) | null; tiers: (Values<typeof tierSettings> & Grown)[]; face: (Values<typeof faceSettings> & Grown) | null };
export type Boughs = Values<typeof boughSettings>;
export type Tongues = Values<typeof tongueSettings>;
export type Cube = Values<typeof cubeSettings> & { tongues: Tongues | null; boughs: Boughs | null; foliage: Foliage | null };
export type Block = Values<typeof blockSettings>;
export type Spiral = Values<ReturnType<typeof spiralSettings>>;
export type Volutes = OneOf<typeof voluteSettings, 'attach'>;
export type Creatures = OneOf<typeof creatureSettings, 'kind'>;
export type Molding = Values<typeof moldingSettings> & { type: (typeof moldingTypes)[number]; frieze: Frieze | null };
export type Flower = Values<typeof flowerSettings>;
export type Falls = OneOf<typeof fallSettings, 'kind'>;
type Planned = OneOf<typeof abacusSettings, 'plan'>;
export type Abacus = Planned & { moldings: Molding[]; flower: Flower | null; frieze: Frieze | null; falls: Falls | null };

/** A preset with every default filled in. What is null is left out of the capital. */
export interface Preset {
  title: string;
  note: string;
  seed: number;
  /** The capital that this one stands on, if it does not stand on a shaft. */
  on: Preset | null;
  size: number;
  /** Is the bell upside down, so that its leaves hang? Then it has nothing on it but what stands on it. */
  hanging: boolean;
  /** Lathed, or with an oblong block on top. */
  core: 'lathed' | 'oblong';
  bell: Bell | null;
  bead: Bead | null;
  rings: Ring[];
  friezes: Frieze[];
  echinus: Echinus | null;
  niches: Niches | null;
  cube: Cube | null;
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
  { at: '', table: standingSettings, kind: 'on' },
  { at: 'bell.', table: bellSettings },
  { at: 'bead.', table: beadSettings },
  { at: 'rings.0.', table: ringSettings },
  ...kinds('friezes.0.', friezeSettings),
  { at: 'echinus.', table: echinusSettings },
  ...kinds('niches.', nicheSettings),
  { at: 'niches.neck.', table: neckSettings },
  { at: 'niches.neck.foliage.', table: foliageSettings },
  { at: 'niches.tiers.0.', table: tierSettings },
  { at: 'niches.tiers.0.foliage.', table: foliageSettings },
  { at: 'niches.face.', table: faceSettings },
  { at: 'niches.face.foliage.', table: foliageSettings },
  { at: 'cube.', table: cubeSettings },
  { at: 'cube.tongues.', table: tongueSettings },
  { at: 'cube.boughs.', table: boughSettings },
  { at: 'cube.foliage.', table: foliageSettings },
  { at: 'block.', table: blockSettings },
  ...kinds('volutes.', voluteSettings),
  ...kinds('creatures.', creatureSettings),
  ...kinds('abacus.', abacusSettings),
  { at: 'abacus.flower.', table: flowerSettings },
  ...kinds('abacus.frieze.', friezeSettings),
  ...kinds('abacus.falls.', fallSettings),
  { at: 'abacus.moldings.0.', table: moldingSettings },
  ...kinds('abacus.moldings.0.frieze.', friezeSettings),
];

/** The tables that a preset uses, each with a title and the values it has there: first its own, then those of what it stands on. */
export function tablesIn(preset: Preset): (TableAt & { title: string; values: object })[] {
  const { on, bell, bead, rings, friezes, echinus, niches, cube, block, volutes, creatures, abacus } = preset;
  const all: [title: string, at: string, table: Table, values: object | null | undefined][] = [
    ['Standing', '', standingSettings, on && preset],
    ['Bell', 'bell.', bellSettings, bell],
    ['Bead', 'bead.', beadSettings, bead],
    ...rings.map((ring, i): (typeof all)[number] => [`Ring ${i}`, `rings.${i}.`, ringSettings, ring]),
    ...friezes.map((frieze, i): (typeof all)[number] => [`Frieze ${i}, ${frieze.kind}`, `friezes.${i}.`, friezeSettings[frieze.kind], frieze]),
    ['Echinus', 'echinus.', echinusSettings, echinus],
    ['Niches', 'niches.', nicheSettings[niches?.plan ?? 'square'], niches],
    ['Neck below them', 'niches.neck.', neckSettings, niches?.neck],
    ['Foliage on it', 'niches.neck.foliage.', foliageSettings, niches?.neck?.foliage],
    ...(niches?.tiers ?? []).flatMap((tier, i): typeof all => [
      [`Tier ${i}`, `niches.tiers.${i}.`, tierSettings, tier],
      ['Foliage in its niches', `niches.tiers.${i}.foliage.`, foliageSettings, tier.foliage],
    ]),
    ['Face of the block', 'niches.face.', faceSettings, niches?.face],
    ['Foliage on it', 'niches.face.foliage.', foliageSettings, niches?.face?.foliage],
    ['Cube', 'cube.', cubeSettings, cube],
    ['Tongues below it', 'cube.tongues.', tongueSettings, cube?.tongues],
    ['Boughs on it', 'cube.boughs.', boughSettings, cube?.boughs],
    ['Foliage on it', 'cube.foliage.', foliageSettings, cube?.foliage],
    ['Block', 'block.', blockSettings, block],
    [`Volutes, ${volutes?.attach}`, 'volutes.', voluteSettings[volutes?.attach ?? 'apart'], volutes],
    [`Creatures, ${creatures?.kind}`, 'creatures.', creatureSettings[creatures?.kind ?? 'bull'], creatures],
    [`Abacus, ${abacus?.plan}`, 'abacus.', abacusSettings[abacus?.plan ?? 'square'], abacus],
    ['Flower', 'abacus.flower.', flowerSettings, abacus?.flower],
    [`Frieze on the abacus, ${abacus?.frieze?.kind}`, 'abacus.frieze.', friezeSettings[abacus?.frieze?.kind ?? 'fans'], abacus?.frieze],
    [`Falling ${abacus?.falls?.kind}`, 'abacus.falls.', fallSettings[abacus?.falls?.kind ?? 'leaves'], abacus?.falls],
    ...(abacus?.moldings ?? []).flatMap((molding, i): typeof all => [
      [`Molding ${i}, ${molding.type}`, `abacus.moldings.${i}.`, moldingSettings, molding],
      [`Frieze on molding ${i}, ${molding.frieze?.kind}`, `abacus.moldings.${i}.frieze.`, friezeSettings[molding.frieze?.kind ?? 'fans'], molding.frieze],
    ]),
  ];
  const own = all.flatMap(([title, at, table, values]) => (values ? [{ title, at, table, values }] : []));
  return on ? [...own, ...tablesIn(on).map((below) => ({ ...below, at: `on.${below.at}` }))] : own;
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
  const preset = read(raw, '', problems);
  if (problems.length) throw new Mistake(problems.join('\n'));
  return preset;
}

/** Read a capital. `under` is '' for the one on top, and the path to any that it stands on. */
function read(raw: Raw, under: string, all: string[]): Preset {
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

  unknownKeys('', raw, ['title', 'note', 'seed', 'on', 'size', 'hanging', 'core', 'bell', 'bead', 'rings', 'friezes', 'echinus', 'niches', 'cube', 'block', 'volutes', 'creatures', 'abacus'], problems);

  if (raw.on && !isObject(raw.on)) problems.push('on: expected the capital that this one stands on');
  const standing = numbers('', raw.size === undefined ? undefined : { size: raw.size }, standingSettings);
  if (raw.size !== undefined && raw.size !== 1 && !raw.on) problems.push('size: only a capital that stands on another has one');
  if (raw.hanging !== undefined && typeof raw.hanging !== 'boolean') problems.push('hanging: expected true or false');
  const hanging = raw.hanging === true;
  if (hanging && raw.bell === null) problems.push('hanging: only a bell can hang');
  const onTop = hanging ? ['echinus', 'niches', 'cube', 'block', 'volutes', 'creatures', 'abacus'].filter((key) => (Array.isArray(raw[key]) ? raw[key].length : raw[key])) : [];
  if (onTop.length) problems.push(`${onTop.join(', ')}: a bell that hangs has nothing on it. Put this in a capital that stands "on" it`);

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

  if (raw.friezes !== undefined && !Array.isArray(raw.friezes)) problems.push('friezes: expected a list of friezes');
  const friezes = (Array.isArray(raw.friezes) ? raw.friezes : []).map((frieze: unknown, i) => kindOf<Frieze>(`friezes.${i}`, frieze, 'kind', friezeSettings).values);
  if (friezes.length && raw.bell === null) problems.push('friezes: they need a bell to lie on, and here there is none');
  friezes.forEach(({ from, to, border }, i) => {
    const height = isObject(raw.bell) && typeof raw.bell.height === 'number' ? raw.bell.height : bellSettings.height[0];
    if ((to - from) * height - 2 * border < 0.05) problems.push(`friezes.${i}.to: its edges are too close together. Raise this, or lower friezes.${i}.from`);
  });

  const foliage = (at: string, given: unknown) => (given ? numbers(`${at}.`, given, foliageSettings) : null);
  const readNiches = (given: unknown): Niches => {
    const { all, values } = kindOf<Grid>('niches', given, 'plan', nicheSettings, ['neck', 'tiers', 'face']);
    const grown = <T extends Table>(at: string, given: unknown, table: T) => ({ ...numbers(`${at}.`, given, table, ['foliage']), foliage: foliage(`${at}.foliage`, isObject(given) && given.foliage) });
    const isSquare = values.plan === 'square';
    const tiers = all.tiers ?? Array.from({ length: isSquare ? 4 : 1 }, () => ({}));
    if (!Array.isArray(tiers) || !tiers.length) problems.push('niches.tiers: expected a list of tiers, from the bottom up');
    else if (isSquare && tiers.length !== 4) problems.push(`niches.tiers: the grid of the Alhambra has four tiers, not ${tiers.length}. Use "plan": "rings" for any other number`);
    return {
      ...values,
      neck: all.neck ? grown('niches.neck', all.neck, neckSettings) : null,
      tiers: (Array.isArray(tiers) ? tiers : []).map((tier: unknown, i) => grown(`niches.tiers.${i}`, tier, tierSettings)),
      face: all.face || isSquare ? grown('niches.face', all.face ?? {}, faceSettings) : null,
    };
  };
  const niches = raw.niches ? readNiches(raw.niches) : null;
  const readCube = (given: Raw): Cube => ({
    ...numbers('cube.', given, cubeSettings, ['tongues', 'boughs', 'foliage']),
    tongues: given.tongues ? numbers('cube.tongues.', given.tongues, tongueSettings) : null,
    boughs: given.boughs ? numbers('cube.boughs.', given.boughs, boughSettings) : null,
    foliage: foliage('cube.foliage', given.foliage),
  });
  if (raw.cube && !isObject(raw.cube)) problems.push('cube: expected an object');
  const cube = isObject(raw.cube) ? readCube(raw.cube) : null;
  const between = [niches && 'niches', cube && 'cube'].filter(Boolean);
  if (between.length > 1) problems.push('cube: it lies on a bell, where the niches are. Leave out one of the two');
  if (between.length && (core === 'oblong' || volutes)) problems.push(`${between[0]}: this lies between a bell and an abacus, where no block or volutes can be`);

  const readAbacus = (given: unknown): Abacus => {
    const { all, values } = kindOf<Planned>('abacus', isObject(given) ? { plan: 'square', ...given } : given, 'plan', abacusSettings, ['moldings', 'flower', 'frieze', 'falls']);
    const moldings = all.moldings === undefined ? defaultMoldings : Array.isArray(all.moldings) ? all.moldings : [];
    if (!moldings.length) problems.push('abacus.moldings: expected a list with at least one molding');
    const frieze = all.frieze ? kindOf<Frieze>('abacus.frieze', all.frieze, 'kind', friezeSettings).values : null;
    const falls = all.falls ? kindOf<Falls>('abacus.falls', all.falls, 'kind', fallSettings).values : null;
    if (falls && falls.kind !== 'leaves' && values.plan !== 'square') problems.push(`abacus.falls.kind: ${falls.kind} need the corners of a square abacus`);
    const face = Math.max(0, ...moldings.flatMap((molding: unknown) => (isObject(molding) && molding.type === 'flat' ? [typeof molding.h === 'number' ? molding.h : moldingSettings.h[0]] : [])));
    const fits = (at: string, frieze: Frieze, high: number, otherwise: string) => {
      if (values.plan !== 'round' && (frieze.kind === 'plait' || frieze.kind === 'scales')) problems.push(`${at}.kind: ${frieze.kind} run on without end, so they need a round abacus`);
      if ((frieze.to - frieze.from) * high - 2 * frieze.border < 0.05) problems.push(`${at}: ${otherwise}`);
    };
    if (frieze) fits('abacus.frieze', frieze, face, 'it lies on the tallest flat molding, and none is tall enough for it');
    return {
      ...values,
      frieze,
      flower: all.flower ? numbers('abacus.flower.', all.flower, flowerSettings) : null,
      falls,
      moldings: moldings.map((given: unknown, i) => {
        const at = `abacus.moldings.${i}.`;
        const type = isObject(given) ? given.type : undefined;
        if (!moldingTypes.includes(type as Molding['type'])) problems.push(`${at}type: expected one of ${moldingTypes.join(', ')}`);
        const shape = numbers(at, given, moldingSettings, ['type', 'frieze']);
        if (!isObject(given) || given.to === undefined) shape.to = shape.from;
        const frieze = isObject(given) && given.frieze ? kindOf<Frieze>(`${at}frieze`, given.frieze, 'kind', friezeSettings).values : null;
        if (frieze) fits(`${at}frieze`, frieze, shape.h, `molding ${i} is not tall enough for it`);
        return { ...shape, type: type as Molding['type'], frieze };
      }),
    };
  };

  const preset: Preset = {
    title: text('title', raw.title),
    note: text('note', raw.note),
    seed: readNumber('seed', raw.seed, seedSetting, problems),
    on: isObject(raw.on) ? read(raw.on, `${under}on.`, all) : null,
    ...standing,
    hanging,
    core,
    bell: raw.bell === null ? null : numbers('bell.', raw.bell, bellSettings),
    bead: raw.bead === null ? null : numbers('bead.', raw.bead, beadSettings),
    rings: rings.map((ring: unknown, i) => {
      const hanging = isObject(ring) && ring.hanging !== undefined ? ring.hanging : false;
      if (typeof hanging !== 'boolean') problems.push(`rings.${i}.hanging: expected true or false`);
      return { ...numbers(`rings.${i}.`, ring, ringSettings, ['hanging']), hanging: hanging === true };
    }),
    friezes,
    echinus: raw.echinus ? numbers('echinus.', raw.echinus, echinusSettings) : null,
    niches,
    cube,
    block: core === 'oblong' ? numbers('block.', raw.block ?? undefined, blockSettings) : null,
    volutes,
    creatures,
    // Only the capital on top has an abacus unless it says otherwise.
    abacus: raw.abacus === null || (!raw.abacus && (under || hanging)) ? null : readAbacus(raw.abacus ?? {}),
  };
  all.push(...problems.map((problem) => under + problem));
  return preset;
}

/** Every number of a table picked at random. Each has a random sequence of its own, so a new setting leaves all others as they were. */
const picks = (seed: number) => (at: string, table: Table): Raw =>
  Object.fromEntries(
    Object.entries(table).map(([key, [normal, min, max]]) => {
      const next = randomFor(`${seed} ${at}${key}`);
      // What is off unless asked for stays off half of the time, because that is a case of its own.
      if (normal === min && next() < 0.5) return [key, min];
      return [key, whole.has(key) ? Math.round(mix(min, max, next())) : Number(mix(min, max, next()).toFixed(3))];
    }),
  );

/**
 * A preset with every number picked at random, however odd the result. For finding settings that break something.
 * Half of them are no more than a bell with leaves and an abacus. The others mix whatever parts one capital can have. Friezes, and
 * capitals on top of each other, only make sense if somebody plans them, so those are left to the lost civilizations.
 */
export function randomPreset(seed: number): Raw {
  const pick = picks(seed);
  const chance = (what: string) => randomFor(`${seed} ${what}`)();
  const oneOf = <T>(what: string, options: T[]) => options[Math.floor(chance(what) * options.length)];
  const rings = 1 + Math.floor(chance('rings') * 3);
  const { height, bulge, waist } = bellSettings;
  // Lower ones are bands, without room for leaves. Those that swell out or draw in further are pots or have an S for an outline, and need leaves that suit them.
  const bell = pick('bell.', { ...bellSettings, height: [height[0], 0.8, height[2], height[3]], bulge: [bulge[0], bulge[1], 0.45, bulge[3]], waist: [waist[0], waist[1], 0.15, waist[3]] });
  const plain: Raw = { title: `Random ${seed}`, seed, bell, rings: Array.from({ length: rings }, (_, i) => pick(`rings.${i}.`, ringSettings)) };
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

/** The same for what can take the place of a bell, as in the Alhambra: tiers of niches, or a carved cube. */
export function randomMoorish(seed: number): Raw {
  const pick = picks(seed);
  const chance = (what: string) => randomFor(`${seed} ${what}`)();
  const maybe = (at: string, table: Table) => (chance(at) < 0.5 ? pick(at, table) : null);
  const grown = (at: string, table: Table) => ({ ...pick(at, table), foliage: maybe(`${at}foliage.`, foliageSettings) });
  const plan = chance('plan') < 0.4 ? 'square' : 'rings';
  const tiers = plan === 'square' ? 4 : 1 + Math.floor(3 * chance('niches'));
  return {
    title: `Random ${seed}, Moorish`,
    seed,
    bell: chance('bell') < 0.5 ? { height: 0.8, neck: 1, taper: 0, flare: 0 } : null,
    ...(chance('cube') < 0.5
      ? { cube: { ...pick('cube.', cubeSettings), tongues: maybe('cube.tongues.', tongueSettings), boughs: maybe('cube.boughs.', boughSettings), foliage: maybe('cube.foliage.', foliageSettings) } }
      : { niches: {
        plan, ...pick('niches.', nicheSettings[plan]),
        neck: chance('neck') < 0.5 ? grown('niches.neck.', neckSettings) : null,
        tiers: Array.from({ length: tiers }, (_, i) => grown(`niches.tiers.${i}.`, tierSettings)),
        face: plan === 'square' || chance('face') < 0.5 ? grown('niches.face.', faceSettings) : null,
      } }),
    abacus: { plan: 'square', half: 1.6 },
  };
}
