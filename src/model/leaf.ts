// The one leaf function. A slot says where a leaf may go; a look says what kind of leaf it is.
// The side profile is solved so that the leaf fills its slot exactly, whatever the look.
import type { Solid } from './core.ts';
import { clamp, cross, levelOff, mix, random, smooth, whereReaches, type RZ } from './math.ts';
import { merge, patch, turned, type Mesh, type Point } from './mesh.ts';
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
  /** Height the leaf must reach and not pass. */
  top: number;
  /** Radius of the surface the leaf lies against: the bell, or the leaves of the ring behind. */
  seat: Radius;
  /** Radius of the solid core. The back of the leaf is buried in it, so no gap shows behind. */
  core: Radius;
  /** Furthest radius the leaf may reach at each height. */
  limit: Radius;
  /** How much of its distance from the core a leaf keeps at each height: 1, or less near the foot, where all rings are pressed in behind the bead. */
  press(y: number): number;
}

export type Look = Pick<Ring, 'base' | 'widest' | 'tip' | 'hollow' | 'arch' | 'rib' | 'thick' | 'turnStart' | 'turn' | 'tightness' | 'vary'>;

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

// ---- Side profile -----------------------------------------------------------------------------------------------

/** Follow the seat, then turn away from it, tightening toward the tip. */
function trace(slot: Slot, look: Look, turnStart: number, length: number): Spine {
  const [r, y, lean] = [new Float64Array(STEPS + 1), new Float64Array(STEPS + 1), new Float64Array(STEPS + 1)];
  const slope = (h: number) => Math.atan2(slot.seat(h + 1e-3) - slot.seat(h - 1e-3), 2e-3);
  const step = length / STEPS;
  // A leaf cannot curl tighter than it is thick, or its face would fold through itself.
  const turn = Math.min((look.turn * Math.PI) / 180, ((1 - turnStart) * length) / (look.thick * tightest(look.tightness)));
  let [h, radius, top, start] = [slot.foot, slot.seat(slot.foot), -Infinity, 0];
  for (let i = 0; i <= STEPS; i++) {
    const k = (i / STEPS - turnStart) / (1 - turnStart);
    const onSeat = slope(h);
    if (k <= 0) start = onSeat;
    let angle = k <= 0 ? onSeat : mix(start, turn, k ** look.tightness);
    // A leaf that turns less than the bell flares would sink into the bell, so it stays on the surface.
    if (k <= 0 || (radius <= slot.seat(h) && angle < onSeat)) {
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

/** Thickness of the leaf at k through its turn, from 0 to 1, as a share of its full thickness. */
const thinning = (k: number) => mix(1, 0.4, smooth(0, 1, k));

/** The most that curl and thickness come to together, anywhere in a turn. */
const tightest = (tightness: number) => Math.max(...[0.1, 0.3, 0.5, 0.7, 0.85, 1].map((k) => tightness * k ** (tightness - 1) * thinning(k)));

/** The leaf as it lies in its slot when it starts to turn at a given point. Its length is solved so that it reaches the top. */
export function shapeAt(slot: Slot, look: Look, turnStart: number): LeafShape {
  const rise = slot.top - slot.foot;
  const length = whereReaches(slot.top, rise * 0.9, rise * 4, (l) => trace(slot, look, turnStart, l).top);
  return bend(slot, look, trace(slot, look, turnStart, length));
}

export interface Fit {
  shape: LeafShape;
  /** What stopped the leaf from turning where it was asked to, if anything did. */
  delayedBy?: 'reach' | 'ring in front';
  /** False if even the latest turn does not fit. */
  ok: boolean;
  /** The finished leaf before it is turned to its place, shared by a whole ring. */
  solids?: Solid[];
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
      return row.s < spine.turnStart || ([1, -1] as const).every((side) => inside(at(row, 0, side, look.rib), hanging) && inside(at(row, shoulder(row), side), hanging) && inside(at(row, 1, side), hanging));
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
  /** 0 while the leaf is carved from the core, 1 once it stands free. */
  free: number;
  /** Thickness away from the edges. */
  sheet: number;
  /** Share of a bulging face's bulge that is left here. */
  bulge: number;
  /** Most the leaf can stand off its spine: small inside a tight curl. */
  room: number;
}

/** A leaf bent into its slot. The mesh, the fit and the section view all ask this where the leaf is. */
export interface LeafShape {
  slot: Slot;
  look: Look;
  spine: Spine;
  row(s: number): Row;
  /** The rows the mesh is built from. Fit and sections use them too, so they see exactly what gets drawn. */
  rows: Row[];
  /** Radius and height of a point `u` across a row (-1 to 1), on the face (1) or the back (-1). `lift` raises it off the face. */
  at(row: Row, u: number, side: 1 | -1, lift?: number): RZ;
}

function bend(slot: Slot, look: Look, spine: Spine): LeafShape {
  const { turnStart, length } = spine;
  const sample = (list: Float64Array, s: number) => {
    const q = clamp(s) * STEPS;
    const i = Math.min(STEPS - 1, Math.floor(q));
    return mix(list[i], list[i + 1], q - i);
  };
  const outline = (s: number) => {
    if (s < look.widest) return mix(look.base, 1, smooth(0, look.widest, s));
    const x = (s - look.widest) / (1 - look.widest);
    return Math.max(0, 1 - x ** mix(1.25, 2.8, look.tip)) ** mix(1, 0.5, look.tip);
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
      free,
      // The leaf thins and flattens toward its tip, but only as fast as it lifts, so its face never sinks into what lies behind.
      sheet: Math.max(look.thick * thinning((s - turnStart) / (1 - turnStart)), look.thick - 0.5 * lift),
      bulge: look.hollow < 0 ? clamp(1 + (0.4 * lift) / look.hollow) : 0,
      room: curl > 0.05 ? 0.7 / curl : Infinity,
    };
    // A leaf that leans out keeps its width, not its angle, or it would fan out as it leaves the surface.
    const [edge] = at(flat, 1, 1);
    return { ...flat, spread: flat.spread * mix(1, Math.min(1, lifted / edge), free) };
  };

  const at = ({ s, r, y, lean, spread, width, free, sheet, bulge, room }: Row, u: number, side: 1 | -1, lift = 0): RZ => {
    const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
    // Offsets are measured off the spine, toward the outside of an upright leaf, which is the inside of its curl.
    // They level off as they near the room there is, so that a face never folds through itself.
    const offset = (x: number): RZ => {
      const eased = levelOff(x, room);
      return [r + eased * cos, y - eased * sin];
    };
    // Hollow below 0 bulges in the middle, above 0 it lifts the edges. As the leaf turns over, its edges droop instead.
    // All of it flattens as the leaf narrows, so the curve across the leaf stays the same up to the tip.
    const { hollow, arch } = look;
    const droop = arch * slot.halfAngle * r * smooth(0.2, 1.4, lean);
    const cup = (v: number) => width * width * (hollow > 0 ? hollow * v * v : -hollow * (1 - v * v) * bulge) + width * width * droop * v * v;
    const face = (v: number) => offset(sheet + cup(v) + lift);
    // Bury the back sideways, not along the leaf's own normal: at the crest of a curl that would push it up past the slot.
    const back = (v: number) => between([Math.min(r, slot.core(y) - BURY), y], offset(cup(v)), free);

    const surface = side > 0 ? face(u) : back(u);
    const rounded = edgeProfile(u, s, spread * r, length);
    const [x, h] = rounded === 1 ? surface : between(between(back(1), between(face(1), back(1), 0.5), free), surface, rounded);
    const out = x - slot.core(h);
    return [out > 0 ? x - out * (1 - slot.press(h)) * (1 - free) : x, h];
  };
  return { slot, look, spine, row, at, rows: lengthwise(spine).map(row) };
}

/** Height at which a leaf leaves the surface it lies against. */
export const turnsAt = ({ spine }: LeafShape) => spine.y[Math.floor(spine.turnStart * STEPS)];

/** Points where the face stands out most, up to a height: the midrib, both rims, and halfway between them. */
export function ridges({ rows, look, at }: LeafShape, top: number): [angle: number, y: number, r: number][] {
  return rows.flatMap((row) => {
    if (row.y > top) return [];
    return [-1, -0.5, 0, 0.5, 1].map((share): [number, number, number] => {
      const u = share * shoulder(row);
      const [r, y] = at(row, u, 1, share ? 0 : look.rib);
      return [u * row.spread, y, r];
    });
  });
}

/** Radius of the face at a height, `angle` away from the centre line, while the leaf still lies on its seat. Undefined outside it. */
export function faceAt({ rows, spine, at }: LeafShape, angle: number, y: number) {
  const point = (i: number) => at(rows[i], clamp(angle / rows[i].spread, -1, 1), 1);
  const covers = (i: number) => Math.abs(angle) <= shoulder(rows[i]) * rows[i].spread;
  let [low, high] = [0, rows.findIndex(({ s }) => s >= spine.turnStart)];
  if (point(low)[1] > y || point(high)[1] < y) return undefined;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (point(middle)[1] > y) high = middle;
    else low = middle;
  }
  if (!covers(low) || !covers(high)) return undefined;
  const [a, b] = [point(low), point(high)];
  return mix(a[0], b[0], (y - a[1]) / (b[1] - a[1]));
}

/** How far across a row the leaf keeps its full thickness, before its edge rounds off. */
const shoulder = ({ spread, r }: Row) => (spread ? 1 - Math.min(EDGE / (spread * r), 0.5) : 0);

/** Does the leaf hang in the open here, past its crest? */
const hangs = ({ lean }: Row) => lean > Math.PI * 0.6;

const between = (a: RZ, b: RZ, t: number): RZ => [mix(a[0], b[0], t), mix(a[1], b[1], t)];

/** 1 over the leaf, falling to 0 along its edge in a quarter circle, so that the edge is round. */
function edgeProfile(u: number, s: number, halfWidth: number, length: number) {
  if (Math.abs(u) === 1 || s === 1) return 0;
  const quarter = (distance: number, radius: number) => (distance >= radius ? 1 : Math.sqrt(1 - (1 - distance / radius) ** 2));
  return quarter((1 - Math.abs(u)) * halfWidth, Math.min(EDGE, halfWidth * 0.5)) * quarter((1 - s) * length, EDGE);
}

// ---- Sections ---------------------------------------------------------------------------------------------------

/** Cut a leaf with an upright plane through the axis, `angle` away from the leaf's centre line. Undefined if the plane misses. */
export function section(shape: LeafShape, angle: number, from = 0, to = 1) {
  const face: RZ[] = [];
  const back: RZ[] = [];
  const lip: RZ[] = [];
  const end = Math.min(to, 1 - EDGE / shape.spine.length);
  for (const row of shape.rows) {
    if (row.s < from || row.s > end || (row.spread - Math.abs(angle)) * row.r < EDGE) continue; // in the rounded edge, or past it
    const u = angle / row.spread;
    face.push(shape.at(row, u, 1, angle ? 0 : shape.look.rib));
    back.push(shape.at(row, u, -1));
    if (row.lean > Math.PI * 0.45 && row.free > 0.98) lip.push(back.at(-1)!);
  }
  return face.length > 1 ? { face, back, lip } : undefined;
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
    if (lying && cross(lying.face, other.face)) return true;
    return free && [free.face, free.back].some((line) => cross(line, other.face) || cross(line, other.lip));
  });
}

/**
 * Angles at which to compare two leaves that stand `gap` apart, measured from the first.
 * They crowd toward the sides, where hollow leaves are highest, and include both centre lines, where the tips are.
 */
export function overlap(a: Slot, b: Slot, gap: number) {
  const [from, to] = [Math.max(-a.halfAngle, gap - b.halfAngle), Math.min(a.halfAngle, gap + b.halfAngle)];
  if (from >= to) return [];
  const across = [0.02, 0.06, 0.14, 0.3, 0.5, 0.7, 0.86, 0.94, 0.98].map((t) => mix(from, to, t));
  return [...across, ...[0, gap].filter((angle) => from < angle && angle < to)];
}

// ---- Meshes -----------------------------------------------------------------------------------------------------

// Rows and columns are packed closer where the leaf bends: at its edges and foot, in the turn and at the tip.
const ARC = [0, 0.02, 0.08, 0.18, 0.33, 0.55, 1]; // distance in from a rounded edge, in edge radii
const ACROSS = 14;

function columns(halfWidth: number) {
  const rim = Math.min(EDGE, halfWidth * 0.5) / Math.max(halfWidth, 1e-9);
  const left = ARC.map((d) => -1 + d * rim);
  const middle = Array.from({ length: ACROSS - 1 }, (_, i) => mix(-1 + rim, 1 - rim, (i + 1) / ACROSS));
  return [...left, ...middle, ...left.map((u) => -u).reverse()];
}

function lengthwise({ y, turnStart, length }: Spine) {
  const nose = EDGE / length;
  const swelling = Math.min(turnStart / 2, y.findIndex((h) => h >= SWELL) / STEPS);
  const foot = Array.from({ length: 10 }, (_, i) => (swelling * i) / 10);
  const lower = Array.from({ length: 24 }, (_, i) => mix(swelling, turnStart, i / 24));
  const turn = Array.from({ length: 36 }, (_, i) => mix(turnStart, 1 - nose, 1 - (1 - i / 36) ** 1.4));
  return [...foot, ...lower, ...turn, ...ARC.map((d) => 1 - d * nose).reverse()];
}

/** Wrap a face and a back into one closed solid that spreads `spread(row)` to either side. */
function shell(rows: Row[], spread: (row: Row) => number, face: (row: Row, u: number) => RZ, back: (row: Row, u: number) => RZ) {
  const across = rows.map((row) => columns(spread(row) * row.r));
  const surface = (at: (row: Row, u: number) => RZ) => (i: number, j: number): Point => {
    const [r, y] = at(rows[j], across[j][i]);
    const angle = across[j][i] * spread(rows[j]);
    return [r * Math.sin(angle), y, r * Math.cos(angle)];
  };
  const [front, rear] = [surface(face), surface(back)];
  const [nu, nv] = [across[0].length - 1, rows.length - 1];
  return merge([
    patch(nu, nv, front),
    patch(nu, nv, rear, { flip: true }),
    patch(nu, 1, (i, j) => (j ? front(i, 0) : rear(i, 0))),
  ]);
}

/** Fill a slot with a leaf, and a midrib if the look asks for one. */
export function leaf(slot: Slot, look: Look, seed: number, fit = fitLeaf(slot, look)): Solid[] {
  const solids = look.vary ? grow(varied(slot, look, seed, fit.shape)) : solidsOf(fit);
  return solids.map(({ name, mesh }) => ({ name: slot.name + name, source: slot.source, mesh: turned(mesh, slot.azimuth) }));
}

/** The finished leaf of a whole ring, before it is turned to its place. */
export const solidsOf = (fit: Fit) => (fit.solids ??= grow(fit.shape));

/**
 * The part of a leaf's surface that nothing behind it may cut: its face, and its back too where it hangs in the open.
 * Its edge and the rest of its back do run into what lies behind, because that is how a leaf stays attached.
 */
export function skin({ rows, at }: LeafShape): Mesh {
  const sheet = (some: Row[], side: 1 | -1) =>
    patch(12, some.length - 1, (i, j): Point => {
      const u = (i / 6 - 1) * shoulder(some[j]);
      const [r, y] = at(some[j], u, side);
      return [r * Math.sin(u * some[j].spread), y, r * Math.cos(u * some[j].spread)];
    });
  const body = rows.filter(({ s }) => s < rows.at(-ARC.length)!.s);
  const hanging = body.filter(hangs);
  return merge([sheet(body, 1), ...(hanging.length > 1 ? [sheet(hanging, -1)] : [])]);
}

/** Build the leaf as if it faced the viewer. */
function grow(shape: LeafShape): Solid[] {
  const { look, rows } = shape;
  const solids = [{ name: '', source: '', mesh: shell(rows, (row) => row.spread, (row, u) => shape.at(row, u, 1), (row, u) => shape.at(row, u, -1)) }];
  if (look.rib) {
    // The midrib is a part of its own, sunk a little into the face, so that the ink finds its outline.
    const end = 0.95;
    const taper = (s: number) => Math.max(0, 1 - (s / end) ** 3);
    const width = ({ s, r, spread }: Row) => Math.min(0.032 / r, spread * 0.4) * mix(1, 0.3, s / end) * Math.sqrt(taper(s));
    const height = (s: number, u: number) => (Math.abs(u) === 1 || s === end ? 0 : look.rib * Math.sqrt(1 - u * u) * taper(s));
    const onFace = (row: Row, u: number) => (row.spread ? (u * width(row)) / row.spread : 0);
    const ridge = [...rows.filter(({ s }) => s < end), shape.row(end)];
    const surface = (side: 1 | -1) => (row: Row, u: number) => shape.at(row, onFace(row, u), 1, side * height(row.s, u) - 0.004);
    solids.push({ name: '/rib', source: '', mesh: shell(ridge, width, surface(1), surface(-1)) });
  }
  return solids;
}

/** Small differences from leaf to leaf. Each one only holds the leaf back, so a varied leaf still fits its slot. */
function varied(slot: Slot, look: Look, seed: number, { spine }: LeafShape) {
  const next = random(seed);
  const less = (amount: number) => 1 - look.vary * amount * next();
  const own = { ...slot, halfAngle: slot.halfAngle * less(0.1), top: slot.foot + (slot.top - slot.foot) * less(0.05) };
  return shapeAt(own, look, LATEST_TURN - (LATEST_TURN - spine.turnStart) * less(0.4));
}
