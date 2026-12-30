// Hair as sculptors cut it: locks side by side, and each winds up into a curl. A lock is one flat band. In its curl, each turn
// stands a little higher than the one around it, like a snail's shell, so that the ink finds a line between them.
import { curve, dome, evenly, type Flat, type Line, type Piece } from './flat.ts';
import { mix, smooth } from './math.ts';

const { PI, atan2, cos, floor, hypot, max, min, round, sin } = Math;

const TURNS = 2.1; // of a curl
export const WIDE = 1.76; // width of a curl, as a multiple of its first radius: it is smaller on the other side, half a turn further in
const STEM = 0.3; // share of a lock before it begins to wind
const STEP = 0.3; // how much higher each turn stands than the one around it, as a share of the first radius
const LONGER = 1.2; // a lock is at least this much longer than wide
const CLOSING = 0.4; // the most that locks may draw together from their roots to their ends, as a share of their distance

/** Radius of the outer edge of a curl, at an angle from where it begins to wind. */
const spiral = (angle: number) => max(0, 1 - angle / (2 * PI * TURNS));

const winding = evenly(round(20 * TURNS)); // rows of the mesh

/**
 * A lock that hangs from the line between two points, its outer and its inner corner. Its outer edge runs down to `foot`, where
 * the curl begins. The curl is as wide as from there to `beyond`.
 */
export function lock(name: string, outer: Flat, inner: Flat, foot: Flat, beyond: Flat): Piece {
  const wide = hypot(beyond[0] - foot[0], beyond[1] - foot[1]);
  const radius = wide / WIDE;
  const side: Flat = [(beyond[0] - foot[0]) / wide, (beyond[1] - foot[1]) / wide]; // from its outer edge to its inner one
  const hand = side[0] * (foot[1] - outer[1]) - side[1] * (foot[0] - outer[0]) > 0 ? 1 : -1; // 1 if it winds clockwise
  const down: Flat = [-hand * side[1], hand * side[0]];
  /** A point beside the middle of the curl, some way to its inner side and down. */
  const near = (x: number, y: number): Flat => [foot[0] + radius * ((1 + x) * side[0] + y * down[0]), foot[1] + radius * ((1 + x) * side[1] + y * down[1])];
  const fall = hypot(foot[0] - outer[0], foot[1] - outer[1]);
  const ahead = ([x, y]: Flat, by: number): Flat => [x + by * down[0], y + by * down[1]];
  const from = spiral(2 * PI);
  return {
    name,
    rows: [...Array.from({ length: 9 }, (_, j) => STEM * (j / 9) ** 1.5), ...winding.map((t) => mix(STEM, 1, t))],
    at(a, t) {
      const across = (1 + hand * a) / 2; // 0 at its outer edge
      if (t < STEM) {
        // The inner edge goes under the curl.
        const s = t / STEM;
        const [p, q] = [curve(outer, ahead(outer, fall / 3), ahead(foot, -fall / 3), foot, s), curve(inner, near(0.85, -0.4), near(0.3, 0.1), near(-from, 0), s)];
        return [mix(p[0], q[0], across), mix(p[1], q[1], across)];
      }
      const angle = ((t - STEM) / (1 - STEM)) * 2 * PI * TURNS;
      const r = mix(spiral(angle), spiral(angle + 2 * PI), across);
      return near(-r * cos(angle), r * sin(angle));
    },
    relief(a, t) {
      const turn = max(0, (t - STEM) / (1 - STEM)) * TURNS;
      const stem = t < STEM ? 0.4 * (1 - smooth(0.15 * STEM, 0.6 * STEM, t)) : 0;
      return radius * (0.15 + STEP * turn + (0.06 + stem) * dome(a));
    },
  };
}

const apart = ([x0, y0]: Flat, [x1, y1]: Flat) => hypot(x1 - x0, y1 - y0);
const lengthOf = (line: Line, from: number, to: number) => evenly(32).reduce((sum, s, i) => (i ? sum + apart(line.at(mix(from, to, s - 1 / 32)), line.at(mix(from, to, s))) : 0), 0);

/**
 * Locks side by side to the right of a line, about as wide as asked. `long` says how long, from the first (0) to the last (1).
 * They have to be longer than wide, or there would be no room for their curls, so short hair has narrow locks.
 */
export function fringe(name: string, line: Line, from: number, to: number, asked: number, long: (s: number) => number): Piece[] {
  const longest = max(...evenly(8).map(long));
  const wide = min(asked, longest / LONGER);
  const steps = 64 * max(1, round(lengthOf(line, from, to) / (16 * wide))); // four or more for each lock
  const length = (i: number) => max(long(i / steps), LONGER * wide);
  const roots = evenly(steps).map((s) => line.at(mix(from, to, s)));

  // They hang at a right angle to the line. Where that bends round them, they would run into each other, so there they fan out more
  // evenly than it bends. Seen from its start and from its end, that begins at different places. Half way between those is fair.
  const angles = roots.map((_, i) => { const [x, y] = line.right(mix(from, to, i / steps)); return atan2(y, x); });
  for (let i = 1; i <= steps; i++) angles[i] += 2 * PI * round((angles[i - 1] - angles[i]) / (2 * PI));
  const most = (i: number) => (CLOSING / longest) * apart(roots[i - 1], roots[i]); // that they may turn toward each other
  const [onward, back] = [[...angles], [...angles]];
  for (let i = 1; i <= steps; i++) onward[i] = max(angles[i], onward[i - 1] - most(i));
  for (let i = steps; i > 0; i--) back[i - 1] = min(angles[i - 1], back[i] + most(i));

  /** A point some way down from the line. */
  const below = (i: number, by: number): Flat => {
    const [low, high] = [floor(i), min(steps, floor(i) + 1)];
    const angle = (mix(onward[low], onward[high], i - low) + mix(back[low], back[high], i - low)) / 2;
    const [x, y] = line.at(mix(from, to, i / steps));
    return [x + by * cos(angle), y + by * sin(angle)];
  };
  // They are evenly spaced half way down.
  const halfway = roots.map((_, i) => below(i, length(i) / 2));
  const passed = [0];
  for (let i = 1; i <= steps; i++) passed.push(passed[i - 1] + apart(halfway[i - 1], halfway[i]));
  const count = max(1, round(passed[steps] / wide));
  const edges = Array.from({ length: count + 1 }, (_, i) => {
    const goal = (passed[steps] * i) / count;
    let k = 1;
    while (k < steps && passed[k] < goal) k++;
    return k - 1 + (goal - passed[k - 1]) / (passed[k] - passed[k - 1]);
  });
  const curls = edges.map((i) => below(i, length(i) - wide / WIDE)); // up to the middle of them
  return edges.slice(1).map((next, i) => lock(`${name}-${i}`, below(edges[i], 0), below(next, 0), curls[i], curls[i + 1]));
}

/** A curl on its own, which begins at an angle and winds clockwise (1) or the other way (-1). `step` is how much higher each turn stands than the one around it. */
export function curl(name: string, [x, y]: Flat, radius: number, from: number, hand: 1 | -1 = 1, step = STEP): Piece {
  const pointed = (angle: number) => mix(spiral(2 * PI), spiral(angle), smooth(-0.2, 0.6 * PI, angle));
  return {
    name,
    rows: winding,
    at(a, t) {
      const angle = t * 2 * PI * TURNS;
      const r = radius * mix(pointed(angle), spiral(angle + 2 * PI), (1 + hand * a) / 2);
      return [x + r * cos(from - hand * angle), y + r * sin(from - hand * angle)];
    },
    relief: (a, t) => radius * (0.15 + step * t * TURNS + 0.06 * dome(a)),
  };
}
