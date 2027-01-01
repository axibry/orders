// Foliage that fills a field of any shape, as in the Alhambra. Broad leaves wind into curls. Mostly two of them spring from one point
// and wind away from each other, and a stem runs from there back to another pair, or to the edge of the field. The largest curls that
// fit are placed first, as near to where stems begin as they can be. Small leaves fill the gaps.
import { beside, curve, dome, evenly, lineOf, mirrored, type Flat, type Line, type Piece } from './flat.ts';
import { clamp, mix, smooth } from './math.ts';
import type { Foliage } from './preset.ts';

const { PI, abs, acos, atan2, ceil, cos, floor, max, min, sign, sin, sqrt } = Math;
const hypot = (x: number, y: number) => sqrt(x * x + y * y); // many times faster than the one in Math

/** A field laid out flat. It is alike on both sides of x = 0, and so is what fills it. */
export interface Field {
  /** How far a point lies inside its edge. Below 0 it lies outside. */
  inside(x: number, y: number): number;
  /** It lies between these heights, and reaches so far to each side. */
  low: number;
  high: number;
  half: number;
  /** Where stems spring from its edge, on the right side or in the middle. */
  roots: Flat[];
}

/** How far a point lies inside any of some closed outlines that do not overlap. Below 0 it lies outside all of them. */
export function within(outlines: Flat[][]) {
  // This runs for thousands of points, so each side is laid down as plain numbers: where it begins, how far it goes, and 1 over the square of its length.
  const shapes = outlines.map((outline) => {
    const sides = Float64Array.from(outline.flatMap(([x, y], i) => {
      const [u, v] = outline.at(i - 1)!;
      return [u, v, x - u, y - v, 1 / ((x - u) ** 2 + (y - v) ** 2 || 1)];
    }));
    const [xs, ys] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
    return { sides, x0: min(...xs), x1: max(...xs), y0: min(...ys), y1: max(...ys) };
  });
  return (x: number, y: number) => {
    let nearest = Infinity;
    let inside = false;
    for (const { sides, x0, x1, y0, y1 } of shapes) {
      const beyond = max(x0 - x, x - x1, 0), above = max(y0 - y, y - y1, 0);
      if (beyond * beyond + above * above >= nearest) continue;
      for (let k = 0; k < sides.length; k += 5) {
        const px = x - sides[k], py = y - sides[k + 1], dx = sides[k + 2], dy = sides[k + 3];
        const t = (px * dx + py * dy) * sides[k + 4];
        const s = t < 0 ? 0 : t > 1 ? 1 : t;
        const u = px - s * dx, v = py - s * dy;
        const far = u * u + v * v;
        if (far < nearest) nearest = far;
        if (py < 0 !== py < dy && px < (py * dx) / dy) inside = !inside;
      }
    }
    return inside ? sqrt(nearest) : -sqrt(nearest);
  };
}

/** The size of the cells in which a field is searched: so many across its shorter side, or fewer if the other is very long. */
const cellOf = ({ low, high, half }: Field, across: number) => max(min(half, high - low), max(half, high - low) / 30) / across;

/** The same field, but how far inside a point lies is read from a table, because it will be asked for many times. */
function tabled(field: Field): Field {
  const { inside, low, high, half, roots } = field;
  const cell = cellOf(field, 40);
  const [across, up] = [ceil(half / cell) + 1, ceil((high - low) / cell) + 1];
  const table = Float64Array.from({ length: (across + 1) * (up + 1) }, (_, k) => inside((k % (across + 1)) * cell, low + floor(k / (across + 1)) * cell));
  return {
    low, high, half, roots,
    inside(x, y) {
      const [u, v] = [clamp(abs(x) / cell, 0, across - 1e-6), clamp((y - low) / cell, 0, up - 1e-6)];
      const [i, j] = [floor(u), floor(v)];
      const k = j * (across + 1) + i;
      // Beyond the table it only gets further out.
      const beyond = max(0, abs(x) - half, low - y, y - high);
      return mix(mix(table[k], table[k + 1], u - i), mix(table[k + across + 1], table[k + across + 2], u - i), v - j) - beyond;
    },
  };
}

export interface Circle {
  centre: Flat;
  radius: number;
}

/** A leaf that winds into a curl. */
export interface Curl extends Circle {
  /** 1 if it winds clockwise as it goes in, -1 if the other way. */
  way: number;
  /** Its middle line, from its tip (0) by way of the edge of its circle (`ENTERS`) into its eye (1). */
  line: Line;
  /** Half its width along that. */
  half(t: number): number;
}

/** One curl, or two that spring from the same point, and the stem that leads there from something before them. */
interface Sprig {
  curls: Curl[];
  stem?: Line;
  /** Where the two part, and which way something would go on from there. */
  notch?: Pick<Start, 'from' | 'way'>;
  /** How many others lie between it and where the stems begin. */
  far: number;
}

/** Where a curl begins to wind, on the way from its tip to its eye. */
export const ENTERS = 0.3;
const HUB = 0.12; // radius of its middle line at the eye, as a share of that at the edge
const LEAST = 0.4; // radius of the smallest curls, as a share of that of the largest
const FINEST = 0.2; // the same for the gaps that get a leaf
const SHORT = 0.45; // how far a spray begins to spread before the middle of its circle, as a share of the radius
const SLIGHTEST = 0.02; // radius of the smallest curl that a fern can have
const NEAR = 0.3; // how far apart two circles may be that make a pair, as a share of the smaller one
const REACH = 5; // how long a leaf in a gap can be, as a share of the radius of the gap. Gaps that are further from any curl or stem stay empty

const angleOf = ([x, y]: Flat, [u, v]: Flat) => atan2(y - v, x - u);
const apart = ([x, y]: Flat, [u, v]: Flat) => hypot(x - u, y - v);
const wayOf = ({ right }: Line, t: number): Flat => { const [u, v] = right(t); return [-v, u]; };

/** What fills a field: pieces from back to front, in lobes that read as one thing each. */
export function arabesque(look: Foliage, given: Field): (Piece & { lobe: number })[] {
  const { size, buds } = look;
  if (min(given.half, (given.high - given.low) / 2) < FINEST * size) return []; // no room for anything
  const field = tabled(given);
  const circles = packed(field, size);
  const gaps = buds ? gapsIn(field, circles, size) : [];
  const right = (look.spray ? sprays : curls)(look, field, circles, gaps.filter(({ centre }) => centre[0]));
  const middle = gaps.filter(({ centre }) => !centre[0]).map((gap, i) => bud(`bud-${i}`, gap, field, circles, look));
  // A stem that runs up the middle is its own mirror image.
  const both = right.flatMap((piece) => (piece.rows.every((t) => abs(piece.at(0, t)[0]) < 1e-9) ? [piece] : [piece, { ...mirrored(piece), name: `${piece.name}-left` }]));
  return [...both, ...middle].map((piece, lobe) => ({ ...piece, lobe }));
}

/** Leaves that wind into curls, one in each circle, and small ones in the gaps. */
function curls({ size, turns, thick, buds, relief }: Foliage, field: Field, circles: Circle[], gaps: Circle[]): Piece[] {
  const sprigs = grown(circles, field, turns, thick);
  const edges = edgesOf(sprigs.flatMap(({ curls }) => curls));
  // What springs from something lies behind it.
  const back = sprigs.map((sprig, i) => ({ ...sprig, i })).sort((a, b) => b.far - a.far);
  return [
    ...back.flatMap(({ stem, i }) => (stem ? [stemOf(`stem-${i}`, stem, 0.16 * size, 0.6 * relief)] : [])).reverse(),
    ...(edges.length ? gaps.flatMap((gap, i) => small(`leaf-${i}`, gap, edges, buds, 0.8 * relief) ?? []) : []),
    ...back.flatMap(({ curls, i }) => curls.flatMap((curl, k) => [band(`curl-${i}-${k}`, curl, turns, relief), eye(`eye-${i}-${k}`, curl, thick, relief)])),
  ];
}

/** Sprays of pointed leaves on stalks, like ivy, one in each circle. Their stems branch off each other. */
function sprays({ size, spray, buds, relief }: Foliage, field: Field, circles: Circle[], gaps: Circle[]): Piece[] {
  const stems: Line[] = [];
  const branches = new Set<Line>(); // of other stems
  const begins = beginsOf(field);
  const pieces: Piece[] = [];
  for (const [i, { centre, radius }] of circles.entries()) {
    let best: { line: Line; way: number; begin?: Start } | undefined;
    let least = Infinity;
    const starts = [...begins, ...stems.flatMap((line) => [0.4, 0.7].map((t): Start => ({ from: line.at(t), way: wayOf(line, t), far: 0 })))];
    for (const begin of starts) for (const way of evenly(24).slice(1).map((t) => 2 * PI * t)) {
      // The leaves spread from a point short of the middle, so that they fill the circle.
      const { from } = begin;
      const node: Flat = [centre[0] - SHORT * radius * cos(way), centre[1] - SHORT * radius * sin(way)];
      const [long, chord, leaves] = [apart(from, node), angleOf(node, from), atan2(begin.way[1], begin.way[0])];
      let cost = long / radius + 1.2 * (between(leaves, chord) + between(chord, way));
      if (cost >= least) continue;
      const reach = 0.4 * long;
      const line = lineOf((t) => curve(from, [from[0] + reach * begin.way[0], from[1] + reach * begin.way[1]], [node[0] - reach * cos(way), node[1] - reach * sin(way)], node, t), 0, 1);
      for (const at of [0.2, 0.4, 0.6, 0.8].map((t) => line.at(t))) {
        if (field.inside(...at) < 0) cost += 4;
        for (const other of circles) if (other.centre !== centre) cost += 2 * max(0, 0.9 - apart(at, other.centre) / other.radius);
      }
      if (cost < least) [best, least] = [{ line, way, begin }, cost];
    }
    const { line, way, begin } = best ?? { line: lineOf((t) => [centre[0], centre[1] - radius * mix(1, SHORT, t)], 0, 1), way: PI / 2 };
    if (begin && begins.includes(begin)) begins.splice(begins.indexOf(begin), 1);
    else if (begin) branches.add(line);
    stems.push(line);
    const node = line.at(1);
    const step = spray > 1 ? min(1.25, 3.6 / (spray - 1)) : 1.25;
    for (let k = 0; k < spray; k++) {
      const off = (k - (spray - 1) / 2) * step;
      const long = 0.97 * radius * (SHORT * cos(off) + sqrt(1 - (SHORT * sin(off)) ** 2));
      const [x, y] = [long * cos(way + off), long * sin(way + off)];
      pieces.push(ivy(`spray-${i}-${k}`, lineOf((t) => [node[0] + t * x, node[1] + t * y], 0, 1), 0.2, min(0.29 * long, 0.5 * step * 0.5 * long), relief));
    }
    pieces.push(eye(`knot-${i}`, { line: lineOf(() => node, 0, 1), radius }, 0.7, relief));
  }
  // The gaps get a leaf each, on a stalk that branches off the nearest stem.
  const along = stems.flatMap((line) => evenly(12).slice(2, 11).map((t): Start => ({ from: line.at(t), way: wayOf(line, t), far: 0 })));
  for (const [i, { centre, radius }] of gaps.entries()) {
    if (!along.length) break;
    const { from, way } = along.reduce((a, b) => (apart(b.from, centre) < apart(a.from, centre) ? b : a));
    const straight = angleOf(centre, from);
    const tip: Flat = [centre[0] + 0.95 * radius * cos(straight), centre[1] + 0.95 * radius * sin(straight)];
    const long = apart(from, tip);
    if (long > REACH * radius) continue;
    const reach = 0.35 * long;
    const line = lineOf((t) => curve(from, [from[0] + reach * way[0], from[1] + reach * way[1]], [tip[0] - reach * cos(straight), tip[1] - reach * sin(straight)], tip, t), 0, 1);
    pieces.unshift(ivy(`leaf-${i}`, line, clamp(1 - (1.9 * radius) / long, 0.15, 0.75), 0.55 * buds * radius, 0.9 * relief));
  }
  // What branches off something lies behind it.
  return [...stems.map((line, i) => stemOf(`stem-${i}`, line, 0.16 * size, 0.6 * relief, branches.has(line) ? 0.7 : 1)).reverse(), ...pieces];
}

/**
 * For fields that have no room for more: two leaves that spring side by side from the foot and wind in toward each other at the top, like
 * young ferns. Where there is room below as well, each also winds out at its foot, so that it makes an S, like the feathers in the niches of
 * the Alhambra.
 */
export function ferns({ size, turns, thick, buds, relief }: Foliage, given: Field): (Piece & { lobe: number })[] {
  if (min(given.half, given.high - given.low) < SLIGHTEST) return [];
  const field = tabled(given);
  const { inside, low, high, half, roots: [[, foot]] } = field;
  const cell = cellOf(field, 40);
  /** The largest circle with its middle between two heights. Where several places have as much room, the one nearest to the height `to` is best. */
  const largest = (from: number, until: number, most: number, to: number) => {
    let best: Circle = { centre: [0, 0], radius: 0 };
    for (let x = cell; x < half; x += cell) for (let y = from + cell; y < until; y += cell) {
      const radius = min(most, inside(x, y), 0.96 * x);
      if (radius > best.radius + 1e-3 || (radius > best.radius - 1e-3 && abs(y - to) < abs(best.centre[1] - to))) best = { centre: [x, y], radius };
    }
    return best;
  };
  const head = largest(low, high, size, high);
  if (head.radius < SLIGHTEST) return [];
  const heel = largest(low, head.centre[1] - 2.3 * head.radius, 0.85 * head.radius, low);
  const curls: Curl[] = [];
  const gaps: Circle[] = [];
  if (heel.radius > 0.6 * head.radius) {
    // Both spring from one point between them and set out in opposite directions.
    const t = heel.radius / (heel.radius + head.radius);
    const from: Flat = [mix(heel.centre[0], head.centre[0], t), mix(heel.centre[1], head.centre[1], t)];
    for (const circle of [heel, head]) {
      const start = angleOf(from, circle.centre) + acos(clamp(circle.radius / apart(from, circle.centre)));
      curls.push(curled(circle, from, [-sin(start), cos(start)], start, -1, turns, thick, 0.45));
    }
  } else {
    // The stem starts upright. Of the ways it can go from there to the head, take the one with most room, if possible the straightest.
    const from: Flat = [0.2 * head.radius, foot];
    const straight = angleOf(from, head.centre) + acos(clamp(head.radius / apart(from, head.centre)));
    const ways = evenly(16).map((t) => {
      const start = mix(-0.75 * PI, 0.1, t);
      const curl = curled(head, from, [0, 1], start, -1, turns, thick);
      const room = min(...evenly(10).slice(2).map((t) => inside(...curl.line.at(t * ENTERS)) - curl.half(t * ENTERS)));
      return { curl, worth: min(room, 0.1 * head.radius) - 0.05 * head.radius * abs(start - straight) };
    });
    const { curl } = ways.reduce((a, b) => (b.worth > a.worth ? b : a));
    curls.push(curl);
    const taken = [head, ...evenly(12).map((t): Circle => ({ centre: curl.line.at(t * ENTERS), radius: curl.half(t * ENTERS) }))];
    if (buds) gaps.push(...gapsIn(field, taken, head.radius).filter(({ centre: [x], radius }) => x && radius > 0.3 * head.radius && radius < 0.7 * head.radius).slice(0, 1));
  }
  const right = [
    ...gaps.flatMap((gap, i) => small(`leaf-${i}`, gap, edgesOf(curls), buds, 0.8 * relief) ?? []),
    ...curls.flatMap((curl, i) => [band(`curl-${i}`, curl, turns, relief), eye(`eye-${i}`, curl, thick, relief)]),
  ];
  return right.flatMap((piece) => [piece, { ...mirrored(piece), name: `${piece.name}-left` }]).map((piece, lobe) => ({ ...piece, lobe }));
}

/** Circles that fill the right half of a field, from the largest down, each as near to a root as it can be. */
function packed(field: Field, size: number) {
  const { inside, low, high, half, roots } = field;
  const cell = cellOf(field, 40);
  const spots: { at: Flat; free: number }[] = [];
  for (let x = cell; x < half; x += cell) for (let y = low + cell; y < high; y += cell) {
    const free = min(inside(x, y), x);
    if (free > LEAST * size) spots.push({ at: [x, y], free });
  }
  const near = (at: Flat) => min(...roots.map((root) => apart(at, root)));
  return filled(spots, LEAST * size, (roomy) => roomy.reduce((a, b) => (near(b.at) < near(a.at) ? b : a)), size, 1);
}

/** What is left between the circles: the largest spots first, some of them in the middle. */
function gapsIn(field: Field, circles: Circle[], size: number) {
  const { inside, low, high, half } = field;
  const cell = cellOf(field, 60);
  const spots: { at: Flat; free: number }[] = [];
  for (let x = 0; x < half; x += cell) for (let y = low + cell / 2; y < high; y += cell) {
    let free = inside(x, y);
    for (const { centre, radius } of circles) {
      if (free <= FINEST * size) break;
      free = min(free, hypot(x - centre[0], y - centre[1]) - radius);
    }
    if (free > FINEST * size && (x === 0 || x > free)) spots.push({ at: [x, y], free });
  }
  return filled(spots, FINEST * size, undefined, Infinity, 1.5);
}

/** Circles at the spots with most room, one after another, no larger than `size`. Where several have room enough for that, `pick` chooses. */
function filled(spots: { at: Flat; free: number }[], least: number, pick: ((roomy: typeof spots) => (typeof spots)[number]) | undefined, size: number, away: number) {
  const circles: Circle[] = [];
  while (circles.length < 60 && spots.length) {
    const roomy = pick ? spots.filter(({ free }) => free >= size) : [];
    const best = roomy.length ? pick!(roomy) : spots.reduce((a, b) => (b.free > a.free ? b : a));
    const radius = min(size, best.free);
    if (radius < least) break;
    circles.push({ centre: best.at, radius });
    for (const spot of spots) spot.free = min(spot.free, apart(spot.at, best.at) - away * radius);
  }
  return circles;
}

/** Which circles make a pair: those that touch their own mirror image in the middle, then the closest of the others. Each is listed once. */
function paired(circles: Circle[]): { of: Circle[]; foot: Flat; across?: Flat }[] {
  const left = new Set(circles);
  const pairs: { of: Circle[]; foot: Flat; across?: Flat }[] = [];
  for (const circle of circles) {
    if (circle.centre[0] > (1 + NEAR / 2) * circle.radius) continue;
    pairs.push({ of: [circle], foot: [0, circle.centre[1]], across: [1, 0] });
    left.delete(circle);
  }
  const close = [...left].flatMap((a, i) => [...left].slice(i + 1).map((b) => ({ a, b, gap: (apart(a.centre, b.centre) - a.radius - b.radius) / min(a.radius, b.radius) })))
    .filter(({ a, b, gap }) => gap < NEAR && min(a.radius, b.radius) > 0.6 * max(a.radius, b.radius))
    .sort((a, b) => a.gap - b.gap);
  for (const { a, b } of close) {
    if (!left.has(a) || !left.has(b)) continue;
    left.delete(a);
    left.delete(b);
    const far = apart(a.centre, b.centre);
    const t = (a.radius + (far - a.radius - b.radius) / 2) / far;
    pairs.push({ of: [a, b], foot: [mix(a.centre[0], b.centre[0], t), mix(a.centre[1], b.centre[1], t)], across: [(b.centre[0] - a.centre[0]) / far, (b.centre[1] - a.centre[1]) / far] });
  }
  for (const circle of left) pairs.push({ of: [circle], foot: circle.centre });
  return pairs.sort((a, b) => circles.indexOf(a.of[0]) - circles.indexOf(b.of[0]));
}

/** Radius of the middle line of a curl, from the edge of its circle (0) to its eye (1), as a share of that at the edge. */
const spiral = (s: number) => HUB + (1 - HUB) * max(0, 1 - s) ** 1.1;
/** Half the width of its band there, as a share of the radius of the circle. It leaves a gap to its next turn. */
const breadth = (s: number, turns: number, thick: number) => 0.5 * thick * min(0.72, max(0.16, spiral(s) - spiral(s + 1 / turns)));

/**
 * A curl in a circle whose line comes from somewhere, sets out along `heading`, and winds in from the point of the circle at the angle `start`.
 * `stem` is how thick it begins if it comes from far away, as a share of its thickest place.
 */
export function curled({ centre, radius }: Circle, from: Flat, [u, v]: Flat, start: number, way: number, turns: number, thick: number, stem = 0.15): Curl {
  const outer = radius * (1 - breadth(0, turns, thick)); // so that the edge of its band touches the circle
  const wound = (s: number): Flat => {
    const [r, angle] = [outer * spiral(s), start - way * 2 * PI * turns * s];
    return [centre[0] + r * cos(angle), centre[1] + r * sin(angle)];
  };
  const [to, next] = [wound(0), wound(1e-3)];
  const [reach, step] = [0.45 * apart(from, to), apart(to, next)];
  const back: Flat = [to[0] - (reach * (next[0] - to[0])) / step, to[1] - (reach * (next[1] - to[1])) / step];
  const tail = (t: number) => curve(from, [from[0] + reach * u, from[1] + reach * v], back, to, t);
  const long = max(1, apart(from, to) / (1.6 * radius));
  return {
    centre,
    radius,
    way,
    line: lineOf((t) => (t < ENTERS ? tail(t / ENTERS) : wound((t - ENTERS) / (1 - ENTERS))), 0, 1),
    // It starts as a point, or as a stem if it comes from far away, is broadest where it begins to wind, and narrows toward the eye.
    half: (t) => radius * breadth(max(0, (t - ENTERS) / (1 - ENTERS)), turns, thick) * max(long > 1 ? stem : 0, smooth(-0.15, 0.95, 1 - (1 - t / ENTERS) * long)),
  };
}

/** Sprigs in the circles. Each springs from one before it, or from a root, by the shortest way that bends little and stays in the field. */
function grown(circles: Circle[], field: Field, turns: number, thick: number): Sprig[] {
  const { inside } = field;
  const sprigs: Sprig[] = [];
  const edges: Edge[][] = [];
  const begins = beginsOf(field);
  const waiting = paired(circles);
  for (const { of, foot, across } of waiting) {
    const radius = min(...of.map(({ radius }) => radius));
    // It can peel off any curl, or come out between the two of a pair.
    const starts = [...begins, ...sprigs.flatMap(({ curls, notch, far }, i): Start[] => [
      ...curls.map((curl) => ({ ...peeled(edges[i].filter(({ of }) => of === curl), foot, 1.2 * radius), far: far + 1 })),
      ...(notch ? [{ ...notch, far: far + 1 }] : []),
    ])];
    let best: Sprig | undefined;
    let begin: Start | undefined;
    let least = Infinity;
    /** Keep it if it costs less than the best so far. Its way has to stay in the field. */
    const offer = (sprig: Sprig, cost: number, way: (t: number) => Flat, start?: Start) => {
      if (cost < least - 1e-6 && [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].every((t) => inside(...way(t)) > 0.1 * radius)) [best, least, begin] = [sprig, cost, start];
    };
    if (across) {
      // Both set out square to the line between them, one way or the other.
      for (const side of [1, -1]) {
        const on: Flat = [-side * across[1], side * across[0]];
        const tip: Flat = [foot[0] - 0.8 * radius * on[0], foot[1] - 0.8 * radius * on[1]];
        const curls = of.map((circle) => {
          const [x, y] = [circle.centre[0] - foot[0], circle.centre[1] - foot[1]];
          return curled(circle, tip, on, angleOf(foot, circle.centre), on[0] * y - on[1] * x > 0 ? -1 : 1, turns, thick);
        });
        const notch = { from: foot, way: on };
        for (const start of starts) {
          const { from, way, far } = start;
          const [long, chord] = [apart(from, tip), angleOf(tip, from)];
          const reach = 0.4 * long;
          // The stem goes on up to where the two part, hidden behind them.
          const stem = lineOf((t) => curve(from, [from[0] + reach * way[0], from[1] + reach * way[1]], [tip[0] - reach * on[0], tip[1] - reach * on[1]], foot, t), 0, 1);
          offer({ curls, notch, far, stem }, long / radius + 1.5 * (between(atan2(way[1], way[0]), chord) + between(chord, atan2(on[1], on[0]))), stem.at, start);
        }
        // Without a stem, they only need room for their tip.
        offer({ curls, notch, far: 0 }, 1e3 - inside(...tip), () => foot);
      }
    } else {
      const [{ centre }] = of;
      const outer = radius * (1 - breadth(0, turns, thick));
      for (const start of starts) {
        const { from, way, far } = start;
        const [x, y] = [centre[0] - from[0], centre[1] - from[1]];
        const turning = way[0] * y - way[1] * x > 0 ? -1 : 1;
        // It touches the circle where a straight line from there would.
        const curl = curled(of[0], from, way, angleOf(from, centre) - turning * acos(clamp(outer / hypot(x, y))), turning, turns, thick);
        offer({ curls: [curl], far }, apart(from, centre) / radius + between(atan2(way[1], way[0]), atan2(y, x)), (t) => curl.line.at(t * ENTERS), start);
      }
      // A leaf of its own has its tip where there is most room.
      for (const angle of evenly(12).map((t) => 2 * PI * t)) for (const turning of [1, -1]) {
        const on: Flat = [turning * sin(angle), -turning * cos(angle)];
        const tip: Flat = [centre[0] + outer * cos(angle) - 1.5 * radius * on[0], centre[1] + outer * sin(angle) - 1.5 * radius * on[1]];
        const free = min(inside(...tip), tip[0], ...circles.map((other) => (other === of[0] ? Infinity : apart(tip, other.centre) - other.radius)));
        offer({ curls: [curled(of[0], tip, on, angle, turning, turns, thick)], far: 0 }, 1e3 - free, () => centre);
      }
    }
    if (!best) {
      // Something that does not belong to the field lies between the two, so each grows by itself.
      waiting.push(...of.map((circle) => ({ of: [circle], foot: circle.centre })));
      continue;
    }
    sprigs.push(best);
    edges.push(edgesOf(best.curls));
    if (begin && begins.includes(begin)) begins.splice(begins.indexOf(begin), 1);
  }
  return sprigs;
}

/** Where a stem can begin, and which way it runs there. */
interface Start {
  from: Flat;
  way: Flat;
  far: number;
}

/** From each root, one thing grows straight into the field. */
const beginsOf = ({ roots, inside }: Field) =>
  roots.map((from): Start => {
    const step = 0.02;
    const [x, y] = [inside(from[0] + step, from[1]) - inside(from[0] - step, from[1]), inside(from[0], from[1] + step) - inside(from[0], from[1] - step)];
    const long = hypot(x, y);
    return { from, way: long > 1e-6 ? [x / long, y / long] : [0, 1], far: 0 };
  });

/** The angle between two ways, from 0 to a half turn. */
const between = (a: number, b: number) => abs(atan2(sin(a - b), cos(a - b)));

/** A point on the outer edge of a curl, and the way the curl runs there. */
interface Edge {
  at: Flat;
  way: Flat;
  /** On which side of that the outside of the curl lies: 1 if to the left. */
  side: number;
  /** How far it is from the tip of the curl, along that edge. */
  along: number;
  of: Curl;
}

const edgesOf = (curls: Curl[]): Edge[] =>
  curls.flatMap((of) => {
    const { line, way, half } = of;
    let along = 0;
    let last: Flat | undefined;
    return evenly(60).map((i): Edge => {
      const t = 0.8 * i;
      const at = beside(line, t, -0.85 * way * half(t));
      along += last ? apart(at, last) : 0;
      last = at;
      return { at, way: wayOf(line, t), side: way, along, of };
    });
  });

/** Where something leaves a curl so as to reach a place: some way before the point of any curl that is nearest to that. */
function peeled(edges: Edge[], to: Flat, before: number) {
  const nearest = edges.reduce((a, b) => (apart(b.at, to) < apart(a.at, to) ? b : a));
  const start = edges.findLast(({ of, along }) => of === nearest.of && along <= max(0.02, nearest.along - before)) ?? nearest;
  return { from: start.at, way: start.way, side: start.side };
}

/** Sets the columns of a mesh closer together toward its edges. */
const outward = (a: number) => sign(a) * (1 - (1 - abs(a)) ** 2.7);

/** The band of a curl. It is flat, with edges that slope down. Large ones need a `finer` mesh. */
export const band = (name: string, { line, half }: Pick<Curl, 'line' | 'half'>, turns: number, relief: number, finer = 1): Piece => ({
  name,
  rows: [...evenly(10 * finer).map((t) => t * ENTERS), ...evenly(ceil(24 * turns * finer)).slice(1).map((t) => mix(ENTERS, 1, t))],
  at: (a, t) => beside(line, t, outward(a) * half(t)),
  relief: (a, t) => relief * mix(0.5, 1, smooth(0, 0.8 * ENTERS, t)) * (abs(a) < 0.95 ? 1 : 0.5),
});

export function eye(name: string, { line, radius }: Pick<Curl, 'line' | 'radius'>, thick: number, relief: number): Piece {
  const [[x, y], r] = [line.at(1), radius * max(0.13, 0.17 * thick)];
  return {
    name,
    rows: evenly(8).map((t) => (1 - cos(PI * t)) / 2),
    at: (a, t) => { const up = 2 * t - 1; return [x + a * r * dome(up), y + r * up]; },
    relief: (a, t) => { const up = 2 * t - 1; return relief * (0.5 + 0.7 * sqrt(max(0, 1 - up * up - (a * dome(up)) ** 2))); },
  };
}

/** A stem. It gets a little narrower on its way. If it has a narrow `foot`, that does not stick out from the stem that it branches off. */
const stemOf = (name: string, line: Line, wide: number, relief: number, foot = 1): Piece => ({
  name,
  rows: evenly(14),
  at: (a, t) => beside(line, t, a * mix(0.5, 0.35, t) * wide * mix(foot, 1, smooth(0, 0.2, t))),
  relief: (a) => relief * (0.3 + 0.7 * dome(a)),
});

/** A leaf along a line, pointed at both ends. */
const blade = (name: string, line: Line, wide: number, relief: number): Piece => ({
  name,
  rows: evenly(10),
  at: (a, t) => beside(line, t, a * wide * sin(PI * t ** 0.8) ** 0.85),
  relief: (a, t) => relief * mix(0.3, 1, smooth(0, 0.4, t)) * (1 - 0.6 * abs(a)),
});

/** A pointed leaf with a round foot, on a stalk that takes up some `share` of the line. */
function ivy(name: string, line: Line, share: number, wide: number, relief: number): Piece {
  const [round, thin] = [0.32, 0.12 * wide];
  const shape = (u: number) => (u < round ? sqrt(1 - (1 - u / round) ** 2) : ((1 - u) / (1 - round)) ** 1.25 * (1 + (1.1 * (u - round)) / (1 - round)));
  return {
    name,
    rows: [...(share ? [0] : []), ...evenly(8).map((t) => mix(share, mix(share, 1, round), 1 - sqrt(1 - t * t))), ...evenly(10).slice(1).map((t) => mix(mix(share, 1, round), 1, t))],
    at: (a, t) => beside(line, t, a * (t <= share ? thin : max(thin * (1 - t), wide * shape((t - share) / (1 - share))))),
    relief: (a, t) => relief * (t <= share ? 0.5 : 1 - 0.55 * abs(a)),
  };
}

/** A small leaf that peels off the nearest curl and bends into a gap, if that is near enough. */
function small(name: string, { centre, radius }: Circle, edges: Edge[], share: number, relief: number): Piece | undefined {
  const { from, way, side } = peeled(edges, centre, 0.7 * radius);
  // Its tip lies at the far side of the gap, and a little further on along the curl.
  const straight = angleOf(centre, from);
  const heading = atan2(way[1], way[0]);
  const bend = side * min(0.7, abs(heading - straight));
  const tip: Flat = [centre[0] + 0.95 * radius * cos(straight - bend), centre[1] + 0.95 * radius * sin(straight - bend)];
  const long = apart(from, tip);
  if (long > REACH * radius) return;
  const reach = 0.45 * long;
  return blade(name, lineOf((t) => curve(from, [from[0] + reach * way[0], from[1] + reach * way[1]], [tip[0] - 0.7 * reach * cos(straight), tip[1] - 0.7 * reach * sin(straight)], tip, t), 0, 1), 0.7 * share * radius, relief);
}

/** A bud in the middle, which points to where there is most room. */
function bud(name: string, { centre: [x, y], radius }: Circle, field: Field, circles: Circle[], { buds, spray, relief }: Foliage): Piece {
  const free = (y: number) => min(field.inside(x, y), ...circles.map(({ centre, radius }) => apart([x, y], centre) - radius));
  const way = free(y + 1.3 * radius) >= free(y - 1.3 * radius) - 1e-6 ? 1 : -1;
  const wide = 0.8 * buds * radius;
  if (spray) return ivy(name, lineOf((t) => [0, y + way * radius * mix(-0.95, 1.2, t)], 0, 1), 0, wide, relief);
  return {
    name,
    rows: evenly(12),
    at: (a, t) => [way * a * wide * sin(PI * t ** 0.7) ** 0.8, y + way * radius * mix(-1.05, 1.35, t)],
    relief: (a) => relief * (1 - 0.6 * abs(a)),
  };
}
