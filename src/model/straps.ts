// Straight straps that cross on a slant, go over and under each other by turns, and turn back at the edges of their field, as in the
// Alhambra. They run from crossing to crossing on a grid. Each piece is a strap from where it is under another to where it is next.
import { evenly, type Flat, type Piece } from './flat.ts';
import { mix, smooth } from './math.ts';

const { abs, ceil, hypot, max } = Math;

export interface Lattice {
  /** The field: half of its width lies on either side of 0, and its height counts from 0. */
  wide: number;
  high: number;
  /** How many times its straps cross from side to side, and from edge to edge. */
  columns: number;
  rows: number;
  /** Width of the straps, and size of the squares in the gaps, as shares of the room for them. */
  thick: number;
  eyes: number;
  relief: number;
  /** Does it go on to the left and right? Then this is one step of it. */
  endless: boolean;
}

type Node = [i: number, j: number];

export function lattice({ wide, high, columns, rows, thick, eyes, relief, endless }: Lattice): (Piece & { lobe: number })[] {
  // Half the way from one crossing to the next on the same level. Where a strap turns back, its corner touches the edge.
  const [a, b] = [wide / 2 / (columns + (endless ? 0 : thick)), high / 2 / (rows + thick)];
  const long = hypot(a, b);
  const half = (thick * a * b) / long; // of a strap
  const over = 1.1 * ((half * long * long) / (2 * a * b)); // how far to each side of a crossing one lies over the other
  const at = ([i, j]: Node): Flat => [(i - columns) * a, (j + thick) * b];

  /** The way along a strap to where it crosses the next one. */
  const walk = ([i, j]: Node, dx: number, dy: number): Flat[] => {
    const way: Flat[] = [];
    for (;;) {
      [i, j] = [i + dx, j + dy];
      way.push(at([i, j]));
      const [side, edge] = [!endless && (i === 0 || i === 2 * columns), j === 0 || j === 2 * rows];
      if (!side && !edge) return way;
      if (side) dx = -dx;
      if (edge) dy = -dy;
    }
  };

  const pieces: Piece[] = [];
  const first = endless ? 0 : 1;
  for (let i = first; i < 2 * columns; i++) {
    for (let j = 1; j < 2 * rows; j++) {
      const name = `${String(i).padStart(2, '0')}-${j}`;
      if ((i + j) % 2) {
        // Those that rise to the right are on top in every second column, which makes them go over and under by turns.
        const up = i % 2 ? 1 : -1;
        pieces.push(strap(`strap-${name}`, walk([i, j], -1, -up).reverse(), at([i, j]), walk([i, j], 1, up), half, over, relief));
      } else if (eyes) {
        const [x, y] = at([i, j]);
        const size = eyes * (1 - thick);
        pieces.unshift({
          name: `eye-${name}`,
          rows: [0, 0.5, 1],
          at: (s, t) => { const up = 2 * t - 1; return [x + s * size * a * (1 - abs(up)), y + size * b * up]; },
          relief: () => 0.6 * relief,
        });
      }
    }
  }
  return pieces.map((piece, lobe) => ({ ...piece, lobe }));
}

/** A strap that is on top at a crossing, and comes from under the one before and goes under the next. */
function strap(name: string, before: Flat[], middle: Flat, after: Flat[], half: number, over: number, relief: number): Piece {
  const path = [...before, middle, ...after];
  const far = [0];
  path.slice(1).forEach(([x, y], i) => far.push(far[i] + hypot(x - path[i][0], y - path[i][1])));
  const ways = path.slice(1).map(([x, y], i): Flat => [(x - path[i][0]) / (far[i + 1] - far[i]), (y - path[i][1]) / (far[i + 1] - far[i])]);
  // At each point, the way to its right edge. Where it turns, its edges meet in a corner.
  const right = path.map((_, i): Flat => {
    const [[u, v], [p, q]] = [ways[max(0, i - 1)], ways[i] ?? ways[i - 1]];
    const k = half / (1 + u * p + v * q);
    return [(v + q) * k, -(u + p) * k];
  });
  const [crossing, all] = [far[before.length], far.at(-1)!];
  // It has a row at every corner and wherever it begins to sink, and some between those, so that it bends with what it lies on.
  const stops = [...new Set([...far, over, crossing - over, crossing + over, all - over])].filter((d) => d >= 0 && d <= all).sort((a, b) => a - b);
  const rows = stops.flatMap((d, i) => (i ? evenly(ceil((d - stops[i - 1]) / 0.07)).slice(1).map((t) => mix(stops[i - 1], d, t) / all) : [0]));
  return {
    name,
    rows,
    at: (a, t) => {
      const d = t * all;
      const i = max(1, far.findIndex((end) => end >= d - 1e-9));
      const share = (d - far[i - 1]) / (far[i] - far[i - 1]);
      return [0, 1].map((q) => mix(path[i - 1][q], path[i][q], share) + a * mix(right[i - 1][q], right[i][q], share)) as Flat;
    },
    relief: (_, t) => {
      const away = abs(t * all - crossing);
      const end = (t * all < crossing ? crossing : all - crossing) - over;
      return relief * mix(1, 0.5, smooth(over, max(end, over + 1e-3), away));
    },
  };
}
