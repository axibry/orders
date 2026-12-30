// Corinthian volutes. Eight stalks rise from between the leaves. Out of the calyx at the end of each spring two bands: one winds
// up under the nearest corner of the abacus, the other, the helix, beside the middle of the side.
//
// They are laid out as one sees them from the front, and hang where they are by their depth alone. So their spirals are true
// in a front view, which is how they are drawn on the plates of Stuart and Revett.
import type { Solid } from './core.ts';
import { asOne, beside, curve, leaflets, lineOf, solidOf, type Fan, type Flat, type Leafy, type Line, type Piece, type Place } from './flat.ts';
import { clamp, mix, smooth } from './math.ts';
import { reflected, turned } from './mesh.ts';
import type { Volutes } from './preset.ts';
import { solidsOf, spiralOf, voluteOf, type Volute } from './spiral.ts';

const { PI, abs, cos, hypot, max, min, sin, sqrt } = Math;
const degrees = PI / 180;

const EIGHTH = 22.5 * degrees; // from the middle of a side to the stalks beside it
const WAY = 12 * degrees; // how steeply a band comes in to its volute under a corner
const THICK = 0.09; // of a band
const APART = 0.05; // space between the two volutes that meet at a corner

/** Everything that grows out of the stalks, from back to front, one list for each stalk. `corner` is how far the abacus reaches to the side. */
export function stalks(volutes: Extract<Volutes, { attach: 'stalks' }>, bell: (y: number) => number, height: number, corner: number, flower: boolean): { volute: Volute; attached: Solid[][] } {
  const collar = min(volutes.rise * height, max(0.1 * height, height - 0.25)); // on a low bell they open lower, or the bands have no room to rise
  const [x0, z0] = [sin(EIGHTH), cos(EIGHTH)].map((share) => (bell(collar) + 0.04) * share);
  const reach = max(volutes.reach * corner, x0 + 0.3);

  const deepest = THICK - 0.02;
  const bare = spiralOf({ ...volutes, radius: 1 }, WAY).reach;
  const outer = { ...volutes, radius: min(volutes.radius, (0.8 * (reach - x0)) / (bare.left + bare.right), (0.5 * (height - collar)) / (bare.up + bare.down)) };
  const eye: Flat = [reach - bare.right * outer.radius, height - bare.up * outer.radius];
  const hold = min(0.55, (0.75 * (height - collar)) / hypot(eye[0] - x0, height - collar)); // it rises before it bends, but no higher than the abacus
  const large = voluteOf(outer, eye, WAY, deepest, { outer: { from: [x0 - 0.03, collar], way: PI / 2, hold }, inner: { from: [x0 + 0.03, collar], way: PI / 2, hold: 0.8 * hold } });
  // The helix is laid out for the left half, where it winds the same way as the volute on the right.
  const round = spiralOf({ ...volutes, radius: 1 }, PI / 2).reach;
  const inner = { ...volutes, radius: min(volutes.helix * outer.radius, (x0 + 0.04) / (round.left + round.right)) }; // its band may swing out a little before it curls in
  const small = voluteOf(inner, [-0.04 - round.right * inner.radius, height - 0.05 - round.up * inner.radius], PI / 2, deepest, { outer: { from: [-x0 - 0.03, collar], way: PI / 2 }, inner: { from: [-x0 + 0.03, collar], way: PI / 2 } });

  const onBell: Place = (x, y, out) => [x, y, sqrt(max(0, (bell(y) + out) ** 2 - x * x))];
  // Bands to the corners leave the bell in a straight line, as seen from above, unless it bulges further out. At the corners they
  // stop short of the bands from the next side.
  const toCorner: Place = (x, y, out) => [x, y, max(mix(z0, reach + THICK + APART, (abs(x) - x0) / (reach - x0)), onBell(x, y, large.depth + 0.01)[2]) + out];
  // The helices rise from under the calyx and then stand off, clear of the lip of the bell.
  const helical: Place = (x, y, out) => onBell(x, y, max(small.depth + 0.01, mix(0.03, 0.1, smooth(collar, collar + 0.35, y))) + out);
  const before: Place = (x, y, out) => [x, y, max(onBell(x, y, 0)[2], toCorner(x, y, 0)[2]) + out];

  /** The stalk to the right of the middle of the front, and what springs from it. The next one is its mirror image, and so on round the bell. */
  const right: Solid[] = [];
  const add = (lobe: number, source: string, some: Pick<Solid, 'name' | 'mesh'>[]) => right.push(...some.map((solid): Solid => ({ ...solid, source, lobe })));
  const piece = (part: Piece, place: Place, deep: number) => ({ name: part.name, mesh: solidOf(part, place, deep) });
  add(0, 'volutes', [piece(stalk(x0, 0.35 * collar, collar), onBell, 0.02)]);
  if (volutes.helix) add(1, 'volutes.helix', solidsOf(small, helical, THICK).map(({ name, mesh }) => ({ name: `helix/${name}`, mesh: reflected(mesh) })));
  add(2, 'volutes', solidsOf(large, toCorner, THICK).map(({ name, mesh }) => ({ name: `volute/${name}`, mesh })));
  const { over, out, cup } = volutes.leaves ? calyx(large, [x0, collar], volutes.leaves, min(1, height - collar)) : { over: [], out: [], cup: [] };
  [over, out, cup].forEach((leaf, i) => add(3 + i, 'volutes.leaves', asOne(leaf.map((part) => piece(part, [onBell, toCorner, before][i], 0)))));
  add(6, 'volutes', [piece(ring(x0, collar), before, 0.02)]);
  const left = right.map((solid) => ({ ...solid, mesh: reflected(solid.mesh) }));

  const stem = solidOf(stemOf(0.3 * height, height), onBell, 0.02);
  const stems = Array.from({ length: flower ? 4 : 0 }, (_, i): Solid[] => [{ name: `abacus/flower-${i}/stem`, source: 'abacus.flower', mesh: turned(stem, (i * PI) / 2) }]);
  const grown = Array.from({ length: 8 }, (_, i) => {
    const [solids, quarter] = i % 2 ? [left, (i + 1) / 2] : [right, i / 2];
    return solids.map(({ name, mesh, ...solid }) => ({ ...solid, name: `volutes/stalk-${i}/${name}`, mesh: turned(mesh, (quarter * PI) / 2) }));
  });
  return { volute: { ...large, leaves: [...over, ...out, ...cup] }, attached: [...stems, ...grown] };
}

/** The stem of a flower on the abacus, which runs up between the helices. */
const stemOf = (from: number, to: number): Piece => ({ name: 'stem', rows: Array.from({ length: 25 }, (_, j) => j / 24), at: (a, t) => [0.016 * a, mix(from, to, t)], relief: (a) => 0.025 * sqrt(1 - a * a) });

/** The stalk up to its collar, as a half round. */
const stalk = (x: number, from: number, to: number): Piece => ({
  name: 'stalk',
  rows: Array.from({ length: 13 }, (_, j) => j / 12),
  at: (a, t) => [x + a * mix(0.04, 0.055, t), mix(from, to, t)],
  relief: (a) => 0.055 * sqrt(1 - a * a),
});

/** The ring round its end. */
const ring = (x: number, y: number): Piece => ({
  name: 'collar',
  rows: Array.from({ length: 9 }, (_, j) => j / 8),
  at: (a, t) => [x + a * (0.07 + 0.02 * sin(t * PI)), y - 0.035 * cos(t * PI)],
  relief: (a, t) => 0.1 * sqrt(1 - a * a) * (0.6 + 0.4 * sin(t * PI)),
});

/** The leaves from which the bands spring. One runs out below the volute, one turns over toward the middle, and a cup of leaflets hides where they part. */
function calyx({ eye, look, outer }: Volute, [x, y]: Flat, count: number, size: number): Record<'over' | 'out' | 'cup', Piece[]> {
  const few = max(3, count - 2);
  /** Cut a fan into leaflets. They stand free of what is behind them, and end in thin tips. */
  const cut = (name: string, fan: Fan, how: Pick<Leafy, 'count' | 'web' | 'rows' | 'lift'> & { tip?: number }) =>
    leaflets(fan, { tip: 0.3, ridge: 0.03, fade: 0.3, ...how }).map((piece): Piece => ({ ...piece, name: `${name}/${piece.name}`, back: (a, t) => piece.relief(a, t) - mix(0.045, 0.005, piece.free!(t)) }));
  // The outer leaf: leaflets that run along its lower edge, and one after another turn up to their tips.
  const low = min(...Array.from({ length: 24 }, (_, i) => outer.at(i / 24 / look.turns)[1]));
  const end: Flat = [eye[0] + 0.6 * look.radius, low - 0.1 * size];
  const span = hypot(end[0] - x, end[1] - y);
  const far = min(1, size / span); // leaflets are as long as the leaf is high, however wide it is
  const keel: Line = lineOf((t) => curve([x + 0.01, y], [x + 0.01 + 0.12 * span, y + 0.4 * span], [end[0] - 0.4 * span, end[1] + 0.12 * span], end, t), 0, 1);
  const fan: Fan = (at, t) => {
    const q = 1 - at;
    const leaves = mix(1 - 0.2 * far, 0.12, q); // where it leaves the edge
    const along = (s: number) => beside(keel, s, -q * size * (0.06 + 0.14 * sin(PI * min(1, 1.6 * s))));
    const PART = 0.5;
    if (t < PART) return along((leaves * t) / PART);
    const [from, before] = [along(leaves), along(leaves - 0.01)];
    const way = Math.atan2(from[1] - before[1], from[0] - before[0]);
    const tip = beside(keel, min(1, leaves + far * mix(0.2, 0.3, q)), -size * (mix(0, 0.2, smooth(0, 0.3, q)) + 0.02));
    const arrives = way + mix(-0.5, 0.7, smooth(0, 0.25, q));
    const reach = 0.4 * hypot(tip[0] - from[0], tip[1] - from[1]);
    return curve(from, [from[0] + reach * cos(way), from[1] + reach * sin(way)], [tip[0] - reach * cos(arrives), tip[1] - reach * sin(arrives)], tip, (t - PART) / (1 - PART));
  };
  const out = cut('out', fan, { count, web: 0.65, rows: 16, lift: (q) => 0.015 + 0.02 * q });
  // The inner leaf rises, turns over below the helix and hangs down.
  const tall = 0.4 * (low - y) + 0.15 * size;
  const back = lineOf((t) => curve([x - 0.02, y], [x - 0.09 * size, y + 1.2 * tall], [x - 0.23 * size, y + 1.4 * tall], [x - 0.23 * size, y + 0.7 * tall], t), 0, 1);
  const hanging: Fan = (q, t) => beside(back, clamp(t * mix(0.9, 1, sin(q * PI))), (q - 0.24) * size * mix(0.1, 0.15, smooth(0.1, 0.8, t))); // mostly on the outer side of the bend, or the innermost leaflets would cross themselves
  const over = cut('over', hanging, { tip: 0.7, count: few, web: 0.84, rows: 20, lift: (_, t) => 0.05 + 0.1 * smooth(0, 0.3, t) + 0.1 * smooth(0.2, 0.8, t) });
  // The leaflets of the cup rise side by side, then spread.
  const spreading: Fan = (q, t) => {
    const [lean, high] = [mix(-40, 48, q) * degrees, 0.95 * (low - y) * (1 - 0.3 * (2 * q - 1) ** 2)];
    const root: Flat = [x + 0.05 * (2 * q - 1), y];
    const tip: Flat = [x + 0.62 * high * sin(lean), y + high];
    return curve(root, [root[0] + 0.3 * high * sin(lean), y + 0.4 * high], [tip[0] - 0.4 * high * sin(1.2 * lean), tip[1] - 0.4 * high * cos(1.2 * lean)], tip, t);
  };
  const cup = cut('cup', spreading, { count: few, web: 0.55, rows: 12, lift: (_, t) => 0.06 + 0.14 * smooth(0, 0.5, t) });
  return { over, out, cup };
}
