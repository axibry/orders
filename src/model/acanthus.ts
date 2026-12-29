// The nested leaf, an acanthus: lobes that are fans of leaflets. It is laid out flat, inside the outline a plain leaf
// would have, then bent into place by the plain leaf's own curve.
//
// Every leaflet starts at the foot, runs up beside the stem and turns out to its tip. Where two lobes part there is an
// eye, a hole as if made with a drill, and from each eye a pipe runs down to the foot. The proportions are those of a leaf
// from the Tower of the Winds: fig. 151 in James Ward, The Principles of Ornament.
import type { Solid } from './core.ts';
import { clamp, levelOff, mix, smooth } from './math.ts';
import { merge, patch, type Mesh, type Point } from './mesh.ts';
import { narrowing, RELIEF, type LeafShape } from './shape.ts';

/** A point on the flat leaf, in neck radii: across from its centre line, and up along it. */
type Flat = [x: number, y: number];

/** Flow lines that start side by side at the foot (t = 0) and fan out to the tips of a lobe (t = 1). q goes across, from 0 to 1. */
type Fan = (q: number, t: number) => Flat;

/** One piece of the leaf, from its lower end (t = 0) to its upper one (t = 1), and from its left edge (a = -1) to its right one (1). */
interface Strip {
  name: string;
  /** Which lobe it belongs to. 0 is the top one. */
  lobe: number;
  /** The values of t at which the mesh has a row. */
  rows: number[];
  at(a: number, t: number): Flat;
  /** Height above the face of the leaf. */
  relief(a: number, t: number): number;
  /** Lies on top like a rib. All other strips go right through the leaf. */
  laid?: boolean;
  /** Drawn solid black, like the bottom of a deep hole. */
  black?: boolean;
}

const ACROSS = 8; // cells across a strip
const { PI, abs, cos, exp, floor, hypot, max, min, sign, sin, sqrt } = Math;
const degrees = PI / 180;

/** The solids of a nested leaf, as if it faced the viewer. */
export const acanthus = (shape: LeafShape): Solid[] => layout(shape).map((strip) => ({ name: `/${strip.name}`, source: '', lobe: strip.lobe, black: strip.black, mesh: solidOf(shape, strip) }));

/** The face of a nested leaf without its edges, for checks. */
export const faceOf = (shape: LeafShape): Mesh => merge(layout(shape).map((strip) => patch(ACROSS - 2, strip.rows.length - 2, (i, j) => bent(shape, strip, i + 1, j, 1))));

// ---- The flat leaf ----------------------------------------------------------------------------------------------

/** An eye, and the line its pipe follows down to the foot. */
interface Eye {
  x: number;
  y: number;
  /** Where the middle of the pipe is at a height. */
  pipe(h: number): number;
}

function layout({ slot, look, spine, row }: LeafShape): Strip[] {
  const { length } = spine;
  const wide = halfWidth(slot.halfAngle, spine, look.thick);
  const edge = (y: number) => wide * row(clamp(y / length)).width;
  // Heights count from where the leaf comes out from behind the bead to where it turns over.
  const [low, crest] = [max(0, -slot.foot), length * turnsOver(spine.lean)];
  const rise = crest - low;

  const step = (0.885 * rise) / look.lobes; // from one eye to the next
  const hole = { wide: min(0.085 * step, 0.07 * wide), high: 0.18 * step };
  const eyes = Array.from({ length: look.lobes }, (_, i): Eye => {
    const y = low + step * (i + 0.75);
    const share = (y - low) / rise;
    const [foot, x] = [edge(0) * mix(0.74, 0.28, share), edge(y) * mix(0.66, 0.3, share)];
    // Between foot and eye the pipes draw in toward the stem, the upper ones most.
    const waist = min(look.waist * wide * smooth(0, 0.55, share), 0.6 * min(foot, x));
    return { x, y, pipe: (h) => mix(foot, x, h / y) - 4 * waist * (h / y) * (1 - h / y) };
  });

  const small = min(1, wide / 0.3); // a narrow leaf has lower relief
  const overlap = RELIEF.overlap * small;

  /** Cut a fan into leaflets. `web` is how far up they hang together, `turn` is -1 if the fan runs from right to left. */
  const leaflets = (fan: Fan, count: number, turn: 1 | -1, web: number, lift: (q: number, t: number) => number, rows: number) =>
    Array.from({ length: count }, (_, j): Omit<Strip, 'lobe'> => {
      const middle = (j + 0.5) / count;
      const half = (t: number) => (0.5 / count) * (t <= web ? 1 : narrowing((t - web) / (1 - web), look.leafletTip));
      // Leaflets are hollow, and meet in ridges. Both sides of a ridge take its height from the same place on the fan.
      const ridge = (q: number, t: number) => {
        const [[x0, y0], [x1, y1]] = [fan(q - 0.01, t), fan(q + 0.01, t)];
        return levelOff((hypot(x1 - x0, y1 - y0) / 0.02) * half(t) * 0.5, RELIEF.ridge * small);
      };
      const groove = mix(1.25, 2.2, look.leafletTip); // Greek leaflets are cut like a V, Roman ones like a U
      return {
        name: `leaflet-${j}`,
        rows: [...Array.from({ length: rows }, (_, k) => (web * k) / rows), ...Array.from({ length: 13 }, (_, k) => mix(web, 1, 1 - (1 - k / 12) ** 1.6))],
        at: (a, t) => fan(middle + turn * a * half(t), t),
        relief: (a, t) => lift(middle + turn * a * half(t), t) + (a ? ridge(middle + turn * sign(a) * half(t), t) * abs(a) ** groove : 0),
      };
    });

  /** Flow lines that run up a channel as far as its gate, then turn out to their tips. */
  const flow = (channel: (q: number, h: number) => number, gate: (q: number) => number, tip: (q: number) => { at: Flat; way: Flat }) => {
    const middle = { gate: gate(0.5), tip: tip(0.5).at };
    const passes = middle.gate / (middle.gate + hypot(middle.tip[0] - channel(0.5, middle.gate), middle.tip[1] - middle.gate));
    const fan: Fan = (q, t) => {
      const h = gate(q);
      if (t < passes) return [channel(q, (h * t) / passes), (h * t) / passes];
      const { at, way } = tip(q);
      const from: Flat = [channel(q, h), h];
      const slope = (from[0] - channel(q, h * 0.98)) / (h * 0.02);
      const reach = hypot(at[0] - from[0], at[1] - from[1]);
      const [leave, arrive] = [(0.42 * reach) / hypot(slope, 1), (0.4 * reach) / hypot(...way)];
      return curve(from, [from[0] + leave * slope, from[1] + leave], [at[0] - arrive * way[0], at[1] - arrive * way[1]], at, (t - passes) / (1 - passes));
    };
    return { fan, web: 1 - look.cut * (1 - passes) };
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

  // The top lobe goes on where the stem ends, and turns over.
  const last = eyes.at(-1)!;
  const centre = low + 0.93 * rise;
  const aside = (q: number) => mix(-88, 88, q) * degrees;
  const hanging = (q: number, share: number): Flat => [share * 0.74 * wide * sin(aside(q)), centre + share * (length - centre) * cos(aside(q))];
  const drop = longest(() => 1, hanging);
  const top = flow(
    (q, h) => (2 * q - 1) * last.pipe(h),
    () => 0.92 * last.y,
    (q) => ({ at: hanging(q, drop(q)), way: [sin(aside(q)), cos(aside(q))] }),
  );

  // Side lobes fan out above the eye below them, and lie over the lobe above them.
  const side = (i: number) => {
    const [eye, below] = [eyes[i], eyes[i - 1] as Eye | undefined];
    const [tall, middle] = [0.78 * step, eye.y - 0.25 * step];
    const from = eye.x + min(0.2 * step, 0.3 * (edge(eye.y) - eye.x));
    const broad = max(0.1 * wide, (edge(middle + tall * sin(MAIN)) - from) / cos(MAIN));
    const angle = (q: number) => mix(-45, 118, q) * degrees;
    const tip = (q: number, share: number): Flat => [from + broad * share * cos(angle(q)), soften(middle + tall * share * sin(angle(q)), low + 0.05 * step, low + 0.2 * step)];
    const long = longest((q) => (angle(q) < MAIN ? 1 - 0.18 * smooth(MAIN, -0.1, angle(q)) : 1 - 0.45 * ((angle(q) - MAIN) / 1.31) ** 2), tip);
    return flow(
      (q, h) => mix(below ? below.pipe(h) : edge(h) * 0.97, eye.pipe(h), q),
      (q) => mix(below ? 0.8 * below.y : 0.2 * eye.y, 0.8 * eye.y, q ** 2), // the highest leaflet stays with the pipe, almost to the eye
      (q) => {
        // Leaflets point more upward than straight away from the middle of the fan.
        const points = angle(q) + 0.47 * max(0, 1 - angle(q) / 1.31) ** 1.6;
        return { at: tip(q, long(q)), way: [broad * cos(points), tall * sin(points)] };
      },
    );
  };

  const strips: Strip[] = [];
  const add = (lobe: number, name: string, some: Omit<Strip, 'lobe'>[]) => strips.push(...some.map((strip) => ({ ...strip, lobe, name: `${name}/${strip.name}` })));
  // An odd number, so that one leaflet hangs in the middle.
  add(0, 'top', leaflets(top.fan, 2 * floor(look.leaflets / 2) + 3, 1, top.web, () => 0, 48));
  if (look.rib) add(0, 'top', [stem(min(0.35 * wide, 0.9 * last.pipe(0)), 0.075 * wide, crest, look.rib)]);
  for (let i = look.lobes - 1; i >= 0; i--) {
    const { fan, web } = side(i);
    for (const hand of [-1, 1] as const) {
      const [lobe, name] = [1 + 2 * i + (hand > 0 ? 1 : 0), `${hand < 0 ? 'left' : 'right'}-${i}`];
      const own: Fan = (q, t) => { const [x, y] = fan(q, t); return [hand * x, y]; };
      add(lobe, name, leaflets(own, look.leaflets, -hand as 1 | -1, web, (q, t) => overlap * smooth(0.3, 1, q) * smooth(0.3, 0.75, t), 20));
      add(lobe, name, pipe(eyes[i], hole, look.pipes, overlap, hand));
    }
  }
  return strips;
}

/** The direction of a lobe's longest leaflet. */
const MAIN = 34 * degrees;

/** The stem, which widens toward the foot. */
const stem = (foot: number, wide: number, crest: number, height: number): Omit<Strip, 'lobe'> => ({
  name: 'stem',
  laid: true,
  rows: Array.from({ length: 41 }, (_, j) => j / 40),
  at: (a, t) => [a * mix(wide, foot, (1 - t) ** 5) * sqrt(1 - t ** 10), 0.97 * crest * t],
  relief: (a, t) => height * sqrt(1 - a * a) * sqrt(1 - t ** 10),
});

/** An eye, as a black drop, and the pipe that opens around it and tapers down to the foot. */
function pipe(eye: Eye, hole: { wide: number; high: number }, height: number, ground: number, hand: 1 | -1): Omit<Strip, 'lobe'>[] {
  const rim = 0.45 * hole.wide;
  const [bottom, top] = [eye.y - hole.high - 2 * rim, eye.y + hole.high + 2 * rim];
  const drop = (x: number) => 2.6 * sqrt(max(0, x)) * max(0, 1 - x); // round below, pointed above, widest at a third
  // Above its lower end the eye goes on the way the pipe comes in.
  const slope = (eye.pipe(bottom) - eye.pipe(bottom * 0.98)) / (bottom * 0.02);
  const centre = (h: number) => (h < bottom ? eye.pipe(h) : eye.pipe(bottom) + slope * (h - bottom));
  const half = (h: number) => {
    const opened = (hole.wide + rim) * drop((h - bottom) / (top - bottom));
    return h < mix(bottom, top, 1 / 3) ? max(opened, hole.wide * mix(0.3, 1, (h / bottom) ** 1.5)) : opened;
  };
  const relief = (off: number, h: number) => {
    const a = clamp(off / max(half(h), 1e-6), -1, 1);
    return ground * smooth(0.35, 0.9, h / eye.y) + height * min(1, half(h) / (hole.wide + rim)) ** 0.6 * sqrt(1 - a * a);
  };
  const strips: Omit<Strip, 'lobe'>[] = [];
  if (height) {
    strips.push({
      name: 'pipe',
      laid: true,
      rows: [...Array.from({ length: 20 }, (_, j) => ((j / 20) * bottom) / top), ...Array.from({ length: 21 }, (_, j) => mix(bottom / top, 1, j / 20))],
      at: (a, t) => [hand * centre(t * top) + a * half(t * top), t * top],
      relief: (a, t) => relief(a * half(t * top), t * top),
    });
  }
  const up = (t: number) => eye.y + hole.high * (2 * t - 1);
  strips.push({
    name: 'eye',
    laid: true,
    black: true,
    rows: Array.from({ length: 17 }, (_, j) => (1 - cos((j / 16) * PI)) / 2),
    at: (a, t) => [hand * centre(up(t)) + a * hole.wide * drop(t), up(t)],
    relief: (a, t) => relief(a * hole.wide * drop(t), up(t)) + 0.002,
  });
  return strips;
}

/** Half the width of the slot where the leaf starts to lift, in neck radii. */
const halfWidth = (halfAngle: number, { r, turnStart }: LeafShape['spine'], thick: number) => halfAngle * (r[Math.floor(turnStart * (r.length - 1))] + thick);

/** Where along the leaf it turns over, or would if it turned further. */
function turnsOver(lean: Float64Array) {
  const level = lean.findIndex((angle) => angle >= PI / 2);
  return level < 0 ? 0.85 : clamp(level / (lean.length - 1), 0.5, 0.85);
}

/** A cubic Bezier curve. */
function curve(a: Flat, b: Flat, c: Flat, d: Flat, t: number): Flat {
  const u = 1 - t;
  const [i, j, k, l] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [i * a[0] + j * b[0] + k * c[0] + l * d[0], i * a[1] + j * b[1] + k * c[1] + l * d[1]];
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

/** Leaves x alone above `from`, and below that lets it approach `least` without ever reaching it. */
const soften = (x: number, least: number, from: number) => (x > from ? x : least + (from - least) * exp((x - from) / (from - least)));

// ---- Bending it into place ----------------------------------------------------------------------------------------

/** Where a corner of a strip's mesh ends up: on its face (1) or on its back (-1). */
function bent(shape: LeafShape, strip: Strip, i: number, j: number, side: 1 | -1): Point {
  const { slot, look, spine } = shape;
  const [a, t] = [(2 * i) / ACROSS - 1, strip.rows[j]];
  const [x, y] = strip.at(a, t);
  const row = shape.row(clamp(y / spine.length));
  const share = x / halfWidth(slot.halfAngle, spine, look.thick);
  const relief = strip.relief(a, t);
  const [r, h] = strip.laid ? shape.on(row, share, 1, side > 0 ? relief : -0.004) : shape.on(row, share, side, relief);
  const angle = share * row.fan;
  return [r * sin(angle), h, r * cos(angle)];
}

/** A strip as a closed solid: face, back, two sides and two ends. */
function solidOf(shape: LeafShape, strip: Strip): Mesh {
  const last = strip.rows.length - 1;
  const corners = (side: 1 | -1) => strip.rows.map((_, j) => Array.from({ length: ACROSS + 1 }, (_, i) => bent(shape, strip, i, j, side)));
  const [face, back] = [corners(1), corners(-1)];
  return merge([
    patch(ACROSS, last, (i, j) => face[j][i]),
    patch(ACROSS, last, (i, j) => back[j][i], { flip: true }),
    patch(1, last, (i, j) => (i ? face : back)[j][0]),
    patch(1, last, (i, j) => (i ? back : face)[j][ACROSS]),
    patch(ACROSS, 1, (i, j) => (j ? face : back)[0][i]),
    patch(ACROSS, 1, (i, j) => (j ? back : face)[last][i]),
  ]);
}
