// What falls from an abacus over whatever is below. Leaves hang from its edge and are built upside down. Nothing else holds them up, so
// each has a wall of stone behind it. Posts stand there too. The foliage that falls along its corners has a file of its own, `fronds.ts`.
import type { Core, Solid } from './core.ts';
import { solidOf, type Piece } from './flat.ts';
import { fronds } from './fronds.ts';
import { leaf } from './leaf.ts';
import { clamp, mix } from './math.ts';
import { turned, type Mesh } from './mesh.ts';
import type { Falls } from './preset.ts';
import { fitLeaf, type Fit, type Slot } from './shape.ts';
import type { Volute } from './spiral.ts';

/** What falls from an abacus, built upside down, so that heights count down from the underside of that. */
export interface Falling {
  kind: Falls['kind'];
  /** The solids of one leaf or one scroll in each list. */
  attached: Solid[][];
  /** Leaves are alike, so one fit serves them all. */
  leaf?: { azimuths: number[]; fit: Fit };
  /** The scroll at the left of the front, laid out flat with what is carved beside it. The others are its copies. */
  volute?: Volute;
}

const STEPS = 240;
const CLEAR = 0.015; // between a leaf and what it falls over
const EASE = 0.2; // how gently it lays itself on that
const ROOTS = 0.08; // how far down foliage is rooted in a neck
const { PI, ceil, floor, hypot, max, min, sin, sqrt } = Math;

/** Build what falls from an abacus. `below` gives everything under it. */
export function fallsFrom(falls: Falls, hem: NonNullable<Core['hem']>, below: () => Mesh[], seed: number): Falling {
  if (falls.kind === 'leaves') return leaves(falls, hem, below(), seed);
  if (falls.kind === 'posts') return posts(falls, hem.edge(0));
  const rise = min(falls.rise, falls.drop / 2);
  // Their roots go a little further down than the height at which they spring. They lie within the neck, so it counts where that is narrowest.
  const reach = outlineOf(below(), hem.y, 2 * rise);
  const neck = min(...reach.slice(STEPS / 2 + 4, ceil((STEPS / 2) * (1 + ROOTS / rise))));
  return { kind: 'scrolls', ...fronds({ ...falls, rise }, hem.edge(0), neck) };
}

function leaves(falls: Extract<Falls, { kind: 'leaves' }>, { y: top, edge }: NonNullable<Core['hem']>, below: Mesh[], seed: number): Falling {
  const { count, offset, drop, inset, sway, deep } = falls;
  const azimuths = Array.from({ length: count }, (_, i) => ((i + offset) / count) * 2 * PI);
  // Their feet have to lie under the abacus, from one side to the other. All of them hang at the same distance from the axis.
  const reach = (wide: number) => min(...azimuths.flatMap((azimuth) => [-1, -0.5, 0, 0.5, 1].map((side) => edge(azimuth + side * wide * falls.base)))) - inset;
  const wide = min(falls.wide / 2 / max(0.3, reach(0)), (0.97 * PI) / count);
  const from = max(0.3, reach(wide));

  const depth = 1.5 * drop;
  const cell = depth / STEPS;
  const seats = over(outlineOf(below, top, depth), ceil(0.05 / cell)).map((r, i) => {
    const free = from - sway * sin((PI * min(1.1 * drop, i * cell)) / (1.1 * drop)) ** 2;
    return (free + r + CLEAR + hypot(free - r - CLEAR, EASE)) / 2;
  });
  const seat = (y: number) => { const at = clamp(y / depth) * STEPS; const i = min(STEPS - 1, floor(at)); return mix(seats[i], seats[i + 1], at - i); };
  // The stone behind them spreads toward the abacus in an arch.
  const arch = min(0.4 * drop, 0.45);
  const core = (y: number) => max(0.05, seat(y) - deep - (y < arch ? arch * (1 - sqrt(1 - (1 - y / arch) ** 2)) : 0));
  const slots = azimuths.map((azimuth, i): Slot => ({
    name: `falls/leaf-${i}`,
    source: 'abacus.falls',
    azimuth,
    halfAngle: wide,
    foot: 0,
    level: 0,
    top: drop,
    seat,
    core,
    steepness: () => 1,
    limit: () => Infinity,
    press: () => 1,
  }));
  const fit = fitLeaf(slots[0], falls);
  return { kind: 'leaves', attached: slots.map((slot, i) => leaf(slot, falls, seed + i, fit)), leaf: { azimuths, fit } };
}

/** One stands under each corner. */
function posts({ drop, inset, wide }: Extract<Falls, { kind: 'posts' }>, half: number): Falling {
  const side = half - inset;
  const post: Piece = { name: 'post', rows: [0, 1], at: (a, t) => [side - wide / 2 + (a * wide) / 2, drop * t], relief: () => 0 };
  const mesh = solidOf(post, (x, y, out) => [x, y, side + out], wide, 1, 'upright');
  return { kind: 'posts', attached: Array.from({ length: 4 }, (_, i) => [{ name: `falls/post-${i}`, source: 'abacus.falls', smooth: true, mesh: turned(mesh, (i * PI) / 2) }]) };
}

/** How far from the axis these meshes reach at each step of the way down from a height. */
function outlineOf(meshes: Mesh[], top: number, depth: number) {
  const reach = new Float64Array(STEPS + 1);
  for (const { positions: p, indices } of meshes) {
    for (let t = 0; t < indices.length; t += 3) {
      for (let e = 0; e < 3; e++) {
        let [a, b] = [3 * indices[t + e], 3 * indices[t + ((e + 1) % 3)]];
        if (p[a + 1] < p[b + 1]) [a, b] = [b, a]; // from the upper end to the lower one
        const [from, to] = [((top - p[a + 1]) / depth) * STEPS, ((top - p[b + 1]) / depth) * STEPS];
        if (to < 0.01 || from > STEPS) continue; // what goes no further down than the underside belongs to the abacus
        // Count each point for the steps on both sides of it, so that nothing slips through between two.
        for (let i = max(0, floor(from)); i <= min(STEPS, ceil(to)); i++) {
          const k = clamp((i - from) / (to - from || 1));
          reach[i] = max(reach[i], hypot(mix(p[a], p[b], k), mix(p[a + 2], p[b + 2], k)));
        }
      }
    }
  }
  return reach;
}

/** A smooth line that goes over an uneven one and never under it. */
function over(line: Float64Array, wide: number): number[] {
  const near = (list: ArrayLike<number>, i: number, reach: number) => Array.from({ length: 2 * reach + 1 }, (_, k) => list[clamp(i - reach + k, 0, list.length - 1)]);
  const highest = Array.from(line, (_, i) => max(...near(line, i, 2 * wide)));
  const evened = (list: number[]) => list.map((_, i) => near(list, i, wide).reduce((sum, x) => sum + x, 0) / (2 * wide + 1));
  return evened(evened(highest));
}
