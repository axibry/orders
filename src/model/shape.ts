// The curve of a leaf, and how it fits its slot. A slot says where a leaf may go; a look says what kind of leaf it is.
// The side profile is solved so that the leaf fills its slot exactly, whatever the look. The meshes are made elsewhere,
// from the same curve: leaf.ts makes plain leaves, acanthus.ts nested ones.
import { clamp, cross, levelOff, mix, smooth, whereReaches, type RZ } from './math.ts';
import type { Grown } from './leaf.ts';
import type { Ring } from './preset.ts';

type Radius = (y: number) => number;

export interface Slot {
  name: string;
  source: string;
  /** Direction of the leaf's centre line, in radians. 0 faces the viewer. */
  azimuth: number;
  /** Half of the wedge this leaf may fill. Neighbours have their own wedges, so they cannot collide. */
  halfAngle: number;
  /** Height at which the leaf is rooted, hidden behind the bead. */
  foot: number;
  /** Where no bead hides its foot, a leaf is cut off level with what it stands on. */
  level: number;
  /** Height the leaf must reach and not pass. */
  top: number;
  /** Radius of the surface the leaf lies against: the bell, or the leaves of the ring behind. */
  seat: Radius;
  /** Radius of the solid core. The back of the leaf is buried in it, so no gap shows behind. */
  core: Radius;
  /** How much further apart two things are from side to side than square to the bell, at each height: 1, or more where it leans. */
  steepness: Radius;
  /** Furthest radius the leaf may reach at each height. */
  limit: Radius;
  /** How much of its distance from the core a leaf keeps at each height: 1, or less near the foot, where all rings are pressed in behind the bead. */
  press(y: number): number;
}

export type Look = Omit<Ring, 'count' | 'offset' | 'share' | 'rise' | 'reach' | 'standoff' | 'hanging'>;

/** The centre line of the leaf's back, seen from the side. Index i stands for s = i / STEPS along the leaf. */
export interface Spine {
  r: Float64Array;
  y: Float64Array;
  /** Angle from upright: 0 points up, 90 degrees outward, 180 degrees down. */
  lean: Float64Array;
  length: number;
  top: number;
  turnStart: number;
  /** How far the tip turns, in degrees. Less than asked if there is no room to curl that tightly. */
  turn: number;
}

export const LATEST_TURN = 0.97;
/** Height over which leaves swell out from behind the bead to their full thickness. */
export const SWELL = 0.45;
const STEPS = 160;
const BURY = 0.04; // how far the back of a leaf sits inside the core
const EDGE = 0.014; // radius of the rounded edge of a leaf
const CUT = 0.004; // the same where it is cut off square

/** Radius of a leaf's edge where it ends. That of a lip is half as thick as the leaf. */
export const edgeOf = (look: Look) => (isCut(look) ? CUT : look.lobes ? EDGE : Math.max(EDGE, 0.5 * look.round * look.thick * thinning(1, look)));
/** Is the edge of the leaf a flat face, with sharp corners? */
export const isCut = ({ blunt, round, lobes }: Look) => blunt > 0 && !round && !lobes;
/** Does the face have a border? Round a hollow it is flat. Beside a bulge it is a raised round. */
export const isRimmed = ({ rim, hollow, lobes }: Look) => rim > 0 && hollow !== 0 && !lobes;

// ---- Side profile -----------------------------------------------------------------------------------------------

/** Follow the seat, then turn away from it, tightening toward the tip. */
function trace(slot: Slot, look: Look, turnStart: number, length: number): Spine {
  const [r, y, lean] = [new Float64Array(STEPS + 1), new Float64Array(STEPS + 1), new Float64Array(STEPS + 1)];
  const slope = (h: number) => Math.atan2(slot.seat(h + 1e-3) - slot.seat(h - 1e-3), 2e-3);
  const step = length / STEPS;
  // A leaf cannot curl tighter than it is thick, or its face would fold through itself.
  const turn = Math.min((look.turn * Math.PI) / 180, ((1 - turnStart) * length) / tightest(look));
  let [h, radius, top, start] = [slot.foot, slot.seat(slot.foot), -Infinity, 0];
  for (let i = 0; i <= STEPS; i++) {
    const k = (i / STEPS - turnStart) / (1 - turnStart);
    const onSeat = slope(h);
    if (k <= 0) start = onSeat;
    let angle = k <= 0 ? onSeat : mix(start, turn, Math.min(1, k / (1 - look.hang)) ** look.tightness);
    // A leaf that turns less than the bell flares would sink into the bell, so it stays on the surface. A hair above it counts as on it:
    // each step goes straight on where the surface curves away, and the leaf would flutter between lying on it and leaving it.
    if (k <= 0 || (radius <= slot.seat(h) + 1e-3 && angle < onSeat)) {
      radius = slot.seat(h);
      angle = onSeat;
    }
    r[i] = radius;
    y[i] = h;
    lean[i] = angle;
    top = Math.max(top, h);
    radius += Math.sin(angle) * step;
    h += Math.cos(angle) * step;
  }
  return { r, y, lean, length, top, turnStart, turn: (turn * 180) / Math.PI };
}

/** Thickness of the leaf at k through its turn, from 0 to 1, as a share of its full thickness. A nested leaf stays thick, because its tip is a bundle of leaflets. */
const thinning = (k: number, { lobes, blunt }: Look) => mix(1, lobes ? 0.8 : mix(0.4, 3, blunt), smooth(0, 1, k));

/** Thickness of the leaf where it is thickest. */
export const thickest = (look: Look) => look.thick * Math.max(1, thinning(1, look));

/** How a leaf narrows from its widest point (x = 0) to its tip (x = 1): from pointed (0) to round (1). Leaflets narrow the same way. */
export const narrowing = (x: number, tip: number) => Math.max(0, 1 - x ** mix(1.25, 2.8, tip)) ** mix(1, 0.5, tip);

/** The width of a leaf at each point along it, as a share of its widest. An ogee is the same outline, but drawn out ever more toward the tip. */
const outlineOf = ({ base, widest, tip, ogee }: Look) => (s: number) => {
  if (s < widest) return mix(base, 1, smooth(0, widest, s));
  const x = (s - widest) / (1 - widest);
  return narrowing(ogee ? 1 - Math.max(0, 1 - x) ** (1 + 3 * ogee) : x, tip);
};

/** The most that curl and thickness come to together, anywhere in a turn. */
const tightest = (look: Look) => {
  const bent = 1 - look.hang; // share of the turned part that bends
  const border = isRimmed(look) ? Math.max(0, look.hollow) : 0;
  return Math.max(...[0.1, 0.3, 0.5, 0.7, 0.85, 1].map((k) => (look.tightness / bent) * k ** (look.tightness - 1) * (look.thick * thinning(k * bent, look) + border)));
};

/** The leaf as it lies in its slot when it starts to turn at a given point. Its length is solved so that it reaches the top. */
export function shapeAt(slot: Slot, look: Look, turnStart: number): LeafShape {
  const rise = slot.top - slot.foot;
  const reaching = (top: number) => bend(slot, look, trace(slot, look, turnStart, whereReaches(top, rise * 0.9, rise * 4, (l) => trace(slot, look, turnStart, l).top)));
  // That is the height of its spine. The finished leaf ends a little higher or lower, so aim off by as much until it ends where it should.
  let [aim, shape] = [slot.top, reaching(slot.top)];
  let miss = slot.top - summit(shape);
  let gain = 1; // how far its end moves with the aim. On the shoulder of a pot that is almost twice as far.
  for (let tries = 0; tries < 4 && (!tries || Math.abs(miss) > 0.003); tries++) {
    const [step, last] = [miss / gain, miss];
    shape = reaching((aim += step));
    miss = slot.top - summit(shape);
    if (step) gain = clamp((last - miss) / step, 0.5, 3);
  }
  return shape;
}

/** The highest point of the finished leaf. */
function summit({ look, rows, row, at, on }: LeafShape) {
  // Where a leaf leans in, its face is higher than its back.
  const plain = (row: Row) => [0, row.shoulder, 1].map((u) => at(row, u, row.lean < 0 ? 1 : -1)[1]);
  if (!look.lobes) return Math.max(...rows.flatMap(plain));
  // Here it is on the back of the leaflets in the middle, somewhere between where they part and their tips.
  const nested = (row: Row, free = 0) => [0, 0.5].map((u) => on(row, u * row.width, -1, undercut(row, free), Math.max(row.free, freed(free)))[1]);
  const ends = Array.from({ length: 13 }, (_, i) => nested(row(1 - (1 - i / 12) * fringe(look)), i / 12));
  return Math.max(...[...rows.filter(({ s }) => s <= 1 - fringe(look)).map((row) => nested(row)), ...ends].flat());
}

/** The share of a nested leaf, at its end, where its leaflets stand apart. */
export const fringe = ({ cut }: Look) => 0.33 * cut;

/** How far the back of a leaflet has come out of what lies behind it, `free` of the way along its free end. */
export const freed = (free: number) => smooth(0, 0.5, free);

/**
 * How far the back of a leaflet is raised toward its face, `free` of the way along its free end.
 * Where the leaf turns over, it is the face that sinks instead, as far as the leaf has lifted. That leaves the crest where it was.
 */
export const undercut = (row: Row, free: number) => thinned(row, free) - Math.min(thinned(row, free) * smooth(0.6, 1.2, row.lean), 0.5 * row.lift);

/** How much of a leaflet's thickness is gone. At first it goes right through the leaf, and it thins toward its tip. */
export const thinned = ({ sheet }: Row, free: number) => mix(0.5 * freed(free), 0.9, free ** 3) * sheet;

export interface Fit {
  shape: LeafShape;
  /** What stopped the leaf from turning where it was asked to, if anything did. */
  delayedBy?: 'reach' | 'ring in front';
  /** False if even the latest turn does not fit. */
  ok: boolean;
  /** The finished leaf before it is turned to its place, shared by a whole ring. */
  grown?: Grown;
}

/** Leaves of a ring in front, seen from a leaf behind: their shape, and the angle between the two. */
export type InFront = { front: LeafShape; gap: number }[];

/** Fit a leaf to its slot. If the tip would pass its reach or touch a ring in front, the turn starts later. */
export function fitLeaf(slot: Slot, look: Look, inFront: InFront = []): Fit {
  // Past the crest the tip hangs in the open: inside its limit, and clear of the lower part of its own face.
  const clearance = look.thick + Math.max(0, look.hollow);
  const inside = ([r, y]: RZ, hanging: boolean) => r <= slot.limit(y) && !(hanging && r < slot.seat(y) + clearance);
  // The furthest point is on the back, the face, the midrib or the raised edge, depending on how far the leaf has turned.
  const inReach = ({ rows, spine, at }: LeafShape) =>
    rows.every((row) => {
      const hanging = hangs(row);
      const [middle, side] = [crown(look, 0), crown(look, 1)];
      return row.s < spine.turnStart || ([1, -1] as const).every((way) => inside(at(row, 0, way, middle), hanging) && inside(at(row, row.shoulder, way, side), hanging) && inside(at(row, 1, way), hanging));
    });
  const isClear = (shape: LeafShape) => inFront.every(({ front, gap }) => turnsAt(shape) >= turnsAt(front) && !touches(shape, front, gap));
  const at = (turnStart: number) => shapeAt(slot, look, turnStart);

  const obstacle = (shape: LeafShape): Fit['delayedBy'] => (!inReach(shape) ? 'reach' : !isClear(shape) ? 'ring in front' : undefined);
  let [shape, from] = [at(look.turnStart), look.turnStart];
  let delayedBy = obstacle(shape);
  if (!delayedBy) return { shape, ok: true };

  // A later turn can hit something an earlier one missed, so walk forward to the first that fits, then close in on it.
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    let to = mix(look.turnStart, LATEST_TURN, i / steps);
    shape = at(to);
    const next = obstacle(shape);
    if (next) {
      [from, delayedBy] = [to, next];
      continue;
    }
    for (let k = 0; k < 6; k++) {
      const middle = (from + to) / 2;
      const closer = at(middle);
      const stopped = obstacle(closer);
      if (stopped) [from, delayedBy] = [middle, stopped];
      else [to, shape] = [middle, closer];
    }
    return { shape, delayedBy, ok: true };
  }
  return { shape, delayedBy, ok: false };
}

// ---- The solid leaf ---------------------------------------------------------------------------------------------

/** Everything about a leaf that depends only on how far along it you are. */
export interface Row {
  /** 0 at the foot, 1 at the tip. */
  s: number;
  r: number;
  y: number;
  lean: number;
  /** Half the angle the leaf covers. */
  spread: number;
  /** Share of the slot's width in use. */
  width: number;
  /** Half the angle a leaf would cover if it used the whole width. */
  fan: number;
  /** How far across the leaf keeps its full thickness, from 0 to 1. Beyond that, the edge of a plain leaf rounds off. A nested leaf has no such edge. */
  shoulder: number;
  /** Half the width of each hollow inside the border, and how much of its depth is left there: both end in an arch below the tip. All of it without a border. */
  inside: number;
  deep: number;
  /** Where the middles of these hollows lie, from left to right. Like all widths here, as shares of the slot's. */
  middles: number[];
  /** Width of the border. */
  border: number;
  /** Radius of its edge at the sides. */
  edge: number;
  /** 0 while the leaf is carved from the core, 1 once it stands free. */
  free: number;
  /** How far the leaf has come away from what it lies against. */
  lift: number;
  /** Thickness away from the edges. */
  sheet: number;
  /** Share of a bulging face's bulge that is left here. */
  bulge: number;
  /** Most the leaf can stand off its spine: small inside a tight curl. */
  room: number;
}

/** A leaf bent into its slot. The mesh, the fit and the checks all ask this where the leaf is. */
export interface LeafShape {
  slot: Slot;
  look: Look;
  spine: Spine;
  /** Up to where along the leaf the hollows inside a border go. */
  end: number;
  row(s: number): Row;
  /** The rows the mesh is built from. Fit and sections use them too, so they see exactly what gets drawn. */
  rows: Row[];
  /** Radius and height of a point `u` across a row (-1 to 1), on the face (1) or the back (-1). `lift` raises it off the face. */
  at(row: Row, u: number, side: 1 | -1, lift?: number): RZ;
  /** The same for the pieces of a nested leaf, which have edges of their own. `x` counts across in half slots. `free` is 0 where the back is buried in the core. */
  on(row: Row, x: number, side: 1 | -1, lift?: number, free?: number): RZ;
}

const ONE = [0]; // the middle of a single hollow

/** Half the width of each hollow, when they share a leaf with borders beside and between them. `half` is half the width of the leaf. */
const hollowWidth = (half: number, border: number, flutes: number) => (2 * half - (flutes + 1) * border) / (2 * flutes);

/** Up to where along the leaf its hollows and their border go. Two or more end where it gets too narrow for the outer ones. On a leaf that ends in a lip, the lip stays plain. */
function hollowsEnd(look: Look, { turnStart }: Spine, half: number) {
  if (!isRimmed(look)) return 1;
  const border = look.rim / half;
  const outer = look.flutes > 1 ? ((look.flutes - 1) / 2) * (2 * hollowWidth(1, border, look.flutes) + border) : 0;
  const outline = outlineOf(look);
  let end = 1;
  while (outer && end > look.widest && outline(end) < outer + border) end -= 0.005;
  return look.round && look.blunt ? Math.min(end, mix(turnStart, 1, 0.4)) : end;
}

function bend(slot: Slot, look: Look, spine: Spine): LeafShape {
  const { turnStart, length } = spine;
  const [nose, rimmed, outline] = [edgeOf(look), isRimmed(look), outlineOf(look)];
  const sample = (list: Float64Array, s: number) => {
    const q = clamp(s) * STEPS;
    const i = Math.min(STEPS - 1, Math.floor(q));
    return mix(list[i], list[i + 1], q - i);
  };
  /** Radius of the face where the leaf starts to lift. */
  const lifted = sample(spine.r, turnStart) + look.thick + Math.max(0, look.hollow);

  const row = (s: number): Row => {
    const [r, y, width] = [sample(spine.r, s), sample(spine.y, s), outline(s)];
    const free = smooth(turnStart - 0.02, turnStart + 0.12, s);
    const lift = Math.max(0, r - slot.seat(y));
    const curl = ((sample(spine.lean, s + 0.01) - sample(spine.lean, s - 0.01)) / (0.02 * length)) * free;
    const flat: Row = {
      s,
      r,
      y,
      lean: sample(spine.lean, s),
      spread: slot.halfAngle * width,
      width,
      fan: slot.halfAngle,
      shoulder: 1,
      inside: width,
      deep: 1,
      middles: ONE,
      border: 0,
      edge: isCut(look) ? CUT : mix(EDGE, nose, free),
      free,
      lift,
      // The leaf thins and flattens toward its tip, but only as fast as it lifts, so its face never sinks into what lies behind.
      sheet: Math.max(look.thick * thinning((s - turnStart) / (1 - turnStart), look), look.thick - 0.5 * lift),
      bulge: look.hollow < 0 ? clamp(1 + (0.4 * lift) / look.hollow) : 0,
      room: curl > 0.05 ? 0.7 / curl : Infinity,
    };
    // A leaf that leans out keeps its width, not its angle, or it would fan out as it leaves the surface.
    const [edge] = at(flat, 1, 1);
    const fan = slot.halfAngle * mix(1, Math.min(1, lifted / edge), free * (1 - look.splay));
    const spread = width * fan;
    const hollows = rimmed ? hollowsAt(s, width, fan * r) : undefined;
    return { ...flat, fan, spread, ...hollows, shoulder: look.lobes ? 1 : spread ? 1 - Math.min(flat.edge / (spread * r), 0.5) : 0 };
  };

  const end = hollowsEnd(look, spine, slot.halfAngle);
  /** The hollows keep their distance from each other, and from the sides and the tip of the leaf. Each ends in a round arch. `half` is half of the slot in neck radii. */
  const hollowsAt = (s: number, width: number, half: number): Pick<Row, 'inside' | 'deep' | 'middles' | 'border'> => {
    const { rim, flutes } = look;
    const border = rim / half;
    const bow = Math.max(hollowWidth(half, rim, flutes), rim); // radius of the arch
    const below = clamp(((end - s) * length - rim) / bow); // 0 at its crown, 1 where it springs
    const deep = 1 - (1 - below) ** 2;
    const wide = hollowWidth(width, border, flutes);
    const middles = flutes > 1 ? Array.from({ length: flutes }, (_, i) => (2 * i + 1 - flutes) * Math.max(0, wide + border / 2)) : ONE;
    return { inside: clamp(Math.min(wide, (bow / half) * Math.sqrt(deep))), deep, middles, border };
  };

  /** How far the hollow or bulge of the face lifts it at x. It flattens as the leaf narrows, so the curve across the leaf stays the same up to the tip. */
  const cup = ({ width, bulge, inside, deep, middles, border }: Row, x: number) => {
    const { hollow } = look;
    // Below 0 it bulges in the middle, above 0 it lifts the edges.
    if (!rimmed) return hollow > 0 ? hollow * x * x : -hollow * Math.max(0, width * width - x * x) * bulge;
    let off = Infinity; // how far it is to the nearest middle
    for (const middle of middles) off = Math.min(off, Math.abs(x - middle));
    const inner = off < inside ? deep * (1 - (off / inside) ** 2) : 0;
    if (hollow > 0) return hollow * (1 - inner);
    if (off < inside) return -hollow * inner * bulge;
    // Rounds run along both sides of the leaf, and between two bulges.
    const across = Math.abs(x) >= middles[middles.length - 1] ? width - Math.abs(x) : off - (middles[1] - middles[0] - border) / 2;
    return Math.min(-hollow, 0.5 * look.rim) * Math.sin(Math.PI * clamp(across / (border || 1))) * deep * bulge;
  };
  /** A point `height` off the leaf's centre line, toward the outside of an upright leaf, which is the inside of its curl. */
  const over = ({ r, y, lean, room }: Row, x: number, height: number, sag = look.arch): RZ => {
    // As the leaf turns over, its edges droop.
    const droop = sag * slot.halfAngle * r * smooth(0.2, 1.4, lean) * x * x;
    // Leaflets that droop to the middle of a tight curl would shrink to a line.
    const drooped = look.lobes ? levelOff(droop, 0.35 * room) : droop;
    // Offsets level off as they near the room there is, so that a face never folds through itself.
    const eased = levelOff(height + drooped, room);
    return [r + eased * Math.cos(lean), y - eased * Math.sin(lean)];
  };
  const face = (row: Row, x: number, lift = 0) => over(row, x, row.sheet + cup(row, x) + lift);
  // The back follows the face, unless that is a hollow carved into a slab. Where the leaf is cut off, its upper edge stays level.
  // Bury it sideways, not along the leaf's own normal: at the crest of a curl that would push it up past the slot.
  const back = (row: Row, x: number, lift = 0, free = row.free) => between([Math.min(row.r, slot.core(row.y) - BURY), row.y], over(row, x, (rimmed ? 0 : cup(row, x)) + lift, look.arch * (isCut(look) ? 1 - look.blunt : 1)), free);
  /** Near the foot, a leaf is pressed in behind the bead. */
  const pressed = ([r, y]: RZ, free: number): RZ => {
    const out = r - slot.core(y);
    return [out > 0 ? r - out * (1 - slot.press(y)) * (1 - free) : r, Math.max(y, slot.level)];
  };

  const at = (row: Row, u: number, side: 1 | -1, lift = 0): RZ => {
    const { s, r, spread, width, free } = row;
    const surface = side > 0 ? face(row, u * width, lift) : back(row, u * width);
    const rounded = look.lobes ? 1 : edgeProfile(u, s, spread * r, length, row.edge, nose);
    if (rounded === 1) return pressed(surface, free);
    const rim = between(back(row, width), between(face(row, width, lift), back(row, width), 0.5), free);
    return pressed(between(rim, surface, rounded), free);
  };
  const on = (row: Row, x: number, side: 1 | -1, lift = 0, free = row.free) => pressed(side > 0 ? face(row, x, lift) : back(row, x, lift, free), row.free);
  return { slot, look, spine, end, row, at, on, rows: lengthwise(spine, look, slot).map(row) };
}

// Rows are packed closer where the leaf bends: at its foot, in the turn and at the tip, and wherever it follows a bell that bends.
export const ARC = [0, 0.02, 0.08, 0.18, 0.33, 0.55, 1]; // distance in from a rounded edge, in edge radii

const BEND = 0.12; // by how much, in radians, it may bend from one row to the next before that shows as a corner

function lengthwise(spine: Spine, look: Look, slot: Slot) {
  const { r, y, lean, turnStart, length } = spine;
  const nose = edgeOf(look) / length;
  const swelling = Math.min(turnStart / 2, y.findIndex((h) => h >= SWELL) / STEPS);
  const foot = Array.from({ length: 10 }, (_, i) => (swelling * i) / 10);
  const lower = Array.from({ length: 24 }, (_, i) => {
    const [from, to] = [mix(swelling, turnStart, i / 24), mix(swelling, turnStart, (i + 1) / 24)];
    const more = Math.max(1, Math.ceil(Math.abs(lean[Math.round(to * STEPS)] - lean[Math.round(from * STEPS)]) / BEND));
    return Array.from({ length: more }, (_, k) => mix(from, to, k / more));
  }).flat();
  const turn = Array.from({ length: 36 }, (_, i) => mix(turnStart, 1 - nose, 1 - (1 - i / 36) ** 1.4));
  const all = [...foot, ...lower, ...turn, ...ARC.map((d) => 1 - d * nose).reverse()];
  if (!isRimmed(look)) return all;
  // The arches that end the hollows need rows of their own, the closer the nearer to their crowns, and none may lie too close to another.
  const bow = Math.max(hollowWidth(slot.halfAngle * r[STEPS], look.rim, look.flutes), look.rim);
  const end = hollowsEnd(look, spine, slot.halfAngle);
  const arch = Array.from({ length: 13 }, (_, i) => end - (look.rim + bow * (i / 12) ** 2) / length).filter((s) => s > 0 && s < 1 - nose);
  const crowded = (s: number) => arch.some((other) => Math.abs(s - other) < 0.0015);
  return [...all.filter((s) => !crowded(s)), ...arch].sort((a, b) => a - b);
}

/** Height at which a leaf leaves the surface it lies against. */
export const turnsAt = ({ spine }: LeafShape) => spine.y[Math.floor(spine.turnStart * STEPS)];

/** Points on the face up to a height: in the middle, at both sides, and halfway between them. `proud` counts what stands out from it there. */
export function pointsOn({ rows, look, at }: LeafShape, top: number, proud: boolean): [angle: number, y: number, r: number][] {
  return rows.flatMap((row) => {
    if (row.y > top) return [];
    return [-1, -0.5, 0, 0.5, 1].map((share): [number, number, number] => {
      const u = share * row.shoulder;
      const [r, y] = at(row, u, 1, proud ? crown(look, u) : 0);
      return [u * row.spread, y, r];
    });
  });
}

/** Radius of the face at a height, `angle` away from the centre line, up to where the leaf turns over. Above that, it is that of the crest. Undefined to either side. */
export function faceAt({ rows, at }: LeafShape, angle: number, y: number) {
  const point = (i: number) => at(rows[i], clamp(angle / rows[i].spread, -1, 1), 1);
  const covers = (i: number) => Math.abs(angle) <= rows[i].shoulder * rows[i].spread;
  let [low, high] = [0, rows.findLastIndex(({ lean, s }) => lean < Math.PI / 2 && s < 1)];
  if (point(low)[1] > y) return undefined;
  if (point(high)[1] < y) low = high;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (point(middle)[1] > y) high = middle;
    else low = middle;
  }
  if (!covers(low) || !covers(high)) return undefined;
  const [a, b] = [point(low), point(high)];
  return low === high ? a[0] : mix(a[0], b[0], (y - a[1]) / (b[1] - a[1]));
}

/** How far the end of a leaf stands off with nothing behind it, and how thick it is there. `held` says whether a point of its back is joined to something else. */
export function overhang({ rows, spine, at }: LeafShape, held: (point: RZ) => boolean) {
  let [long, volume] = [0, 0];
  rows.forEach((row, i) => {
    if (row.free < 0.5 || row.lift < 0.04) return;
    const [face, back] = [at(row, 0, 1), at(row, 0, -1)];
    if (held(back)) return;
    const step = (row.s - rows[i - 1].s) * spine.length;
    long += step;
    volume += step * Math.hypot(face[0] - back[0], face[1] - back[1]);
  });
  return { long, thick: long ? volume / long : 0 };
}

/** Does the leaf hang in the open here, past its crest? */
export const hangs = ({ lean }: Row) => lean > Math.PI * 0.6;

/** Is this the end of a leaf that is cut off square, and leans out so far that its upper edge is in the open? */
export const isEnd = ({ s, lean }: Row, { look, spine }: LeafShape) => isCut(look) && s > mix(spine.turnStart, 1, 0.85) && lean > Math.PI / 3;

/** How high the parts of a nested leaf stand: a lobe where it lies over the next one, and the ridge between two leaflets. */
export const RELIEF = { overlap: 0.022, ridge: 0.02 };

/** The most that anything on the face stands above it, `u` across the leaf. A plain leaf has only its midrib. */
export function crown({ lobes, rib, pipes }: Look, u: number) {
  if (lobes) return Math.max(rib, RELIEF.overlap + Math.max(pipes, RELIEF.ridge));
  return u ? 0 : rib;
}

const between = (a: RZ, b: RZ, t: number): RZ => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

/** 1 over the leaf, falling to 0 along its edge in a quarter circle, so that the edge is round. */
function edgeProfile(u: number, s: number, halfWidth: number, length: number, side: number, nose: number) {
  if (Math.abs(u) === 1 || s === 1) return 0;
  const quarter = (distance: number, radius: number) => (distance >= radius ? 1 : Math.sqrt(1 - (1 - distance / radius) ** 2));
  return quarter((1 - Math.abs(u)) * halfWidth, Math.min(side, halfWidth * 0.5)) * quarter((1 - s) * length, nose);
}

// ---- Sections ---------------------------------------------------------------------------------------------------

/** Cut a leaf with an upright plane through the axis, `angle` away from the leaf's centre line. Undefined if the plane misses. */
function section(shape: LeafShape, angle: number, from = 0, to = 1) {
  const [face, floor]: RZ[][] = [[], []]; // where the leaf stands out most, and least
  const back: RZ[] = [];
  const lip: RZ[] = [];
  const end = Math.min(to, 1 - Math.min(EDGE, edgeOf(shape.look)) / shape.spine.length); // a lip is round too, but too thick to be left out
  for (const row of shape.rows) {
    if (row.s < from || row.s > end || Math.abs(angle) >= row.shoulder * row.spread) continue; // in the rounded edge, or past it
    const u = angle / row.spread;
    face.push(shape.at(row, u, 1, crown(shape.look, u)));
    floor.push(shape.look.lobes ? shape.at(row, u, 1) : face.at(-1)!);
    back.push(shape.at(row, u, -1));
    if ((row.lean > Math.PI * 0.45 && row.free > 0.98) || isEnd(row, shape)) lip.push(back.at(-1)!);
  }
  return face.length > 1 ? { face, floor, back, lip } : undefined;
}

/**
 * Does `behind` run through `front`? Compared in section, across the width where both leaves are present.
 * Leaves do meet where the front one is carved from what it lies against. That is no collision, so its hidden back does not count.
 */
export function touches(behind: LeafShape, front: LeafShape, gap: number) {
  const { turnStart } = behind.spine;
  return overlap(behind.slot, front.slot, gap).some((angle) => {
    const other = section(front, angle - gap);
    if (!other) return false;
    const [lying, free] = [section(behind, angle, 0, turnStart), section(behind, angle, turnStart)];
    if (lying && cross(lying.face, other.floor)) return true;
    return free && [free.face, free.back].some((line) => [other.face, other.floor, other.lip].some((edge) => cross(line, edge)));
  });
}

/**
 * Angles at which to compare two leaves that stand `gap` apart, measured from the first.
 * They crowd toward the sides, where hollow leaves are highest, and include both centre lines, where the tips are.
 */
function overlap(a: Slot, b: Slot, gap: number) {
  const [from, to] = [Math.max(-a.halfAngle, gap - b.halfAngle), Math.min(a.halfAngle, gap + b.halfAngle)];
  if (from >= to) return [];
  const across = [0.02, 0.06, 0.14, 0.3, 0.5, 0.7, 0.86, 0.94, 0.98].map((t) => mix(from, to, t));
  return [...across, ...[0, gap].filter((angle) => from < angle && angle < to)];
}
