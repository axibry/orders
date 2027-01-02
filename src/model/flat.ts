// Ornament is laid out flat and then put in its place: the leaflets of an acanthus, the band of a volute, the leaves of a
// palmette, an egg, a petal. This is what they share.
import { clamp, levelOff, mix, smooth } from './math.ts';
import { merge, patch, type Lay, type Mesh, type Point } from './mesh.ts';
import { narrowing } from './shape.ts';

/** A point on the flat sheet, in neck radii: across, and up. */
export type Flat = [x: number, y: number];

/** Flow lines that start side by side (t = 0) and fan out to the tips (t = 1). q goes across, from 0 to 1. */
export type Fan = (q: number, t: number) => Flat;

/** One piece on the sheet, from its lower end (t = 0) to its upper one (t = 1), and from its left edge (a = -1) to its right one (1). */
export interface Piece {
  name: string;
  /** The values of t at which the mesh has a row. */
  rows: number[];
  at(a: number, t: number): Flat;
  /** Height above the surface it is laid on. */
  relief(a: number, t: number): number;
  /** The same for its back, if that does not lie on the surface. */
  back?(a: number, t: number): number;
  /** Into how many strips its sides are divided, from front to back. Where front and back run different ways, a line along a side has a kink in every row. The more strips, the smaller they are. */
  strips?: number;
  /** How far along its free end you are: 0 up to where a leaflet parts from the next, 1 at its tip. */
  free?(t: number): number;
  /** The value of t at which it leaves what it grows out of. Strokes start there, and end before its tip. Without it, they run on from end to end. */
  root?: number;
}

/** Where a point of the sheet ends up, some way above the surface. */
export type Place = (x: number, y: number, height: number) => Point;

const ACROSS = 8; // cells across a piece
const { PI, abs, cos, hypot, max, min, sign, sin, sqrt } = Math;

/** A closed solid between a face and a back, with two sides and two ends. `corner` says where a corner of the grid lies on both. */
export function slab(across: number, up: number, corner: (i: number, j: number) => [face: Point, back: Point], { lay, strips = 1, grown }: { lay?: Lay; strips?: number; grown?: (j: number) => number } = {}): Mesh {
  const corners = Array.from({ length: up + 1 }, (_, j) => Array.from({ length: across + 1 }, (_, i) => corner(i, j)));
  /** A point `k` strips behind the face. */
  const behind = (i: number, j: number, k: number) => {
    const [face, back] = corners[j][i];
    return k === 0 ? face : k === strips ? back : (face.map((from, q) => mix(from, back[q], k / strips)) as Point);
  };
  return merge([
    patch(across, up, (i, j) => behind(i, j, 0), { lay, grown }),
    patch(across, up, (i, j) => behind(i, j, strips), { lay, grown, flip: true }),
    patch(strips, up, (k, j) => behind(0, j, strips - k), { lay, grown }),
    patch(strips, up, (k, j) => behind(across, j, strips - k), { lay, grown, flip: true }), // divided like the other side, or a thin piece crosses itself when it is wound
    patch(across, strips, (i, k) => behind(i, 0, strips - k), { lay }),
    patch(across, strips, (i, k) => behind(i, up, k), { lay }),
  ]);
}

/** How far each row of a piece is from its root to its tip, if it has any. */
export const grownAt = ({ rows, root }: Piece) => (root === undefined ? undefined : (j: number) => clamp((rows[j] - root) / (1 - root)));

/** A piece as a solid that reaches `deep` below the surface it is laid on. */
export const solidOf = (piece: Piece, place: Place, deep: number, across = ACROSS, lay?: Lay) => {
  const { rows, at, relief, back = () => -deep, strips } = piece;
  return slab(across, rows.length - 1, (i, j) => {
    const [a, t] = [(2 * i) / across - 1, rows[j]];
    const [x, y] = at(a, t);
    return [place(x, y, relief(a, t)), place(x, y, back(a, t))];
  }, { lay, strips, grown: grownAt(piece) });
};

/** A round boss, `radius` wide and `high`, whose foot reaches `deep` below the surface. It is ruled in circles. */
export function boss([x, y]: Flat, radius: number, high: number, place: Place, deep: number): Mesh {
  const [around, rings] = [64, 12];
  const at = (i: number, j: number, height: number) => {
    const [r, angle] = [radius * (1 - j / rings), ((i % around) / around) * 2 * PI];
    return place(x + r * cos(angle), y + r * sin(angle), height);
  };
  return merge([
    patch(around, rings, (i, j) => at(i, j, high * sqrt(1 - (1 - j / rings) ** 2)), { wrap: true, rule: (_, _i, j) => radius * (1 - j / rings) }),
    patch(around, 1, (i, j) => at(i, 0, j ? 0 : -deep), { wrap: true }),
    patch(around, 1, (i, j) => at(i, j * rings, -deep), { wrap: true, flip: true }),
  ]);
}

/** Rule solids that lie side by side as if they were one surface, or each would have to find room for a shading line of its own. */
export function asOne<T extends { mesh: Mesh }>(solids: T[], across = ACROSS): T[] {
  if (!solids.length) return solids;
  const all = solids.map(({ mesh }) => mesh.rulings);
  const widths = all.map((rulings) => rulings[3 * across] - rulings[0]);
  let left = -widths.reduce((sum, width) => sum + width, 0) / 2;
  all.forEach((rulings, j) => {
    const move = left - rulings[0];
    for (let k = 0; k < rulings.length; k += 3) rulings[k] += move;
    left += widths[j];
  });
  return solids;
}

/** The same piece on the other half of the sheet. */
export const mirrored = <P extends Piece>(piece: P): P => ({
  ...piece,
  at: (a, t) => { const [x, y] = piece.at(-a, t); return [-x, y]; },
  relief: (a, t) => piece.relief(-a, t),
  ...(piece.back && { back: (a, t) => piece.back!(-a, t) }),
});

export interface Leafy {
  count: number;
  /** Up to where each leaflet hangs together with the next. */
  web: number;
  /** Rows of the mesh up to there. */
  rows: number;
  /** Outline of the tips, from pointed (0) to round (1). */
  tip: number;
  /** The most that the ridges between two leaflets stand up. */
  ridge: number;
  /** How much of that is left near the foot. */
  fade: number;
  /** Shape of the fan as a whole. */
  lift?(q: number, t: number): number;
}

/** Cut a fan into leaflets. They are hollow, and meet in ridges. */
export const leaflets = (fan: Fan, { count, web, rows, tip, ridge: most, fade, lift = () => 0 }: Leafy) =>
  Array.from({ length: count }, (_, j): Piece => {
    const middle = (j + 0.5) / count;
    const half = (t: number) => (0.5 / count) * (t <= web ? 1 : narrowing((t - web) / (1 - web), tip));
    // Both sides of a ridge take its height from the same place on the fan.
    const ridge = remembered((q, t) => {
      const [[x0, y0], [x1, y1]] = [fan(q - 0.01, t), fan(q + 0.01, t)];
      // Toward the foot they fade, and leave the fan one broad channel.
      return levelOff((hypot(x1 - x0, y1 - y0) / 0.02) * half(t) * 0.5, most) * mix(fade, 1, smooth(0.35 * web, web, t));
    });
    const groove = mix(1.25, 2.2, tip); // Greek leaflets are cut like a V, Roman ones like a U
    return {
      name: `leaflet-${j}`,
      rows: [...Array.from({ length: rows }, (_, k) => (web * k) / rows), ...Array.from({ length: 13 }, (_, k) => mix(web, 1, 1 - (1 - k / 12) ** 1.6))],
      at: (a, t) => fan(middle + a * half(t), t),
      relief: (a, t) => lift(middle + a * half(t), t) + (a ? ridge(middle + sign(a) * half(t), t) * abs(a) ** groove : 0),
      free: (t) => clamp((t - web) / (1 - web)),
      root: 0.8 * web,
    };
  });

/** A line on the sheet, and the direction to the right of it as you follow it. */
export interface Line {
  at(t: number): Flat;
  right(t: number): Flat;
}

/** Any curve between two values of t as such a line. */
export const lineOf = (at: Line['at'], from: number, to: number): Line => ({
  at,
  right(t) {
    const [[x0, y0], [x1, y1]] = [at(max(from, t - 1e-3)), at(min(to, t + 1e-3))];
    const length = hypot(x1 - x0, y1 - y0) || 1;
    return [(y1 - y0) / length, (x0 - x1) / length];
  },
});

/** A point some way to the right of a line. */
export const beside = ({ at, right }: Line, t: number, by: number): Flat => {
  const [[x, y], [u, v]] = [at(t), right(t)];
  return [x + by * u, y + by * v];
};

/** A cubic Bezier curve. */
export function curve(a: Flat, b: Flat, c: Flat, d: Flat, t: number): Flat {
  const u = 1 - t;
  const [i, j, k, l] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [i * a[0] + j * b[0] + k * c[0] + l * d[0], i * a[1] + j * b[1] + k * c[1] + l * d[1]];
}

/**
 * A smooth line through some points, which can have any number of coordinates. It bends like a thin ruler round pins, and runs from 0
 * at the first to 1 at the last. `marks` says where each point lies on it. `level` picks the coordinates that do not change at the
 * start, so that a line that goes on into its mirror image there has no kink.
 */
export function through(points: number[][], apart = (a: number[], b: number[]) => hypot(...a.map((x, q) => x - b[q])), level = (_: number) => false) {
  const last = points.length - 1;
  const at = [0];
  for (let i = 1; i <= last; i++) at.push(at[i - 1] + apart(points[i], points[i - 1]));
  const step = (i: number) => at[i + 1] - at[i];
  // How much it bends at each point: a cubic spline whose ends are free, or level at the start, solved by elimination.
  const bends = points[0].map((_, q) => {
    const slope = (i: number) => (points[i + 1][q] - points[i][q]) / step(i);
    const [share, value] = level(q) ? [[0.5], [(3 * slope(0)) / step(0)]] : [[0], [0]];
    for (let i = 1; i < last; i++) {
      const pivot = 2 * (step(i - 1) + step(i)) - step(i - 1) * share[i - 1];
      share.push(step(i) / pivot);
      value.push((6 * (slope(i) - slope(i - 1)) - step(i - 1) * value[i - 1]) / pivot);
    }
    const bend = [0];
    for (let i = last - 1; i >= 0; i--) bend.unshift(value[i] - share[i] * bend[0]);
    return bend;
  });
  const line = (t: number) => {
    const x = clamp(t) * at[last];
    let i = 0;
    while (i < last - 1 && x > at[i + 1]) i++;
    const [h, u, v] = [step(i), at[i + 1] - x, x - at[i]];
    return bends.map((m, q) => (m[i] * u ** 3 + m[i + 1] * v ** 3) / (6 * h) + (points[i][q] / h - (m[i] * h) / 6) * u + (points[i + 1][q] / h - (m[i + 1] * h) / 6) * v);
  };
  return Object.assign(line, { marks: at.map((x) => x / at[last]) });
}

export const lineThrough = (points: Flat[]): Line => {
  const at = through(points);
  return lineOf((t) => at(t) as Flat, 0, 1);
};

/** Numbers from 0 to 1, that many steps apart. */
export const evenly = (steps: number) => Array.from({ length: steps + 1 }, (_, j) => j / steps);

/** A cord along some points. It is as wide as this half way, and the shares of that at its ends. */
export function cord(name: string, points: Flat[], wide: number, ends: [first: number, last: number] = [0, 0]): Piece {
  const line = lineThrough(points);
  const half = (t: number) => (wide / 2) * mix(ends[t < 0.5 ? 0 : 1], 1, sin(PI * t) ** 0.6);
  return {
    name,
    rows: evenly(24),
    at: (a, t) => beside(line, t, a * half(t)),
    relief: (a, t) => half(t) * dome(a),
  };
}

/** What lies between two lines, that on its left and that on its right. */
export function between(name: string, left: Flat[], right: Flat[], relief: Piece['relief']): Piece {
  const [l, r] = [lineThrough(left), lineThrough(right)];
  return {
    name,
    rows: evenly(32),
    at: (a, t) => { const [[x0, y0], [x1, y1]] = [l.at(t), r.at(t)]; return [mix(x0, x1, (1 + a) / 2), mix(y0, y1, (1 + a) / 2)]; },
    relief,
  };
}

/** How high something round is, from one edge (-1) to the other (1), as a share of its height in the middle. */
export const dome = (a: number) => sqrt(max(0, 1 - a * a));

/** Sets the columns of a mesh closer together toward its edges. */
export const outward = (a: number) => sign(a) * (1 - (1 - abs(a)) ** 2.7);

/** The same function, but it remembers its last answer, because it will be asked for it again straight away. */
function remembered(f: (q: number, t: number) => number) {
  let [lastQ, lastT, last] = [NaN, NaN, NaN];
  return (q: number, t: number) => {
    if (q !== lastQ || t !== lastT) [lastQ, lastT, last] = [q, t, f(q, t)];
    return last;
  };
}
