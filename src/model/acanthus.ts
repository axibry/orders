// The nested leaf, an acanthus: lobes that are fans of leaflets. It is laid out flat, inside the outline a plain leaf
// would have, then bent into place by the plain leaf's own curve.
//
// Every leaflet starts at the foot, runs up beside the stem and turns out to its tip. Where two lobes part there is an
// eye, a gap that closes again above, and out of each eye a pipe runs down to the foot. The proportions are those of the
// capitals of the Tower of the Winds: James Stuart and Nicholas Revett, The Antiquities of Athens, vol. 1, ch. 3, pl. 7.
import type { Solid } from './core.ts';
import { clamp, levelOff, mix, smooth, whereReaches, type RZ } from './math.ts';
import { merge, patch, type Mesh, type Point } from './mesh.ts';
import { freed, fringe, narrowing, RELIEF, thinned, undercut, type LeafShape } from './shape.ts';

/** A point on the flat leaf, in neck radii: across from its centre line, and up along it. */
type Flat = [x: number, y: number];

/** Flow lines that start side by side at the foot (t = 0) and fan out to the tips of a lobe (t = 1). q goes across, from 0 to 1. */
type Fan = (q: number, t: number) => Flat;

/** One piece of the leaf, from its lower end (t = 0) to its upper one (t = 1), and from its left edge (a = -1) to its right one (1). */
interface Piece {
  name: string;
  /** The values of t at which the mesh has a row. */
  rows: number[];
  at(a: number, t: number): Flat;
  /** Height above the face of the leaf. */
  relief(a: number, t: number): number;
  /** How far along its free end you are: 0 up to where a leaflet parts from the next, 1 at its tip. */
  free?(t: number): number;
  /** Lies on the leaf, like a rib. */
  laid?: boolean;
  /** Drawn solid black, like the bottom of a deep hole. */
  black?: boolean;
}

/** A piece and the lobe it belongs to. Lobe 0 is the top one. */
export interface Strip extends Piece {
  lobe: number;
}

const ACROSS = 8; // cells across a strip
const { PI, abs, cos, exp, floor, hypot, max, min, sign, sin, sqrt } = Math;
const degrees = PI / 180;

/** The solids of a nested leaf, as if it faced the viewer. */
export function acanthus(shape: LeafShape): Solid[] {
  const strips = layout(shape);
  const solids = strips.map((strip) => ({ name: `/${strip.name}`, source: '', lobe: strip.lobe, black: strip.black, mesh: solidOf(shape, strip) }));
  // Rule the leaflets of a lobe as if they were one surface, or each would have to find room for a line of its own.
  for (const lobe of new Set(strips.map((strip) => strip.lobe))) {
    const own = strips.flatMap((strip, i) => (strip.lobe === lobe && !strip.laid ? [{ x: strip.at(0, 0)[0], rulings: solids[i].mesh.rulings }] : [])).sort((a, b) => a.x - b.x);
    const widths = own.map(({ rulings }) => rulings[2 * ACROSS] - rulings[0]);
    let left = -widths.reduce((sum, width) => sum + width, 0) / 2;
    own.forEach(({ rulings }, j) => {
      const move = left - rulings[0];
      for (let k = 0; k < rulings.length; k += 2) rulings[k] += move;
      left += widths[j];
    });
  }
  return solids;
}

/** The face of a nested leaf without its edges, for checks. The floors of the eyes are part of it, but not what lies on it. */
export const faceOf = (shape: LeafShape): Mesh =>
  merge(layout(shape).filter(({ laid, black }) => !laid || black).map((strip) => patch(ACROSS - 2, strip.rows.length - 2, (i, j) => bent(shape, strip, i + 1, j)[0])));

// ---- The flat leaf ----------------------------------------------------------------------------------------------

/** The line down the middle of a pipe, from the foot up to its eye. */
interface Pipe {
  x: number;
  y: number;
  at(h: number): number;
  /** The size of its eye. */
  hole: { wide: number; high: number };
}

/** The gap where two lobes part. */
interface Eye {
  low: number;
  high: number;
  /** Where the middle of it is at a height. */
  line(y: number): number;
  /** How wide it is at a height. */
  gap(y: number): number;
}

const SIDES = 0.82; // share of the leaf, up to where it turns over, that belongs to the side lobes
const SHRINK = 0.9; // size of each side lobe next to the one below it
const MAIN = 34 * degrees; // direction of the longest leaflet of a side lobe, up from level
const SPREAD = 78 * degrees; // how far to either side the leaflets of the top lobe spread
const SPAN = 0.78; // half the width of the top lobe, as a share of the leaf's
const BROAD = 0.8; // how much of its height the rim of a lobe keeps near the foot
const FADE = 0.2; // the same for the ridges between leaflets, so that near the foot each lobe is one broad channel
const FLOOR = -0.008; // how far the dark floor of an eye lies below the face; less than the gap between two rings

/** The pieces of the leaf, laid out flat. Lobes further down lie over those further up. */
export function layout({ slot, look, spine, row }: LeafShape): Strip[] {
  const { length } = spine;
  const wide = halfWidth(slot.halfAngle, spine, look.thick);
  const edge = (y: number) => wide * row(clamp(y / length)).width;
  // Heights count from where the leaf comes out from behind the bead to where it turns over.
  const [low, crest] = [max(0, -slot.foot), length * turnsOver(spine.lean)];
  const rise = crest - low;
  const small = min(1, wide / 0.3); // a narrow leaf has lower relief
  const overlap = RELIEF.overlap * small;

  const sizes = Array.from({ length: look.lobes }, (_, i) => SHRINK ** i);
  const total = sizes.reduce((sum, size) => sum + size);
  const steps = sizes.map((size) => (SIDES * rise * size) / total);
  const feet = steps.map((_, i) => low + steps.slice(0, i).reduce((sum, step) => sum + step, 0));
  const pipes = steps.map((step, i): Pipe => {
    const y = feet[i] + 0.5 * step;
    const share = (y - low) / rise;
    const [foot, x] = [edge(0) * mix(0.74, 0.28, share), edge(y) * mix(0.6, 0.27, share)];
    // On the way up the pipes draw in toward the stem, the upper ones most.
    const waist = min(look.waist * wide * smooth(0, 0.55, share), 0.6 * min(foot, x));
    return { x, y, at: (h) => mix(foot, x, h / y) - 4 * waist * (h / y) * (1 - h / y), hole: { wide: min(0.06 * step, 0.055 * wide), high: 0.36 * step } };
  });

  // Taken as a whole, a lobe is hollow. Its rim rises over the lobe behind, and settles again where the leaflets part.
  const hollow = (q: number) => overlap * (2 * q - 1) ** 2;
  const settling = (web: number, t: number) => BROAD * smooth(web, 0.6 * web, t);

  /** Cut a fan into leaflets. Each hangs together with the next up to `web`. `lift` is the shape of the lobe as a whole. */
  const leaflets = (fan: Fan, count: number, web: number, rows: number, lift: (q: number, t: number) => number) =>
    Array.from({ length: count }, (_, j): Piece => {
      const middle = (j + 0.5) / count;
      const half = (t: number) => (0.5 / count) * (t <= web ? 1 : narrowing((t - web) / (1 - web), look.leafletTip));
      // Leaflets are hollow, and meet in ridges. Both sides of a ridge take its height from the same place on the fan.
      const ridge = remembered((q, t) => {
        const [[x0, y0], [x1, y1]] = [fan(q - 0.01, t), fan(q + 0.01, t)];
        // Toward the foot they fade, and leave the lobe one broad channel.
        return levelOff((hypot(x1 - x0, y1 - y0) / 0.02) * half(t) * 0.5, RELIEF.ridge * small) * mix(FADE, 1, smooth(0.35 * web, web, t));
      });
      const groove = mix(1.25, 2.2, look.leafletTip); // Greek leaflets are cut like a V, Roman ones like a U
      return {
        name: `leaflet-${j}`,
        rows: [...Array.from({ length: rows }, (_, k) => (web * k) / rows), ...Array.from({ length: 13 }, (_, k) => mix(web, 1, 1 - (1 - k / 12) ** 1.6))],
        at: (a, t) => fan(middle + a * half(t), t),
        relief: (a, t) => lift(middle + a * half(t), t) + (a ? ridge(middle + sign(a) * half(t), t) * abs(a) ** groove : 0),
        free: (t) => clamp((t - web) / (1 - web)),
      };
    });

  /**
   * Flow lines that run up a channel as far as its gate, then turn out to their tips. They come in to a tip along `way`,
   * which is as long as there is room to do so, and never swing further out than `most`, or they would cross each other.
   */
  const flow = (channel: (q: number, h: number) => number, gate: (q: number) => number, tip: (q: number) => { at: Flat; way: Flat; most: number }) => {
    const middle = { gate: gate(0.5), tip: tip(0.5).at };
    const passes = middle.gate / (middle.gate + hypot(middle.tip[0] - channel(0.5, middle.gate), middle.tip[1] - middle.gate));
    const fan: Fan = (q, t) => {
      const h = gate(q);
      if (t < passes) return [channel(q, (h * t) / passes), (h * t) / passes];
      const { at, way, most } = tip(q);
      const from: Flat = [channel(q, h), h];
      const slope = (from[0] - channel(q, h * 0.98)) / (h * 0.02);
      const reach = hypot(at[0] - from[0], at[1] - from[1]);
      const room = slope * from[0] > 0 ? max(0, most - abs(from[0])) : abs(from[0]) / 2;
      const leave = min((0.42 * reach) / hypot(slope, 1), slope ? room / abs(slope) : Infinity);
      const arrive = min((0.4 * reach) / hypot(...way), 1);
      return curve(from, [from[0] + leave * slope, from[1] + leave], [at[0] - arrive * way[0], at[1] - arrive * way[1]], at, (t - passes) / (1 - passes));
    };
    return { fan, passes, web: 1 - look.cut * (1 - passes) };
  };

  /** How long leaflets can be before they pass the outline of the leaf: a share of `most`, which says how long they would like to be. */
  const longest = (most: (q: number) => number, tip: (q: number, share: number) => Flat) =>
    tabled((q) => {
      const fits = (share: number) => { const [x, y] = tip(q, share); return abs(x) <= edge(y); };
      let [from, to] = [0, most(q)];
      if (fits(to)) return to;
      for (let i = 0; i < 14; i++) {
        const middle = (from + to) / 2;
        if (fits(middle)) from = middle;
        else to = middle;
      }
      return from;
    });

  // The top lobe goes on where the stem ends, and turns over. Its leaflets spread from a point on the front of the
  // turned-over tip, so that all of them show from there.
  const last = pipes.at(-1)!;
  const centre = max(low + 0.93 * rise, length * min(0.88, turnsPast(spine.lean, 122 * degrees)));
  const aside = (q: number) => mix(-SPREAD, SPREAD, q);
  const hanging = (q: number, share: number): Flat => [share * SPAN * wide * sin(aside(q)), centre + share * (length - centre) * cos(aside(q))];
  const hangs = longest((q) => 1 - 0.3 * (2 * q - 1) ** 4, hanging);
  const top = flow(
    (q, h) => (2 * q - 1) * last.at(h),
    (q) => last.y - min(0.4 * steps.at(-1)!, 0.15 * last.y) * (2 * q - 1) ** 2, // the outer ones turn a little earlier
    (q) => ({ at: hanging(q, hangs(q)), way: [hangs(q) * SPAN * wide * sin(aside(q)), hangs(q) * SPAN * wide * cos(aside(q))], most: wide }),
  );

  // Side lobes fan out above the eye below them, and lie over the lobe above them. They are laid out for the right half.
  // q runs from the highest leaflet, which bends round the eye and closes it with its tip, to the lowest.
  const side = (i: number) => {
    const [pipe, below, step] = [pipes[i], pipes[i - 1] as Pipe | undefined, steps[i]];
    const [tall, middle] = [0.7 * step, feet[i] + 0.5 * step];
    const from = pipe.x + min(0.2 * step, 0.3 * (edge(pipe.y) - pipe.x));
    const broad = max(0.1 * wide, (edge(middle + tall * sin(MAIN)) - from) / cos(MAIN));
    const angle = (q: number) => mix(118, below ? -45 : -30, q) * degrees;
    const tip = (q: number, share: number): Flat => [from + broad * share * cos(angle(q)), soften(middle + tall * share * sin(angle(q)), low + 0.05 * step, low + 0.2 * step)];
    const long = longest((q) => (angle(q) < MAIN ? 1 - 0.18 * smooth(MAIN, -0.1, angle(q)) : 1 - 0.45 * ((angle(q) - MAIN) / 1.31) ** 2), tip);
    return flow(
      (q, h) => mix(pipe.at(h), below ? below.at(h) : mix(pipe.at(h), edge(h), 0.74), q),
      (q) => mix(below ? below.y + 0.45 * below.hole.high : 0.05 * pipe.y, pipe.y, (1 - q) ** 2), // the lowest one follows the eye below for a while
      (q) => {
        // Leaflets point more upward than straight away from the middle of the fan.
        const points = angle(q) + 0.47 * max(0, 1 - angle(q) / 1.31) ** 1.6;
        const at = tip(q, long(q));
        return { at, way: [long(q) * broad * cos(points), long(q) * tall * sin(points)], most: at[0] };
      },
    );
  };

  const strips: Strip[] = [];
  const add = (lobe: number, name: string, pieces: Piece[]) => strips.push(...pieces.map((piece) => ({ ...piece, lobe, name: `${name}/${piece.name}` })));
  // Each lobe is fitted to the edge of the one above it, with an eye between them.
  // The number of leaflets on top is odd, so that one hangs in the middle.
  const parting = whereReaches((1 - fringe(look)) * length, 0, 1, (t) => top.fan(0.5, t)[1]);
  let above = leaflets(top.fan, 2 * floor(look.leaflets / 2) + 5, parting, 48, (q, t) => hollow(q) * settling(top.web, t));
  let eye = eyeAlong(above.at(-1)!, last);
  add(0, 'top', above.map((piece, j) => (j === 0 ? mirrored(passing(mirrored(piece), eye)) : j === above.length - 1 ? passing(piece, eye) : piece)));
  if (look.rib) add(0, 'top', [stem(min(0.35 * wide, 0.9 * last.at(0)), 0.075 * wide, crest, look.rib)]);
  for (let i = look.lobes - 1; i >= 0; i--) {
    const { fan, passes, web } = side(i);
    const inner = eye;
    above = leaflets(fan, look.leaflets, web, 20, (q, t) => hollow(q) * (q < 0.5 ? mix(BROAD, 1, smooth(0.3, 0.75, t)) : settling(web, t)));
    const own = [closing(above[0], passes, inner, wide, 0.015 * small), ...above.slice(1)];
    if (i) {
      eye = eyeAlong(above.at(-1)!, pipes[i - 1]);
      own.push(passing(own.pop()!, eye));
    }
    const all = [...own, ...(look.pipes ? [pipeOf(pipes[i], look.pipes, overlap)] : []), floorOf(inner, 0.01 * small)];
    add(1 + 2 * i, `left-${i}`, all.map(mirrored));
    add(2 + 2 * i, `right-${i}`, all);
  }
  return strips;
}

/** Where a mesh that borders on an eye has its rows, from the eye's lower end to its upper one. */
const EYE = [0, 0.01, 0.04, 0.09, 0.16, 0.25, 0.36, 0.5, 0.65, 0.8, 0.95, 1];

/** Open an eye along the right edge of a leaflet, from the end of a pipe up: a slit, pointed at both ends. */
const eyeAlong = (leaflet: Piece, { y, hole }: Pipe): Eye => ({
  low: y,
  high: y + hole.high,
  line: upright((t) => leaflet.at(1, t)),
  gap: (h) => { const u = clamp((h - y) / hole.high); return hole.wide * 3.6 * u ** 0.8 * (1 - u); },
});

/** Bend the right edge of a leaflet round an eye, with enough rows there to follow its shape. */
const passing = (piece: Piece, { low, high, gap }: Eye): Piece => ({
  ...piece,
  rows: [...new Set([...piece.rows, ...EYE.map((u) => whereReaches(mix(low, high, u), 0, 1, (t) => piece.at(1, t)[1]))])].sort((s, t) => s - t),
  at: (a, t) => { const [x, y] = piece.at(a, t); return [x - (gap(y) / 2) * ((1 + a) / 2), y]; },
});

/** The highest leaflet of a lobe bends round the eye above it, and closes it with its tip, which lies `lift` above the next leaflet. */
function closing(piece: Piece, passes: number, { low, high, line, gap }: Eye, wide: number, lift: number): Piece {
  const top = mix(low, high, 1.3);
  const tip: Flat = [line(top), top];
  const [from, before] = [piece.at(1, passes), piece.at(1, passes * 0.98)];
  const reach = hypot(tip[0] - from[0], tip[1] - from[1]);
  const way: Flat = [from[0] - before[0], from[1] - before[1]];
  const leave = (0.4 * reach) / hypot(...way);
  const outer = (u: number) => curve(from, [from[0] + leave * way[0], from[1] + leave * way[1]], [tip[0] + min(0.12 * reach, 0.08 * wide), tip[1] - 0.4 * reach], tip, u);
  // It starts from its own channel, a little beside the eye.
  const start = piece.at(-1, passes)[0];
  const beside = (y: number, u: number) => line(y) + gap(y) / 2 + (start - line(low)) * (1 - smooth(0, 0.5, u));
  const inner = (u: number): Flat => { const y = mix(low, top, u); return [beside(y, u), y]; };
  return {
    ...piece,
    rows: [...piece.rows.filter((t) => t < passes), ...[...EYE, 1.08, 1.16, 1.24, 1.3].map((u) => mix(passes, 1, u / 1.3))],
    at: (a, t) => {
      if (t < passes) return piece.at(a, t);
      const u = (t - passes) / (1 - passes);
      const [[x0, y0], [x1, y1]] = [inner(u), outer(u)];
      const least = beside(y1, u) + 0.25 * (from[0] - start) * (1 - u); // where the lobe above bulges, go round it
      return [mix(x0, max(x1, least), (1 + a) / 2), mix(y0, y1, (1 + a) / 2)];
    },
    relief: (a, t) => piece.relief(a, t) + lift * smooth(passes, mix(passes, 1, 0.4), t),
  };
}

/** A pipe: a ridge that starts as a point where its eye ends, swells below it, and tapers down to the foot. It stands on `ground`. */
function pipeOf({ y, at, hole }: Pipe, height: number, ground: number): Piece {
  const swell = (t: number) => 1 - (1 - clamp((1 - t) / 0.25)) ** 2;
  return {
    name: 'pipe',
    laid: true,
    rows: [...Array.from({ length: 24 }, (_, j) => (j / 24) * 0.75), ...Array.from({ length: 13 }, (_, j) => mix(0.75, 1, j / 12))],
    at: (a, t) => [at(t * y) + a * hole.wide * mix(0.35, 1, t ** 3) * swell(t), t * y],
    relief: (a, t) => ground * mix(BROAD, 1, smooth(0.35, 0.9, t)) + height * mix(0.5, 1, t) * swell(t) * sqrt(1 - a * a),
  };
}

/** What shows through an eye: darkness, a little below the face of the leaf. It is `wider` than the gap on either side, so that the lobes hide its edge. */
const floorOf = ({ low, high, line, gap }: Eye, wider: number): Piece => ({
  name: 'eye',
  laid: true,
  black: true,
  rows: Array.from({ length: 17 }, (_, j) => j / 16),
  at: (a, t) => { const y = mix(low - 0.01, high, t); return [line(y) + a * (gap(y) / 2 + wider * sqrt(1 - t ** 4)), y]; },
  relief: () => FLOOR,
});

/** The stem, which widens toward the foot. */
const stem = (foot: number, wide: number, crest: number, height: number): Piece => ({
  name: 'stem',
  laid: true,
  rows: Array.from({ length: 41 }, (_, j) => j / 40),
  at: (a, t) => [a * mix(wide, foot, (1 - t) ** 5) * sqrt(1 - t ** 10), 0.97 * crest * t],
  relief: (a, t) => height * sqrt(1 - a * a) * sqrt(1 - t ** 10),
});

/** The same piece on the other half of the leaf. */
const mirrored = (piece: Piece): Piece => ({ ...piece, at: (a, t) => { const [x, y] = piece.at(-a, t); return [-x, y]; }, relief: (a, t) => piece.relief(-a, t) });

/** Half the width of the slot where the leaf starts to lift, in neck radii. */
const halfWidth = (halfAngle: number, { r, turnStart }: LeafShape['spine'], thick: number) => halfAngle * (r[Math.floor(turnStart * (r.length - 1))] + thick);

/** Where along the leaf it turns past an angle, or 0 if it never does. */
const turnsPast = (lean: Float64Array, angle: number) => max(0, lean.findIndex((at) => at >= angle)) / (lean.length - 1);

/** Where along the leaf it turns over, or would if it turned further. */
const turnsOver = (lean: Float64Array) => clamp(turnsPast(lean, PI / 2) || 0.85, 0.5, 0.85);

/** A cubic Bezier curve. */
function curve(a: Flat, b: Flat, c: Flat, d: Flat, t: number): Flat {
  const u = 1 - t;
  const [i, j, k, l] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [i * a[0] + j * b[0] + k * c[0] + l * d[0], i * a[1] + j * b[1] + k * c[1] + l * d[1]];
}

/** How far out a line is at a height, up to its highest point. */
function upright(line: (t: number) => Flat) {
  const points = [line(0)];
  for (let k = 1; k <= 160; k++) {
    const point = line(k / 160);
    if (point[1] > points.at(-1)![1]) points.push(point);
  }
  return (y: number) => {
    let [from, to] = [0, points.length - 1];
    while (to - from > 1) {
      const middle = (from + to) >> 1;
      if (points[middle][1] > y) to = middle;
      else from = middle;
    }
    const [[x0, y0], [x1, y1]] = [points[from], points[to]];
    return mix(x0, x1, clamp((y - y0) / (y1 - y0)));
  };
}

/** A function of q from 0 to 1, worked out once at many points, for speed. */
function tabled(f: (q: number) => number) {
  const steps = 96;
  const values = Float64Array.from({ length: steps + 1 }, (_, i) => f(i / steps));
  return (q: number) => {
    const i = clamp(floor(q * steps), 0, steps - 1);
    return mix(values[i], values[i + 1], q * steps - i);
  };
}

/** The same function, but it remembers its last answer, because it will be asked for it again straight away. */
function remembered(f: (q: number, t: number) => number) {
  let [lastQ, lastT, last] = [NaN, NaN, NaN];
  return (q: number, t: number) => {
    if (q !== lastQ || t !== lastT) [lastQ, lastT, last] = [q, t, f(q, t)];
    return last;
  };
}

/** Leaves x alone above `from`, and below that lets it approach `least` without ever reaching it. */
const soften = (x: number, least: number, from: number) => (x > from ? x : least + (from - least) * exp((x - from) / (from - least)));

// ---- Bending it into place ----------------------------------------------------------------------------------------

/** Where a corner of a strip's mesh ends up, on its face and on its back. */
function bent(shape: LeafShape, strip: Strip, i: number, j: number): [face: Point, back: Point] {
  const { slot, look, spine } = shape;
  const [a, t] = [(2 * i) / ACROSS - 1, strip.rows[j]];
  const [x, y] = strip.at(a, t);
  const row = shape.row(clamp(y / spine.length));
  const share = x / halfWidth(slot.halfAngle, spine, look.thick);
  const relief = strip.relief(a, t);
  const [across, through] = [sin(share * row.fan), cos(share * row.fan)];
  const point = ([r, h]: RZ): Point => [r * across, h, r * through];
  if (strip.laid) return [point(shape.on(row, share, 1, relief)), point(shape.on(row, share, 1, min(-0.004, relief - 0.01)))];
  const free = strip.free?.(t) ?? 0;
  const under = undercut(row, free);
  return [point(shape.on(row, share, 1, relief + under - thinned(row, free))), point(shape.on(row, share, -1, relief + under, max(row.free, freed(free))))];
}

/** A strip as a closed solid: face, back, two sides and two ends. */
function solidOf(shape: LeafShape, strip: Strip): Mesh {
  const last = strip.rows.length - 1;
  const corners = strip.rows.map((_, j) => Array.from({ length: ACROSS + 1 }, (_, i) => bent(shape, strip, i, j)));
  const [face, back] = [0, 1];
  return merge([
    patch(ACROSS, last, (i, j) => corners[j][i][face]),
    patch(ACROSS, last, (i, j) => corners[j][i][back], { flip: true }),
    patch(1, last, (i, j) => corners[j][0][i ? face : back]),
    patch(1, last, (i, j) => corners[j][ACROSS][i ? back : face]),
    patch(ACROSS, 1, (i, j) => corners[0][i][j ? face : back]),
    patch(ACROSS, 1, (i, j) => corners[last][i][j ? back : face]),
  ]);
}
