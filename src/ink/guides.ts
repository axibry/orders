// Lines for shading to follow. They live on the paper, not on the stone: an engraver rules the lines of a leaf between its two
// outlines, so they bend only as gently as the leaf does on paper, keep their distance, and run straight on where the leaf curls up.
// Lines painted on the leaf itself would crowd and swirl at every curl.
//
// So each side of a leaf gets a guide: the middle of what shows of it, made as stiff as a ruler. The lines run beside that.
import { clamp, mix } from '../model/math.ts';
import type { Middle, Point } from '../model/mesh.ts';

/** Points along a guide. */
export const KNOTS = 64;
/** Points along the ruler that is bent to make one. */
const JOINTS = 24;
/** The tightest bend, as a share of the bend at which the lines on its inner side would meet. */
const BEND = 0.2;
/** How far the lines draw together where the leaf narrows, from 0 to 1. They end at its outline rather than crowd into its tip. */
const FOLLOW = 0.6;
/** By how much the outermost lines may lean toward the middle where they draw together, as a slope. On a broad leaf with a blunt tip they would curve. */
const LEAN = 0.3;

type Flat = [x: number, y: number];

/** A guide on paper: for each knot its place, and the way to its right, divided by how far apart the lines are there. */
export type Guide = Float32Array;

/** The guide of upright lines, which are the same distance apart everywhere. */
export const upright = (): Guide => guide([[0, -1], [0, 1]], [1, 1]);

/**
 * The guide of the face of a leaf (`side` = 1) or of its back (-1). `seen` turns a direction in space to the viewer's own axes:
 * x and y on paper, and z toward the viewer.
 */
export function guideAlong(middle: Middle, azimuth: number, side: 1 | -1, seen: (point: Point) => Point): Guide {
  const [sin, cos] = [Math.sin(azimuth), Math.cos(azimuth)];
  const onPaper = ([x, y, z]: Point) => seen([x * cos + z * sin, y, z * cos - x * sin]);
  // Which rows show this side? A leaf seen from its edge counts as turned a little toward the viewer.
  const up = onPaper([0, 1, 0])[2];
  const shown = middle.map(({ lean, facing }) => {
    const out = onPaper([Math.sin(facing), 0, Math.cos(facing)])[2];
    const toward = out < -0.2 ? out : Math.max(out, 0.2);
    return side * (Math.cos(lean) * toward - Math.sin(lean) * up) > 0;
  });
  const rows = longestRun(middle.map(({ centre, edges }) => [centre, ...edges].map((point) => onPaper(point).slice(0, 2) as Flat)), shown);
  const along = lengthsAlong(rows);
  const length = along.at(-1)!;
  if (!(length > 0.02)) return upright(); // it cannot be seen from here
  const places = Array.from({ length: JOINTS }, (_, k) => place(along, (k / (JOINTS - 1)) * length));
  const at = (values: number[]) => places.map(([j, t]) => mix(values[j], values[Math.min(j + 1, values.length - 1)], t));

  // Bend the line down the middle straight, as little as will do.
  const [x, y] = [0, 1].map((q) => at(rows.map(([centre]) => centre[q])));
  const straight = guide([[x[0], y[0]], [x.at(-1)!, y.at(-1)!]], [1, 1]);
  const half = Math.max(...halves(rows, () => [straight[2], straight[3]]));
  let points: Flat[] = [];
  for (const stiffness of stiffer) {
    const [sx, sy] = [x, y].map((values) => stiffness.map((weights) => weights.reduce((sum, weight, k) => sum + weight * values[k], 0)));
    points = sx.map((_, k) => [sx[k], sy[k]]);
    if (tightest(guide(points, points.map(() => 1))) * half < BEND) break;
  }

  // Between the outlines there are as many lines everywhere, so they draw together where the leaf is narrow.
  const plain = guide(points, points.map(() => 1));
  const wide = at(halves(rows, (j) => { const k = 4 * Math.round((along[j] / length) * (KNOTS - 1)); return [plain[k + 2], plain[k + 3]]; }));
  const widest = Math.max(...wide);
  const apart = wide.map((each) => mix(1, each / widest, FOLLOW));
  const least = Math.exp((-LEAN * length) / (JOINTS - 1) / half); // from one joint to the next
  return guide(points, apart.map((_, j) => Math.max(...apart.map((each, i) => each * least ** Math.abs(i - j)))));
}

/** A smooth guide through some points that are evenly spaced. `apart` is how far apart the lines are at each. */
function guide(points: Flat[], apart: number[]): Guide {
  const out = new Float32Array(4 * KNOTS);
  const last = points.length - 1;
  /** The way through a point: from the one before it to the one after. */
  const way = (j: number): Flat => {
    const [a, b] = [points[Math.max(0, j - 1)], points[Math.min(last, j + 1)]];
    const steps = Math.min(last, j + 1) - Math.max(0, j - 1);
    return [(b[0] - a[0]) / steps, (b[1] - a[1]) / steps];
  };
  for (let k = 0; k < KNOTS; k++) {
    const q = (k / (KNOTS - 1)) * last;
    const j = Math.min(last - 1, Math.floor(q));
    const t = q - j;
    const [a, b, u, v] = [points[j], points[j + 1], way(j), way(j + 1)];
    // A cubic from one point to the next that leaves and arrives along their ways.
    const spot = [0, 1].map((i) => (2 * t ** 3 - 3 * t ** 2 + 1) * a[i] + (t ** 3 - 2 * t ** 2 + t) * u[i] + (3 * t ** 2 - 2 * t ** 3) * b[i] + (t ** 3 - t ** 2) * v[i]);
    const [dx, dy] = [0, 1].map((i) => 6 * (t ** 2 - t) * (a[i] - b[i]) + (3 * t ** 2 - 4 * t + 1) * u[i] + (3 * t ** 2 - 2 * t) * v[i]);
    const size = Math.hypot(dx, dy) * mix(apart[j], apart[j + 1], t);
    out.set([...spot, dy / size, -dx / size], 4 * k);
  }
  return out;
}

/** Half the width of each row, measured along `right`. */
const halves = (rows: Flat[][], right: (j: number) => Flat) =>
  rows.map((row, j) => {
    const [x, y] = right(j);
    const across = row.map((point) => point[0] * x + point[1] * y);
    return (Math.max(...across) - Math.min(...across)) / 2;
  });

const distance = (a: Flat, b: Flat) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The tightest bend of a guide whose lines are evenly spaced, as one over its radius. */
function tightest(guide: Guide) {
  let most = 0;
  for (let k = 4; k < guide.length; k += 4) {
    const [ax, ay, ar, au, bx, by, br, bu] = guide.subarray(k - 4, k + 4);
    most = Math.max(most, Math.abs(Math.atan2(ar * bu - au * br, ar * br + au * bu)) / distance([ax, ay], [bx, by]));
  }
  return most;
}

/** Which interval of a rising list a value falls into, and how far along it. */
function place(list: number[], value: number): [index: number, share: number] {
  const j = clamp(list.findIndex((each) => each >= value) - 1, 0, list.length - 2);
  return [j, clamp((value - list[j]) / (list[j + 1] - list[j] || 1))];
}

/** How far each row is from the first, down the middle. */
const lengthsAlong = (rows: Flat[][]) => rows.reduce<number[]>((sums, [centre], j) => [...sums, j ? sums[j - 1] + distance(rows[j - 1][0], centre) : 0], []);

/** Of the unbroken runs of rows that show, the one that is longest on paper. A tip that curls has many rows, and can still be a speck. */
function longestRun(rows: Flat[][], shown: boolean[]): Flat[][] {
  const runs: Flat[][][] = [[]];
  rows.forEach((row, j) => (shown[j] ? runs.at(-1)!.push(row) : runs.push([])));
  const length = (run: Flat[][]) => lengthsAlong(run).at(-1) ?? 0;
  return runs.reduce((best, run) => (length(run) > length(best) ? run : best));
}

/**
 * Ever stiffer rulers. Each is a table of weights that turns the points of a line into those of a smoother one: the one that
 * keeps closest to them while it bends least (a Whittaker smoother). The last makes it nearly straight.
 */
const stiffer: number[][][] = Array.from({ length: 12 }, (_, i) => {
  if (!i) return identity();
  const strength = 4 ** (i - 2);
  // I + strength * D'D, where D takes second differences.
  const table = identity();
  for (let k = 1; k < JOINTS - 1; k++) {
    for (const [a, p] of [[-1, 1], [0, -2], [1, 1]]) for (const [b, q] of [[-1, 1], [0, -2], [1, 1]]) table[k + a][k + b] += strength * p * q;
  }
  return inverse(table);
});

function identity() {
  return Array.from({ length: JOINTS }, (_, i) => Array.from({ length: JOINTS }, (_, j) => Number(i === j)));
}

/** Gauss-Jordan elimination. The table is symmetric and well behaved, so rows need no swapping. */
function inverse(table: number[][]) {
  const [left, right] = [table.map((row) => [...row]), identity()];
  for (let i = 0; i < JOINTS; i++) {
    const pivot = left[i][i];
    for (const half of [left, right]) half[i] = half[i].map((x) => x / pivot);
    for (let j = 0; j < JOINTS; j++) {
      const factor = left[j][i];
      if (j === i || !factor) continue;
      for (const half of [left, right]) half[j] = half[j].map((x, k) => x - factor * half[i][k]);
    }
  }
  return right;
}
