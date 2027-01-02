// Broad scrolls that share a whole field among them, with little more than grooves between, as on the blocks in the Court of the Fish Pond.
// Each winds round a large eye. Mostly two share one body, like a 3: the second springs from the back of the first, whose tail runs out into
// a point that touches what it grows from. Pointed leaves and round buds fill what is left.
import { apart, cellOf, hypot, type Circle, type Field } from './field.ts';
import { beside, curve, dome, evenly, lineOf, outward, through, type Flat, type Line, type Piece } from './flat.ts';
import { clamp, mix, smooth } from './math.ts';
import type { Foliage } from './preset.ts';

/** A leaf that winds round an eye. */
interface Scroll extends Circle {
  /** 1 if it winds to the left on its way in, -1 if to the right. */
  way: number;
  /** The angle at which it begins to wind. */
  from: number;
  /** What leads there, from its start (0) to the circle (1), and how wide that is at its start, as a share of its width at its end. */
  line: Line;
  start: number;
  /** Circles along its tail, at the places in `TAIL`, for others to keep clear of. One that springs from another has none. */
  along: Circle[];
}

const SIZES = [1, 0.86, 0.74, 0.63, 0.53, 0.44]; // radii of the scrolls, as shares of that of the largest
const SECOND = [1, 0.87, 0.75]; // the same for the second of two, as shares of that of the first
const SMALL = 0.6; // scrolls up to this size stand alone
const EYE = 0.24; // radius of the eye, as a share of that of its scroll
const RING = 0.15; // width of the gap round the eye at least, in the same way
const TAIL = [0.8, 0.65, 0.5, 0.35, 0.2, 0.07]; // where along its line a tail looks for room
const POINT = 0.5; // half the width of a tail is at most so much of the way from its tip, or that would be blunt
const LEAST = 0.17; // radius of the smallest gap that gets a bud, as a share of that of the largest scroll
const LEAF = 0.3; // the same for a leaf
const LONG = 3.2; // how far a leaf reaches to either side, as a share of the radius of its gap
const TURN = 2 * Math.PI;
const { PI, abs, atan2, cos, max, min, sin } = Math;

const apartBy = (a: number, b: number) => abs(atan2(sin(a - b), cos(a - b)));
/** How far you have to turn from one angle to another, one way (1) or the other (-1): from 0 to a full turn. */
const turned = (from: number, to: number, way: number) => ((((to - from) * way) % TURN) + TURN) % TURN;
const toward = ([x, y]: Flat, angle: number, far: number): Flat => [x + far * cos(angle), y + far * sin(angle)];
const nearest = (roots: Flat[], at: Flat) => roots.reduce((a, b) => (apart(b, at) < apart(a, at) ? b : a));

type Free = (x: number, y: number) => number;

/** How far a point is from some circles and from the edge of the field. */
const clearOf = ({ inside }: Field, circles: Circle[]): Free => {
  const flat = Float64Array.from(circles.flatMap(({ centre: [x, y], radius }) => [x, y, radius]));
  return (x, y) => {
    let free = inside(x, y);
    for (let k = 0; k < flat.length; k += 3) free = min(free, hypot(x - flat[k], y - flat[k + 1]) - flat[k + 2]);
    return free;
  };
};

/** The scrolls of the right half of a field, and what lies between them. */
export function scrolls({ size, thick, groove, buds, relief }: Foliage, field: Field): Piece[] {
  const all = swollen(placed(field, size, thick), field, thick);
  return [
    ...(buds ? between(field, all.flatMap((scroll) => [scroll, ...scroll.along]), size, groove, buds, relief) : []),
    // What springs from something lies behind it.
    ...all.flatMap((scroll, i) => [[wound(`scroll-${i}`, scroll, thick, groove, relief), bud(`eye-${i}`, scroll.centre, EYE * scroll.radius, relief)]]).reverse().flat(),
  ];
}

/** Scrolls from the largest down, in twos where there is room for that, each as near to a root as it can be. */
function placed(field: Field, size: number, thick: number): Scroll[] {
  const { inside, low, high, half, roots } = field;
  const cell = cellOf(field, 40);
  const smallest = SIZES.at(-1)! * size;
  let spots: { at: Flat; free: number; root: Flat; far: number }[] = [];
  for (let x = cell / 2; x < half; x += cell) for (let y = low + cell / 2; y < high; y += cell) {
    const free = min(inside(x, y), x);
    if (free < smallest) continue;
    const root = nearest(roots, [x, y]);
    spots.push({ at: [x, y], free, root, far: apart(root, [x, y]) });
  }
  spots.sort((a, b) => a.far - b.far);
  const all: Scroll[] = [];
  const taken: Circle[] = [];
  let clear = clearOf(field, []);
  const free: Free = (x, y) => min(clear(x, y), x);

  const put = (group: Scroll[] | undefined) => {
    if (!group) return false;
    all.push(...group);
    const more = group.flatMap((scroll) => [scroll, ...scroll.along]);
    taken.push(...more);
    clear = clearOf(field, taken);
    spots = lessened(spots, more, smallest);
    return true;
  };

  const sizes = SIZES.map((share) => share * size);
  // What stands in the middle comes first, because everything else is ranged about it.
  if (roots.some(([x]) => x < 1e-6)) sizes.some((radius) => [true, false].some((two) => put(first(spots.filter(({ at, root }) => root[0] < 1e-6 && at[0] < radius + 1.5 * cell), radius, two))));
  // A place where nothing of some size fits has no room for it later either.
  for (const radius of sizes) for (const two of radius > SMALL * size ? [true, false] : [false]) { const open = spots.slice(); while (all.length < 60 && put(first(open, radius, two))); }
  return all;

  /** The first of some places where one fits, or two. What comes before it is struck off. */
  function first(open: typeof spots, radius: number, two: boolean): Scroll[] | undefined {
    for (let spot = open[0]; spot; open.shift(), spot = open[0]) {
      const { at, free: here, root } = spot;
      // Two small ones side by side in the middle would look at you like a pair of eyes.
      if (here < radius || (radius <= SMALL * size && at[0] < 2.2 * radius)) continue;
      const found = grown(at, radius, root, two, 12);
      if (!found) continue;
      // All of it moves as near to the root as it can, and then the tail looks for its way again.
      const all = found.flatMap((scroll) => [scroll, ...scroll.along]);
      const short = ([x, y]: Flat) => all.reduce((sum, { centre: [u, v], radius }) => sum + min(0, free(u + x, v + y) - 0.99 * radius), 0);
      const by = moved([0, 0], cell / 2, (by) => { const missing = short(by); return missing < -1e-9 ? 1e3 * missing : -apart([at[0] + by[0], at[1] + by[1]], root); });
      return grown([at[0] + by[0], at[1] + by[1]], radius, root, two, 36) ?? found;
    }
  }

  /** What could grow in one place. It looks at so many directions. */
  function grown(at: Flat, radius: number, root: Flat, two: boolean, many: number): Scroll[] | undefined {
    const away = atan2(at[1] - root[1], at[0] - root[0]);
    if (!two) { const one = tailed({ centre: at, radius }, root, free, thick, many); return one && [one.scroll]; }
    let best: Scroll[] | undefined;
    let most = -Infinity;
    for (const toward2 of evenly(12).slice(1).map((t) => t * TURN)) for (const share of SECOND) {
      const next: Circle = { centre: toward(at, toward2, (1 + share) * radius), radius: share * radius };
      if (free(...next.centre) < 0.99 * next.radius) continue;
      const one = tailed({ centre: at, radius }, root, free, thick, many, next);
      const worth = one ? one.worth + 0.8 * share + 0.25 * cos(toward2 - away) : -Infinity;
      if (one && worth > most) [best, most] = [[one.scroll, sprung(next, one.scroll, thick)], worth];
      break;
    }
    return best;
  }
}

/** Places with room for something, once some circles are taken, which keep a distance. Those with less room than that are left out. */
function lessened<T extends { at: Flat; free: number }>(spots: T[], taken: Circle[], least: number, off = 0) {
  return spots.filter((spot) => {
    const [x, y] = spot.at;
    for (const { centre: [u, v], radius } of taken) {
      const free = hypot(x - u, y - v) - radius - off;
      if (free < spot.free) spot.free = free;
      if (free < least) return false;
    }
    return true;
  });
}

/** Move a point step by step to where it is worth most. */
function moved(at: Flat, step: number, worth: (at: Flat) => number): Flat {
  let most = worth(at);
  for (let s = step; s > step / 30; s /= 2) {
    for (let k = 0, still = 0; still < 8 && k < 80; k++) {
      const to = toward(at, (k * PI) / 4, s);
      const now = worth(to);
      if (now > most + 1e-9) [at, most, still] = [to, now, 0];
      else still++;
    }
  }
  return at;
}

/** Half the width of a leaf where it begins to wind. */
const broadest = (radius: number, thick: number) => radius * min(0.36 * thick, (1 - EYE) / 2);
/** Half the width of what leads there, from its start (0) to where it joins the circle (1). */
const narrowed = (t: number, start: number) => mix(start, 1, max(0, t) ** 0.7);

/** A scroll with the best tail for its place: long, back to where it grows from, and with its point close to something. If another one springs from its back, that has to lie where its body has passed. */
function tailed({ centre, radius }: Circle, root: Flat, free: Free, thick: number, many: number, next?: Circle): { scroll: Scroll; worth: number } | undefined {
  const wide = broadest(radius, thick);
  const home = atan2(root[1] - centre[1], root[0] - centre[0]);
  const on = next && atan2(next.centre[1] - centre[1], next.centre[0] - centre[0]);
  let best: Scroll | undefined;
  let most = -Infinity;
  for (const way of [1, -1]) for (const from of evenly(many).slice(1).map((t) => t * TURN)) {
    if (on !== undefined && abs(turned(from, on, way) - 0.95 * PI) > 0.4 * PI) continue;
    const foot = toward(centre, from, radius - wide);
    const back = from - (way * PI) / 2;
    for (const long of many > 20 ? [0.7, 0.95, 1.2, 1.5, 1.8] : [0.95, 1.5]) for (const bend of many > 20 ? [-1, -0.6, -0.2, 0.2, 0.6, 1] : [-0.6, 0, 0.6]) {
      const end = back - way * bend;
      const reach = long * radius;
      const tip = toward(toward(foot, back, reach / 2), end, reach / 2);
      // Up the middle, leaves wind in toward each other.
      const inward = root[0] < 1e-6 && centre[0] < 1.6 * radius && way < 0 ? 0.6 : 0;
      const roughly = 1.3 * min(long, 1.5) - 0.5 * apartBy(atan2(tip[1] - centre[1], tip[0] - centre[0]), home) - 0.08 * abs(bend) - inward;
      if (roughly <= most) continue;
      const [by, before] = [toward(foot, back, 0.4 * reach), toward(tip, end, -0.35 * reach)];
      const at = (t: number) => curve(tip, before, by, foot, t);
      const along: Circle[] = [];
      for (const t of TAIL) {
        const [x, y] = at(t);
        const half = wide * narrowed(t, 0);
        if (min(free(x, y), next ? apart([x, y], next.centre) - next.radius : Infinity) < half - 0.02 * radius) break;
        along.push({ centre: [x, y], radius: half });
      }
      if (along.length < 6) continue;
      const worth = roughly - 1.2 * clamp(free(...tip) / radius, 0, 0.3);
      if (worth > most) [best, most] = [{ centre, radius, way, from, line: lineOf(at, 0, 1), start: 0, along }, worth];
    }
  }
  return best && { scroll: best, worth: most };
}

/** Tails swell where there is room beside them. They only get broader on their way. */
function swollen(all: Scroll[], field: Field, thick: number): Scroll[] {
  const done: Scroll[] = [];
  all.forEach((scroll, i) => {
    const free = clearOf(field, [scroll, ...[...done, ...all.slice(i + 1)].flatMap((other) => [other, ...other.along])]);
    const tip = scroll.line.at(0);
    let most = broadest(scroll.radius, thick);
    const full = TAIL.map((t) => most * sin((PI / 2) * t) ** 0.6);
    const along = scroll.along.map(({ centre, radius }, k) => {
      most = max(radius, min(most, full[k], POINT * apart(centre, tip), free(...centre), centre[0]));
      return { centre, radius: most };
    });
    done.push({ ...scroll, along });
  });
  return done;
}

/** Half the width of what leads to a scroll, from its start (0) to where it begins to wind (1). */
function widthOf({ radius, along, start }: Scroll, thick: number): (t: number) => number {
  const wide = broadest(radius, thick);
  if (!along.length) return (t) => wide * narrowed(t, start);
  const line = through([[0, 0], ...along.map((circle, k) => [TAIL[k], circle.radius]).reverse(), [1, wide]], ([a], [b]) => a - b);
  return (t) => line(t)[1];
}

/** One that springs from the back of another, a little before the place where the two touch. Its foot is hidden by that. */
function sprung({ centre, radius }: Circle, { centre: [x, y], radius: other, way }: Scroll, thick: number): Scroll {
  const wide = broadest(radius, thick);
  const on = atan2(centre[1] - y, centre[0] - x);
  const [off, from] = [on - way * 0.24 * PI, on + PI + way * 0.2 * PI];
  const [foot, joint] = [toward([x, y], off, 0.72 * other), toward(centre, from, radius - wide)];
  const reach = 0.4 * apart(foot, joint);
  const [out, into] = [off + way * 0.33 * PI, from + way * 0.5 * PI];
  const line = lineOf((t) => curve(foot, toward(foot, out, reach), toward(joint, into, -reach), joint, t), 0, 1);
  return { centre, radius, way, from, line, start: 0.7, along: [] };
}

/** What fills the gaps, the largest first: leaves, and buds where there is no room for a leaf between two grooves. */
function between(field: Field, taken: Circle[], size: number, groove: number, buds: number, relief: number): Piece[] {
  const { low, high, half } = field;
  const cell = cellOf(field, 60);
  const both = (circles: Circle[]) => [...circles, ...circles.flatMap(({ centre: [x, y], radius }): Circle[] => (x && x < radius + 4 * size ? [{ centre: [-x, y], radius }] : []))];
  const circles = both(taken);
  let clear = clearOf(field, circles);
  const least = LEAST * size;
  let spots: { at: Flat; free: number }[] = [];
  for (let x = 0; x < half; x += cell) for (let y = low + cell / 2; y < high; y += cell) {
    const free = clear(x, y);
    if (free > least) spots.push({ at: [x, y], free });
  }
  const pieces: Piece[] = [];
  while (pieces.length < 80) {
    let best: (typeof spots)[number] | undefined;
    // Off the middle, it must not reach into its own mirror image.
    for (const spot of spots) if (spot.free > (best?.free ?? 0) && (spot.at[0] === 0 || spot.at[0] > spot.free)) best = spot;
    if (!best) break;
    const { at, free } = best;
    const gap = { centre: at, radius: free };
    const { piece, along } = free > max(LEAF * size, 1.5 * groove) ? leaf(`leaf-${pieces.length}`, gap, clear, groove, buds, 0.9 * relief) : { piece: bud(`bud-${pieces.length}`, at, buds * max(0.6 * free, free - groove), relief), along: [gap] };
    pieces.push(piece);
    const more = both(along);
    circles.push(...more);
    clear = clearOf(field, circles);
    spots = lessened(spots, more, least, groove / 2);
  }
  return pieces;
}

/** A leaf with a point at each end. It runs from one corner of a gap by way of its middle to another, and is as broad as there is room. */
function leaf(name: string, { centre, radius }: Circle, clear: (x: number, y: number) => number, groove: number, buds: number, relief: number) {
  const free = (at: Flat) => min(clear(...at), centre[0] ? at[0] : Infinity);
  const ends = evenly(36).slice(1).map((t) => {
    const angle = t * TURN + PI / 2;
    let far = 0.9 * radius;
    while (far < LONG * radius && free(toward(centre, angle, far)) > 0.7 * groove) far += 0.1 * radius;
    return { angle, far: min(far, LONG * radius) };
  });
  const [up, down] = [ends[35], ends[17]]; // in the middle, it stands upright
  let [foot, tip] = [down, up];
  if (centre[0]) for (const a of ends) for (const b of ends) {
    if (apartBy(a.angle, b.angle) > 0.55 * PI && a.far + b.far > foot.far + tip.far + 1e-6) [foot, tip] = sin(a.angle) * a.far < sin(b.angle) * b.far ? [a, b] : [b, a];
  }
  const [from, to] = [toward(centre, foot.angle, foot.far), toward(centre, tip.angle, tip.far)];
  const mid = foot.far / (foot.far + tip.far);
  const bend = [0, 1].map((q) => (centre[q] - (1 - mid) ** 2 * from[q] - mid ** 2 * to[q]) / (2 * mid * (1 - mid))) as Flat;
  const at = (t: number): Flat => [0, 1].map((q) => (1 - t) ** 2 * from[q] + 2 * t * (1 - t) * bend[q] + t * t * to[q]) as Flat;
  const line = lineOf(at, 0, 1);
  const rows = evenly(20).map((t) => (1 - cos(PI * t)) / 2);
  let wide = rows.map((t) => max(0, min(free(at(t)) - groove / 2, buds * (radius - groove / 2) * sin((PI / 2) * (t < mid ? t / mid : (1 - t) / (1 - mid))) ** 0.8)));
  // Smooth, without touching anything: as narrow as the narrowest place near by, then evened out.
  const near = (k: number, by: number) => wide[clamp(k + by, 0, 20)];
  wide = wide.map((_, k) => min(near(k, -1), near(k, 0), near(k, 1)));
  for (let n = 0; n < 3; n++) wide = wide.map((w, k) => (k % 20 ? (near(k, -1) + 2 * w + near(k, 1)) / 4 : 0));
  const width = (t: number) => { const k = clamp(rows.findIndex((row) => row >= t), 1, 20); return mix(wide[k - 1], wide[k], clamp((t - rows[k - 1]) / (rows[k] - rows[k - 1]))); };
  // Where an end is no more than a whisker, it is cut off, and what is left gets a new point.
  const counts = (w: number) => w > 0.12 * max(...wide);
  const [first, last] = [rows[max(0, wide.findIndex(counts) - 1)], rows[min(20, wide.findLastIndex(counts) + 1)]];
  const pointed = (t: number) => { const [w, most] = [width(t), 0.7 * (foot.far + tip.far) * min(t - first, last - t)]; return w > 0 && most > 0 ? (w ** -3 + most ** -3) ** (-1 / 3) : 0; };
  return {
    piece: {
      name, rows,
      at: (a, t) => { const u = mix(first, last, t); return beside(line, u, a * pointed(u)); },
      relief: (a, t) => relief * (1 - 0.5 * abs(a)) * mix(0.4, 1, sin(PI * t) ** 0.7),
      root: 0,
    } satisfies Piece as Piece,
    along: rows.flatMap((t, k): Circle[] => (k % 2 || !k || k === 20 ? [] : [{ centre: at(t), radius: wide[k] + groove / 2 }])),
  };
}

/** A scroll: what leads to it, then a broad band that winds round the eye and ends in it. */
function wound(name: string, scroll: Scroll, thick: number, groove: number, relief: number): Piece {
  const { centre, radius, way, from, line, start } = scroll;
  const [wide, width] = [broadest(radius, thick), widthOf(scroll, thick)];
  const [edge, hub] = [groove / 2, EYE * radius + max(0.85 * groove, RING * radius)];
  const joins = 0.3;
  return {
    name,
    rows: [...evenly(9).map((t) => t * joins), ...evenly(Math.ceil(26 + 50 * radius)).slice(1).map((t) => mix(joins, 1, t))],
    at(a, t) {
      if (t <= joins) { const u = t / joins; return beside(line, u, outward(a) * max(0, width(u) - edge * (start ? 1 : smooth(0, 0.3, u)))); }
      const s = (t - joins) / (1 - joins);
      // At first a groove parts it from the eye, and then it runs into that.
      const inner = mix(mix(max(hub, radius - 2 * wide + edge), hub, smooth(0, 0.35, s)), 0.5 * EYE * radius, smooth(0.5, 0.8, s));
      const outer = max(inner, mix(radius - edge, 0.9 * EYE * radius, smooth(0.6, 1, s) ** 1.2));
      return toward(centre, from + way * (TURN - 0.2) * s, mix(inner, outer, (1 + way * outward(a)) / 2));
    },
    // Its start dives under what it touches.
    relief: (a, t) => relief * mix(0.45, 1, smooth(0, 0.9 * joins, t)) * (abs(a) < 0.95 ? 1 : 0.5),
    root: 0,
  };
}

/** Something round, like a button. */
const bud = (name: string, [x, y]: Flat, radius: number, relief: number): Piece => ({
  name,
  rows: evenly(8).map((t) => (1 - cos(PI * t)) / 2),
  at: (a, t) => { const up = 2 * t - 1; return [x + a * radius * dome(up), y + radius * up]; },
  relief: (a, t) => { const up = 2 * t - 1; return relief * (0.5 + 0.7 * dome(hypot(up, a * dome(up)))); },
});
