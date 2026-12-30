// Bodies in the round, such as the neck of a bull. Like all ornament here, a body is laid out flat first: as it looks from the
// side, between the line of its back and that of its front. How thick it is between them makes it solid. Then other things can be
// laid on its skin.
import { lineOf, through, type Flat, type Line, type Piece, type Place } from './flat.ts';
import { clamp, mix } from './math.ts';
import { merge, patch, type Mesh, type Point } from './mesh.ts';

/**
 * Where a body is cut across: the ends of the cut on its back and its front, and half its thickness. Then, as far as it is not
 * like most, how far its middle lies in front of the sheet (0), the shape of the cut (an ellipse at 2, and the higher, the
 * closer to a box), and where between back and front it is thickest (0.5).
 */
export type Section = [back: Flat, front: Flat, thick: number, out?: number, square?: number, fullest?: number];

export interface Body {
  mesh: Mesh;
  /** What it looks like from the side. */
  outline: Piece;
  /** Its back and its front as lines on the sheet, from 0 at the first section to 1 at the last. */
  back: Line;
  front: Line;
  /** Where the sections lie on that scale. */
  marks: number[];
  /** Puts things on its skin, on the side of the viewer. */
  skin: Place;
  /** How far along it a point of the sheet lies, on the scale of `back` and `front`. */
  along(x: number, y: number): number;
  /** How far across its shading lines it lies, for something that carries them on. */
  across(x: number, y: number): number;
  /** Puts something small on its skin anywhere: at t, and a share of the way round from its back. Its sheet is spread out there: x goes round the body, and y along it. */
  spot(t: number, round: number): Place;
  /** A ring round it. Its outline is given in smooth runs of points: how far along the body, and how far above its skin. */
  girdle(runs: [t: number, height: number][][]): Mesh;
}

interface Options {
  /** Share of its length over which either end is rounded off. */
  round?: [start: number, end: number];
  /** It is cut off level below this height and above that. */
  between?: [low: number, high: (x: number) => number];
  /** At its first section it goes on into its mirror image, without a kink. */
  mirrored?: boolean;
  rows?: number;
  around?: number;
}

const { PI, abs, acos, cos, floor, hypot, log, max, min, sign, sin, sqrt } = Math;

/** A closed body through some sections. Seen from the side, its back is on the left as you go from the first to the last. Its shading lines run that way too. */
export function bodyOf(name: string, sections: Section[], { round = [0, 0], between, mirrored = false, rows = 48, around = 40 }: Options = {}): Body {
  const line = through(
    sections.map(([back, front, thick, out = 0, square = 2, fullest = 0.5]) => [...back, ...front, thick, out, square, log(fullest) / log(0.5)]),
    (a, b) => (hypot(a[0] - b[0], a[1] - b[1]) + hypot(a[2] - b[2], a[3] - b[3])) / 2,
    (q) => mirrored && q !== 0 && q !== 2, // all but how far to the right its back and its front lie
  );
  /** How much of its size a section has left where an end is rounded off. */
  const left = (t: number) => sqrt(1 - max(round[0] && 1 - t / round[0], round[1] && 1 - (1 - t) / round[1], 0) ** 2);
  // Rows lie closer together toward the round ends.
  const ts = Array.from({ length: rows + 1 }, (_, j) => {
    const [t, [a, b]] = [j / rows, round];
    const eased = (share: number, from: number) => share * (1 - cos((from * PI) / 2)); // from 0 at the end
    const [first, final] = [min(0.4, a && a + 0.1), min(0.4, b && b + 0.1)];
    return t < first ? eased(a, t / first) : t > 1 - final ? 1 - eased(b, (1 - t) / final) : mix(a, 1 - b, (t - first) / (1 - first - final));
  });
  const cut = ts.map(line);
  const sizes = ts.map(left);
  const level = (x: number, y: number) => (between ? clamp(y, between[0], between[1](x)) : y);
  const bow = (x: number, power: number) => sign(x) * abs(x) ** power;

  /** From the back (0) round the side of the viewer to the front (half way), and round the other side back again. */
  const at = (i: number, j: number): Point => {
    const [x0, y0, x1, y1, thick, out, square, fullest] = cut[j];
    const angle = ((i % around) / around) * 2 * PI;
    const across = mix(0.5, ((1 - bow(cos(angle), 2 / square)) / 2) ** fullest, sizes[j]);
    const x = mix(x0, x1, across);
    return [x, level(x, mix(y0, y1, across)), out + sizes[j] * thick * bow(sin(angle), 2 / square)];
  };
  const side = patch(around, rows, at, { wrap: true, lay: 'body' });
  const lid = (j: number, flip: boolean) => {
    const [x0, y0, x1, y1, , out] = cut[j];
    const middle: Point = [(x0 + x1) / 2, level((x0 + x1) / 2, (y0 + y1) / 2), out];
    return patch(around, 1, (i, k) => (k ? middle : at(i, j)), { wrap: true, flip, lay: 'body' });
  };

  /** A point above the skin, by its place on the grid of the mesh. */
  const above = (i: number, j: number, height: number): Point => {
    const [column, row] = [min(around - 1, floor(i)), min(rows - 1, floor(j))];
    const [u, v] = [i - column, j - row];
    const [point, normal]: [Point, Point] = [[0, 0, 0], [0, 0, 0]];
    for (let corner = 0; corner < 4; corner++) {
      const [right, up] = [corner & 1, corner >> 1];
      const weight = (right ? u : 1 - u) * (up ? v : 1 - v);
      const vertex = 3 * ((row + up) * (around + 1) + column + right);
      for (let q = 0; q < 3; q++) {
        point[q] += weight * side.positions[vertex + q];
        normal[q] += weight * side.normals[vertex + q];
      }
    }
    const size = height / (hypot(...normal) || 1);
    const [x, y, z] = point.map((p, q) => p + size * normal[q]);
    return [x, level(x, y), z];
  };
  /** The row that lies at t, or between which two it is. */
  const rowAt = (t: number) => {
    let j = 0;
    while (j < rows - 1 && ts[j + 1] < t) j++;
    return j + clamp((t - ts[j]) / (ts[j + 1] - ts[j]));
  };

  // This runs for every vertex of what lies on the skin, so it does without lists.
  const ends = Float64Array.from(cut.flatMap(([x0, y0, x1, y1]) => [x0, y0, x1 - x0, y1 - y0, hypot(x1 - x0, y1 - y0)]));
  /** How far a point of the sheet lies beyond a row, along the body. */
  const past = (x: number, y: number, j: number) => (ends[5 * j + 2] * (y - ends[5 * j + 1]) - ends[5 * j + 3] * (x - ends[5 * j])) / ends[5 * j + 4];
  /** Where a point of the sheet lies on the grid. */
  const find = (x: number, y: number): [i: number, j: number] => {
    // Which two rows is it between, and how far across? A body can bend back on itself, so look at all of them.
    let [best, row, inside] = [Infinity, 0, 0];
    let after = past(x, y, 0);
    for (let j = 0; j < rows; j++) {
      const before = after;
      after = past(x, y, j + 1);
      const short = j ? 0 : max(0, -before); // of the first row
      const over = j < rows - 1 ? 0 : max(0, after); // the last one
      if (!short && !over && (before < 0 || after > 0)) continue;
      const k = short ? 0 : over ? 1 : before / (before - after || 1);
      const [a, b] = [5 * j, 5 * j + 5];
      const [u, v, length] = [mix(ends[a + 2], ends[b + 2], k), mix(ends[a + 3], ends[b + 3], k), mix(ends[a + 4], ends[b + 4], k)];
      const across = (u * (x - mix(ends[a], ends[b], k)) + v * (y - mix(ends[a + 1], ends[b + 1], k))) / (length * length);
      const off = short + over + length * max(0, -across, across - 1);
      if (off < best) [best, row, inside] = [off, j + k, across];
    }
    const low = min(rows - 1, floor(row));
    const k = row - low;
    const c = 1 - 2 * clamp(0.5 + (inside - 0.5) / max(1e-3, mix(sizes[low], sizes[low + 1], k))) ** (1 / mix(cut[low][7], cut[low + 1][7], k));
    return [(acos(clamp(bow(c, mix(cut[low][6], cut[low + 1][6], k) / 2), -1, 1)) / (2 * PI)) * around, row];
  };
  const spot = (t: number, round: number): Place => {
    const [i, j] = [round * around, rowAt(t)];
    const from = (di: number, dj: number) => hypot(...above(i + di, clamp(j + dj, 0, rows), 0).map((x, q) => x - above(i - di, clamp(j - dj, 0, rows), 0)[q])) / 2;
    const [wide, high] = [from(1, 0), from(0, 1)];
    return (x, y, height) => above((((i + x / wide) % around) + around) % around, clamp(j + y / high, 0, rows), height);
  };

  const edge = (q: number) => lineOf((t) => line(t).slice(q, q + 2) as Flat, 0, 1);
  return {
    mesh: merge([side, ...(sizes[0] ? [lid(0, true)] : []), ...(sizes[rows] ? [lid(rows, false)] : [])]),
    outline: {
      name,
      rows: ts,
      at: (a, t) => { const [[x0, y0, x1, y1], across] = [line(t), mix(0.5, (1 + a) / 2, left(t))]; return [mix(x0, x1, across), mix(y0, y1, across)]; },
      relief: (a, t) => line(t)[4] * left(t) * sqrt(max(0, 1 - a * a)),
    },
    back: edge(0),
    front: edge(2),
    marks: line.marks,
    skin: (x, y, height) => above(...find(x, y), height),
    along(x, y) {
      const [, j] = find(x, y);
      const row = min(rows - 1, floor(j));
      return mix(ts[row], ts[row + 1], j - row);
    },
    across(x, y) {
      const [i] = find(x, y);
      const column = min(around - 1, floor(i));
      return mix(side.rulings[3 * column], side.rulings[3 * column + 3], i - column);
    },
    spot,
    girdle: (runs) => merge(runs.map((run) => patch(around, run.length - 1, (i, j) => above(i % around, rowAt(run[j][0]), run[j][1]), { wrap: true }))),
  };
}
