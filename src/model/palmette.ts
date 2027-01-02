// Palmettes, laid out flat: the large one between Aeolic volutes, and the small ones in the corners beside Ionic ones.
import { beside, curve, lineOf, mirrored, type Fan, type Flat, type Piece } from './flat.ts';
import { clamp, levelOff, mix, smooth, whereReaches } from './math.ts';
import type { Volute } from './spiral.ts';

const { PI, abs, atan2, cos, hypot, min, sin, sqrt } = Math;
const degrees = PI / 180;

/** Where a leaf that lies on a volute starts and ends, counted round the volute from its inner side. */
const [ROOT, REACH] = [20 * degrees, 120 * degrees];

/**
 * The palmette between two volutes that stand apart. A bud fills the wedge between them. From behind its head spring leaves:
 * one lies along each volute, the others end side by side under a level line, which carries the beam. So it is at Neandria.
 * Also returns how far that line reaches from the axis, up to where the outermost tip touches it.
 */
export function palmette({ eye, look, outer }: Volute, count: number, height: number): { pieces: Piece[]; half: number } {
  const wide = min((0.72 * eye[0]) / count, 0.2 * look.radius); // the more leaves, the narrower
  /** A point beside the volute, some way round it. */
  const beyond = (angle: number, by: number) => beside(outer, angle / (2 * PI * look.turns), -by);
  /** Width of the leaf on the volute. It starts narrow, because the roots of all leaves crowd round the bud. */
  const slim = (angle: number) => wide * mix(0.35, 1, smooth(ROOT, ROOT + 40 * degrees, angle));

  // The outermost of the leaves that carry the beam ends where it just fits between that and the leaf below it.
  let lean = ROOT;
  const over = (angle: number) => beyond(angle, 0.8 * slim(angle)); // it lies a little over that one
  while (lean < PI / 2 - 10 * degrees && over(lean)[1] < height - 0.8 * wide) lean += degrees;
  const [end, endY] = over(lean);
  const [head, headY] = beyond(ROOT, 0);
  const first = beyond(ROOT, slim(ROOT));
  const [radius, sweep] = [hypot(first[0], first[1] - headY), atan2(first[0], first[1] - headY)];
  const outermost = count > 1 ? (count - 1) / count : 1;
  /** The most that a leaf may spread to either side at its tip, `p` of the way from the middle to a volute. */
  const broad = (p: number) => mix(min((0.7 * end) / count, 0.25 * (height - headY)), wide / 2, clamp(p / outermost));

  /** Lines from the bud up to the level line, from one volute to the other. Leaves share the room between them. */
  const fan: Fan = (q, t) => {
    const p = abs(2 * q - 1);
    const start: Flat = [0.7 * radius * sin(sweep * p), headY + 0.7 * radius * cos(sweep * p)];
    const [from, to] = [ROOT * p, lean * p];
    // Tips touch the line from below, however far they lean.
    const [x, y] = [end - (wide / 2) * cos(lean), height - broad(p) * (1 - cos(to))];
    const beyondLast = clamp((p - outermost) / (1 - outermost));
    const tip: Flat = [p < outermost ? (p / outermost) * x : mix(x, end, beyondLast), mix(y, endY, beyondLast)];
    const reach = 0.42 * hypot(tip[0] - start[0], tip[1] - start[1]);
    const back = p ? min(reach, (0.8 * tip[0]) / sin(to)) : reach; // no leaf crosses the middle, however high they rise
    const [u, v] = curve(start, [start[0] + reach * sin(from), start[1] + reach * cos(from)], [tip[0] - back * sin(to), tip[1] - back * cos(to)], tip, t);
    return [q < 0.5 ? -u : u, v];
  };
  const leaves = Array.from({ length: count }, (_, i) => {
    const q = (i + 0.5) / count;
    const middle = lineOf((t) => fan(q, t), 0, 1);
    return leaf(`leaf-${i}`, middle.at, (t) => {
      const [[x0, y0], [x1, y1], [u, v]] = [fan(q - 0.01, t), fan(q + 0.01, t), middle.right(t)];
      return levelOff((1.4 * abs((x1 - x0) * u + (y1 - y0) * v)) / 0.04 / count, broad(abs(2 * q - 1))); // they overlap, so that no slit opens between them
    });
  });
  const onVolute = (t: number) => mix(ROOT - 6 * degrees, REACH, t);
  const tuck = 0.01; // how far it goes in under the edge of that. If they only touched, the line between them would be dashed
  const lying = leaf('side-1', (t) => beyond(onVolute(t), slim(onVolute(t)) / 2 - tuck), (t) => slim(onVolute(t)) / 2 + tuck);
  // The bud is as wide as the wedge, up to its head.
  const top = headY + 1.2 * head;
  const wedge = (y: number) => outer.at(whereReaches(y, -1, ROOT / (2 * PI * look.turns), (t) => outer.at(t)[1]))[0];
  const bud = leaf('bud', (t) => [0, top * t], (t) => wedge(top * t));
  return { pieces: [{ ...mirrored(lying), name: 'side-0' }, lying, ...leaves, bud], half: end - (wide / 2) * (cos(lean) + sin(lean)) - 0.02 };
}

/** A small palmette in the corner between the lower border of a band and the volute it runs into. Its leaves hang down toward the middle. */
export function cornerPalmette({ look, outer, edges, turn }: Volute, count: number): Piece[] {
  const { radius } = look;
  // Both sides of the corner, measured from its point: along the raised edge of the border, and back along the volute.
  const border = away((s) => edges.at(-1)![1].at(1, -s), 1);
  const volute = away((s) => outer.at(turn * (1 - s)), 0.5);
  const [a, b] = border(0.2 * radius);
  const fan: Fan = (q, t) => {
    const [[x0, y0], [x1, y1]] = [border(radius * mix(0.2, 0.75, t)), volute(radius * mix(0.23, 0.66, t))];
    const swell = 1 + 0.1 * t * sin(q * PI); // the tips lie on an arc
    return [mix(a, mix(x0, x1, q), swell), mix(b, mix(y0, y1, q), swell)];
  };
  return Array.from({ length: count }, (_, i) => {
    const q = (i + 0.5) / count;
    return leaf(`leaf-${i}`, (t) => fan(q, t), (t) => { const [[x0, y0], [x1, y1]] = [fan(q - 0.01, t), fan(q + 0.01, t)]; return (1.15 * hypot(x1 - x0, y1 - y0)) / 0.04 / count; });
  });
}

/** The point of a curve that lies some way from its start, along the curve. */
function away(at: (t: number) => Flat, until: number) {
  const points = Array.from({ length: 65 }, (_, i) => at((i / 64) * until));
  const far = [0];
  for (let i = 1; i < points.length; i++) far.push(far[i - 1] + hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return (distance: number) => {
    const i = clamp(far.filter((d) => d < distance).length, 1, 64);
    const k = clamp((distance - far[i - 1]) / (far[i] - far[i - 1]));
    return [mix(points[i - 1][0], points[i][0], k), mix(points[i - 1][1], points[i][1], k)] as Flat;
  };
}

/** A leaf along a middle line, `half(t)` wide to either side, with a round tip. Leaves bulge, so where two overlap they meet in a valley. */
function leaf(name: string, middle: (t: number) => Flat, half: (t: number) => number): Piece {
  const line = lineOf(middle, 0, 1);
  const points = Array.from({ length: 33 }, (_, i) => middle(i / 32));
  const length = points.slice(1).reduce((sum, [x, y], i) => sum + hypot(x - points[i][0], y - points[i][1]), 0);
  const round = half(1) / length; // share of the leaf that is taken up by the half circle at its end
  const narrow = (t: number) => sqrt(1 - clamp((t - 1 + round) / round) ** 2);
  return {
    name,
    rows: [...Array.from({ length: 30 }, (_, j) => (j / 30) * (1 - round)), ...Array.from({ length: 11 }, (_, j) => 1 - round * (1 - sin(((j / 10) * PI) / 2)))],
    at: (a, t) => beside(line, t, a * half(t) * narrow(t)),
    relief: (a, t) => 0.3 * half(t) * narrow(t) * sqrt(1 - a * a) - 0.03 * (1 - smooth(0, 0.15, t)), // its root is sunk, to hide behind the bud
    root: 0,
  };
}
