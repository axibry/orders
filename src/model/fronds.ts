// Foliage that springs from a neck and falls over the corners of a square abacus, as in Orissa. On each side a spray rises in the
// middle. Beside it, to the left and to the right, a leaf arches over to the corner, comes down along that and curls in toward the
// middle. So each corner is solid stone all the way down, and what is open lies between two leaves.
//
// The left half of one side is laid out flat, upside down like all that falls: x runs from the corner, which is below 0, to the middle
// of the side, and y down from the underside of the abacus. The right half is its mirror image.
import type { Solid } from './core.ts';
import { asOne, beside, curve, dome, evenly, leaflets, solidOf, type Fan, type Flat, type Line, type Piece, type Place } from './flat.ts';
import { clamp, mix, smooth, whereReaches } from './math.ts';
import { reflected, turned } from './mesh.ts';
import type { Falls } from './preset.ts';
import { leading, solidsOf, spiralOf, voluteOf, type Start, type Volute } from './spiral.ts';

const DEEPEST = 0.05; // of the hollows in a leaf
const GROUND = 0.035; // how far the stone lies behind what is carved on it
const UNDER = 0.03; // from the abacus to where the leaves are highest
const { PI, abs, atan2, ceil, cos, floor, hypot, max, min, sin, sqrt } = Math;

const apart = ([a, b]: Flat, [c, d]: Flat) => hypot(a - c, b - d);

/** Four sprays and eight leaves, from back to front. `half` is half the width of the abacus, and `neck` the radius of the neck where they spring from it. */
export function fronds(falls: Extract<Falls, { kind: 'scrolls' }>, half: number, neck: number): { volute: Volute; attached: Solid[][] } {
  const { drop, rise, inset, deep, turns, flutes, lobes } = falls;
  const side = half - inset; // where their faces lie
  const [way, turn] = [PI / 2, 1 / turns];
  const { left, right, up, down } = spiralOf({ ...falls, radius: 1 }, way).reach;
  const radius = min(falls.radius, (0.9 * drop - rise) / (up + down), (0.9 * side) / (left + right));
  const eye: Flat = [left * radius - side, drop - up * radius];
  const spiral = spiralOf({ ...falls, radius }, way);
  const on = (t: number): Flat => { const [x, y] = spiral.at(t); return [eye[0] + x, eye[1] + y]; };

  // Both edges of the leaf start side by side within the neck. The outer one rises to the abacus and then comes down along the corner.
  const root = max(0.4, neck - 0.12);
  const [foot, end]: Flat[] = [[-min(0.14 * side, 0.27 * root), rise + 0.02], [-min(0.33 * side, 0.63 * root), rise + 0.04]];
  /** Set out from a point toward another. */
  const toward = (from: Flat, by: Flat, to: Flat, settle?: number): Start => ({ from, way: atan2(by[1] - from[1], by[0] - from[0]), hold: apart(from, by) / apart(from, to), settle });
  const over = (y: number) => toward(foot, [-0.6 * side, y], on(0), on(0)[1] / apart(foot, on(0)));
  const highest = (y: number) => { const line = leading(over(y), on(0), spiral.heading(0)); return min(...evenly(32).map((t) => line.at(t - 1)[1])); };
  const crest = whereReaches(UNDER, -4 * drop, rise, highest, 1e-4);
  const deepest = min(DEEPEST, falls.edge * radius); // or the leaf round the corner would show through
  const volute = voluteOf({ ...falls, radius }, eye, way, deepest, { outer: over(crest), inner: toward(end, [mix(end[0], on(turn)[0], 0.75), 0.66 * rise], on(turn), 0.5) });
  const { outer, inner } = volute;

  // Toward the neck all of it swings back, like the underside of a cushion. At the corners it stands upright. Each side keeps to its own
  // quarter, so that two walls of stone meet along the diagonal. The lower ends of the leaves draw back to what they fall over.
  const swung = (x: number, y: number) => (1 - sqrt(1 - min(1, y / rise) ** 2)) * (1 - smooth(0.3 * side, 0.75 * side, x)) * (1 - smooth(rise + 0.1, eye[1] - radius, y));
  /** How far from the axis it is where it has swung back all the way: round within the neck, and clear of the diagonal outside it. */
  const nearest = (x: number) => max(sqrt(max(0, root * root - x * x)), x + 0.4 * max(0, side - x) * smooth(0.6 * root, 1.2 * root, x));
  const place: Place = (x, y, out) => {
    const [across, under] = [clamp(x, -side - out, side + out), max(0, y)];
    const back = max(0, side - nearest(abs(x))) * swung(abs(x), under);
    return [across, max(0, y + 0.45 * min(0, out) * smooth(eye[1] - radius, drop, y)), max(abs(across), side + out - back)];
  };

  // The stone lies behind them, up to the abacus, and from one corner to the other.
  const hem: Flat[] = [[-side, eye[1]], ...evenly(32).slice(1).map((t) => beside(outer, -t, 0.5 * falls.edge * radius)), foot];
  const all = [...hem, ...hem.map(([x, y]): Flat => [-x, y]).reverse()];
  const stone: Piece = { name: 'stone', rows: evenly(all.length - 1), at: (a, t) => { const [x, y] = all[Math.round(t * (all.length - 1))]; return [x, mix(y, 0, (1 + a) / 2)]; }, relief: () => -GROUND };
  const channel: Piece = { ...volute.channel, relief: (a, t) => volute.channel.relief(0, t) * (1 - abs(2 * within(((1 + a) / 2) * flutes, flutes) - 1) ** 4) };
  const corner = sprig(outer, side);
  const free = evenly(60).map((t) => t - 1).find((t) => { const [x, , z] = place(...inner.at(t), 0); return hypot(x, z) > neck; }) ?? -1; // where the leaf comes out of the neck
  const rim = frill(inner, min(-0.5, free), lobes);
  const spray = falls.leaflets ? sprayOf(falls.leaflets, side, foot) : [];

  type Carved = Omit<Solid, 'source'>;
  const solids = (pieces: Piece[], thick: number): Carved[] => pieces.map((piece) => ({ name: piece.name, mesh: solidOf(piece, place, thick) }));
  /** The same thing on all four sides, or left and right on each of them. */
  const round = (name: string, own: Carved[], turn: number) => own.map((solid): Solid => ({ ...solid, name: `falls/${name}/${solid.name}`, source: 'abacus.falls', mesh: turned(solid.mesh, (turn * PI) / 2) }));
  const sides = (own: Carved[]) => Array.from({ length: 4 }, (_, i) => round(`side-${i}`, own, i));
  const pairs = (own: Carved[]) => {
    const other = own.map((solid) => ({ ...solid, mesh: reflected(solid.mesh) }));
    return Array.from({ length: 8 }, (_, i) => round(`scroll-${i}`, i % 2 ? own : other, ceil(i / 2)));
  };
  const edges = volute.edges.map((pieces) => pieces.map((piece): Piece => ({ ...piece, strips: 6 }))); // their inner sides are the walls of the opening between two leaves
  const leaf = solidsOf({ ...volute, channel, edges }, place, deep, 8 * flutes).map((solid) => ({ ...solid, smooth: solid.name === 'channel' }));
  const attached = [
    ...sides([{ name: 'stone', mesh: solidOf(stone, place, deep, 8, 'upright'), ground: true }]),
    ...pairs(asOne(solids(corner, GROUND + 0.02))),
    ...pairs([...solids(rim, 0.1).map((solid, k) => ({ ...solid, lobe: k + 1 })), ...leaf]),
    ...(spray.length ? sides(asOne(solids(spray, GROUND + 0.05))) : []),
  ];
  return { volute: { ...volute, channel, leaves: [...corner, ...rim, ...spray] }, attached };
}

/** How far across the flute it lies in, from 0 to 1. */
const within = (x: number, flutes: number) => x - min(flutes - 1, floor(x));

/** Seen from the side, the end of a leaflet is round: how high it still is there. */
const rounded = (t: number) => dome(max(0, 4 * t - 3));

/** A small leaf fills the corner that a large one leaves open on its way over. */
function sprig(outer: Line, side: number): Piece[] {
  const near = evenly(60).map((t) => t - 1).reduce((a, b) => (apart(outer.at(b), [-side, 0]) < apart(outer.at(a), [-side, 0]) ? b : a));
  const [from, to] = [max(-1, near - 0.13), min(0, near + 0.13)];
  const [[x], [, y]] = [outer.at(from), outer.at(to)];
  const fan: Fan = (q, t) => {
    const root = outer.at(mix(from, to, q));
    // Their tips lie on an arc that comes close to the corner.
    const angle = (clamp(q) * PI) / 2;
    const tip: Flat = [mix(mix(-side, x, 0.8), -side + 0.015, sin(angle) ** 0.4), mix(0.8 * y, 0.015, cos(angle) ** 0.4)];
    return [mix(root[0], tip[0], t), mix(root[1], tip[1], t)];
  };
  return leaflets(fan, { count: 3, web: 0.4, rows: 8, tip: 0.5, ridge: 0.025, fade: 1, lift: (_, t) => 0.06 * t * rounded(t) - 0.02 }).map((piece) => ({ ...piece, name: `sprig/${piece.name}` }));
}

/** Small round lobes along the inner edge of a leaf, from a place on that to where it winds in. Each lies over the next one down, and is a little larger. */
function frill(inner: Line, first: number, count: number): Piece[] {
  const last = -0.05;
  const points = evenly(48).map((t) => inner.at(mix(first, last, t)));
  const length = points.slice(1).reduce((sum, point, i) => sum + apart(point, points[i]), 0);
  return Array.from({ length: count }, (_, k): Piece => {
    const q = (k + 0.5) / count;
    const [[x, y], [u, v]] = [inner.at(mix(first, last, q)), inner.right(mix(first, last, q))];
    const swell = mix(0.9, 0.65, q);
    const [wide, long] = [(0.68 * swell * length) / count, 0.13 * swell];
    const half = (t: number) => wide * (t < 0.45 ? 1 : dome((t - 0.45) / 0.55));
    return {
      name: `lobe-${k}`,
      rows: [0, 0.15, 0.3, ...evenly(9).map((t) => mix(0.45, 1, sin((t * PI) / 2)))],
      at: (a, t) => { const [out, on] = [0.02 + t * long, 0.5 * t * long - a * half(t)]; return [x + u * out - v * on, y + v * out + u * on]; },
      relief: (a, t) => (0.055 * dome(a) * dome(t) + 0.012 * a) * smooth(0, 0.5, t) - 0.02, // its root lies under the raised edge
      root: 0,
    };
  }).reverse();
}

/** What rises between two of the large leaves. Its strands spring side by side from the neck, and part below the abacus into leaves of three leaflets, with one of them in the middle. */
function sprayOf(count: number, side: number, [foot, rise]: Flat): Piece[] {
  const spread = 0.5 * side;
  const whole: Fan = (q, t) => {
    const s = 1 - 2 * q;
    const tip: Flat = [s * spread, UNDER + 0.2 * rise * s * s];
    const root: Flat = [-1.3 * s * foot, rise + 0.03];
    return curve(root, [1.1 * root[0], 0.5 * rise], [mix(root[0], tip[0], 0.6), tip[1] + 0.25 * rise], tip, t);
  };
  const fan: Fan = (q, t) => { const s = 2 * (((abs(q - 0.5) * count) / 3 + 0.5) % 1) - 1; return whole(q, t * (1 - 0.22 * s * s)); };
  return leaflets(fan, { count, web: 0.68, rows: 16, tip: 0.6, ridge: 0.04, fade: 0.2, lift: (_, t) => 0.02 + 0.05 * t * rounded(t) });
}
