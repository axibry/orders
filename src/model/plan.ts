// Outlines, and what they make: spun round the axis as on a lathe, or swept round the plan of a slab.
import { clamp, mix, type RZ } from './math.ts';
import { merge, patch, type Mesh, type Point } from './mesh.ts';
import type { Abacus } from './preset.ts';

/** One smooth stretch of an outline, from the bottom up. Two stretches meet in a hard edge. */
export type Run = RZ[];

const AROUND = 192;
const { PI, SQRT2, abs, asin, atan, ceil, cos, hypot, max, min, sign, sin, tan } = Math;

export const curve = (steps: number, f: (t: number) => RZ): Run => Array.from({ length: steps + 1 }, (_, k) => f(k / steps));

/** An outline by the distance along it, from its foot (0) to its top (`long`): the point there, or one that lies so far `off` its face. */
export function alongRun(run: Run): { long: number; at(s: number, off?: number): RZ } {
  const far = [0];
  run.slice(1).forEach(([r, y], i) => far.push(far[i] + hypot(r - run[i][0], y - run[i][1])));
  const square = run.slice(1).map(([r, y], i): RZ => [(y - run[i][1]) / (far[i + 1] - far[i]), (run[i][0] - r) / (far[i + 1] - far[i])]);
  const facing = run.map((_, i): RZ => {
    const [[a, b], [c, d]] = [square[max(0, i - 1)], square[min(square.length - 1, i)]];
    const length = hypot(a + c, b + d);
    return [(a + c) / length, (b + d) / length];
  });
  return {
    long: far.at(-1)!,
    at(s, off = 0) {
      const i = clamp(far.findIndex((d) => d >= s), 1, run.length - 1); // -1 past the end
      const t = clamp((s - far[i - 1]) / (far[i] - far[i - 1]));
      const [u, v] = [mix(facing[i - 1][0], facing[i][0], t), mix(facing[i - 1][1], facing[i][1], t)];
      const k = off / hypot(u, v);
      return [mix(run[i - 1][0], run[i][0], t) + k * u, mix(run[i - 1][1], run[i][1], t) + k * v];
    },
  };
}

/** Close an outline with flat lids, so that it becomes a solid. */
const solid = (runs: Run[]): Run[] => {
  const [first, last] = [runs[0][0], runs.at(-1)!.at(-1)!];
  return [[[0, first[1]], first], ...runs, [last, [0, last[1]]]];
};

// Engravers rule flat bands with upright lines and curved ones with level lines, which tells them apart at a glance.
const isCurved = (run: Run) => run.length > 2;
const isLid = (run: Run) => !isCurved(run) && run[0][1] === run[1][1];
const level = { rule: ([, y]: Point): [number, number] => [y, 0] };
const lid = { lay: 'flat', rule: ([x, , z]: Point): [number, number] => [x, z] } as const;

/** Spin an outline round the axis. */
export const lathe = (runs: Run[], around = AROUND): Mesh =>
  merge(
    solid(runs).map((run) =>
      patch(around, run.length - 1, (i, j) => {
        const angle = (((i % around) / around) * 2 - 1) * PI;
        return [run[j][0] * sin(angle), run[j][1], run[j][0] * cos(angle)];
      }, { wrap: true, ...(isCurved(run) ? level : isLid(run) ? lid : { lay: 'upright' }) }),
    ),
  );

/** The outline of an abacus as seen from above: its sides, each from left to right as you face it, where a molding stands out by `out`. */
export type Plan = (out: number) => [x: number, z: number][][];

const rectangle = (half: number, deep: number): ReturnType<Plan> => [[[-half, deep], [half, deep]], [[half, deep], [half, -deep]], [[half, -deep], [-half, -deep]], [[-half, -deep], [-half, deep]]];

/** Four arcs that curve in between the corners, which are pointed, or cut off square to the diagonals. */
function concave({ half, curve, moldings, ...asked }: Extract<Abacus, { plan: 'concave' }>): Plan {
  const radius = (half * half + curve * curve) / (2 * curve);
  const centre = half - curve + radius; // of the front arc, on the way to the viewer
  // Where moldings stand out, sides that curve in very far would not meet in a point. Then the corners are cut all the same.
  const furthest = max(...moldings.flatMap(({ from, to }) => [from, to]));
  const cut = asked.cut || (centre < SQRT2 * (radius - furthest) ? 0 : 0.05);
  const eighth = PI / 4;
  /** The angle from the middle of an arc to where it is so far from the diagonal. */
  const until = (r: number, apart: number) => asin(min(1, (centre - apart * SQRT2) / (SQRT2 * r))) - eighth;
  const end = until(radius, cut / 2);
  const along = radius * (sin(end) - cos(end)) + centre; // x + z, which is the same all over the cut
  return (out) => {
    const r = radius - out;
    const last = min(until(r, 0), cut ? eighth + asin(clamp((along + SQRT2 * out - centre) / (SQRT2 * r), -1, 1)) : Infinity);
    const arc = Array.from({ length: 25 }, (_, i): [number, number] => { const angle = mix(-last, last, i / 24); return [r * sin(angle), centre - r * cos(angle)]; });
    const [x, z] = arc[24];
    const corner: [number, number][] = [[x, z], [z, x]];
    return [0, 1, 2, 3].flatMap((side) => (cut ? [arc, corner] : [arc]).map((line) => line.map(([x, z]) => quarterTurns(x, z, side))));
  };
}

/** The sides of a many-sided slab. Each is straight, or an arc that bows out like a petal, or in. */
export function many({ half, sides, bow }: Pick<Extract<Abacus, { plan: 'many' }>, 'half' | 'sides' | 'bow'>): Plan {
  const step = (2 * PI) / sides;
  const slope = tan(step / 2);
  const out = min(bow, (0.95 * half * slope) / (1 + 0.95 * slope)); // at most a half circle
  const corner = (half - out) * slope; // how far each is from the middle of its side
  const cells = bow ? max(6, 2 * ceil(48 / sides)) : 1;
  const side = Array.from({ length: cells + 1 }, (_, i): [number, number] => {
    const a = (2 * i) / cells - 1;
    if (!bow) return [a * corner, half];
    const radius = (corner * corner + out * out) / (2 * abs(out));
    const angle = a * 2 * atan(abs(out) / corner);
    return [radius * sin(angle), half - sign(out) * radius * (1 - cos(angle))];
  });
  const all = Array.from({ length: sides }, (_, k) => side.map(([x, z]): [number, number] => [x * cos(k * step) + z * sin(k * step), z * cos(k * step) - x * sin(k * step)]));
  all.forEach((side, k) => (side[0] = all.at(k - 1)!.at(-1)!)); // the same number for number, or there would be a gap
  return (by) => all.map((side) => side.map(([x, z]) => [x * (1 + by / half), z * (1 + by / half)]));
}

const quarterTurns = (x: number, z: number, turns: number): [number, number] => [[x, z], [z, -x], [-x, -z], [-z, x]][turns] as [number, number];

/** What an abacus looks like from above, and how far the middle of its nearest side is from the axis. */
export const planOf = (abacus: Abacus): { plan: Plan; near: number; deep: number; half: number } => {
  if (abacus.plan === 'concave') return { plan: concave(abacus), near: abacus.half - abacus.curve, half: abacus.half - abacus.curve, deep: abacus.half - abacus.curve };
  const { half } = abacus;
  if (abacus.plan === 'many') return { plan: many(abacus), near: half, half, deep: half };
  const deep = abacus.plan === 'oblong' ? abacus.deep : half;
  return { plan: (out) => rectangle(half + out, deep + out), near: min(half, deep), half, deep };
};

/** Sweep the outline of a molding round a plan, with mitred corners. It counts from the plan outward. */
export function sweep(plan: Plan, run: Run): Mesh {
  const [first, last] = [run[0], run.at(-1)!];
  const walls = run.map(([out]) => plan(out));
  const straight = walls[0][0].length === 2;
  /** The way from the left end of a side to its right one. */
  const along = walls[0].map(([[x0, z0], [x1, z1]], k) => (walls[0].length === 4 ? [1 - (k % 2), k % 2] : [(x1 - x0) / hypot(x1 - x0, z1 - z0), (z1 - z0) / hypot(x1 - x0, z1 - z0)]));
  const lids = [first, last].map(([out, y], top) =>
    plan(out).map((side) => patch(side.length - 1, 1, (i, j) => (j === top ? [0, y, 0] : [side[i][0], y, side[i][1]]), lid)),
  );
  return merge([
    ...lids[0],
    ...walls[0].map((side, k) =>
      patch(side.length - 1, run.length - 1, (i, j) => [walls[j][k][i][0], run[j][1], walls[j][k][i][1]],
        straight && !isCurved(run) ? { lay: 'flat', rule: ([x, y, z]) => [x * along[k][0] + z * along[k][1], y] } : level),
    ),
    ...lids[1],
  ]);
}
