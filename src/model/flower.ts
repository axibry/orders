// The flower in the middle of each side of an abacus: petals round a button, and as many behind them that show in the gaps. And a rosette
// that is cut into a face.
import type { Solid } from './core.ts';
import { boss, dome, evenly, solidOf, type Flat, type Piece, type Place } from './flat.ts';
import { mix, smooth } from './math.ts';
import { merge, patch, turned, type Mesh } from './mesh.ts';
import type { Flower } from './preset.ts';

export const HOLLOW = 8; // cells across a petal of a rosette
const { PI, abs, cos, floor, sin, sqrt } = Math;

/** One flower for each of the `sides`. Its middle is at height `y`, `out` from the axis. Its button goes `deep` into the abacus, and the petals stand free. */
export function flowers({ size, petals }: Flower, y: number, out: number, deep: number, sides: number): Solid[][] {
  const place: Place = (across, up, height) => [across, y + up, out + height];
  const layer = (first: number, behind: number) => Array.from({ length: petals }, (_, i) => solidOf(petal(size, petals, ((i + first) / petals) * 2 * PI, behind), place, 0));
  const solids = [
    ...layer(0.5, 0.1).map((mesh, i) => ({ name: `petal-${petals + i}`, lobe: 0, mesh })),
    ...layer(0, 0).map((mesh, i) => ({ name: `petal-${i}`, lobe: 1 + i, mesh })),
    { name: 'button', lobe: 1 + petals, mesh: boss([0, 0], 0.24 * size, 0.3 * size, place, deep) },
  ];
  return Array.from({ length: sides }, (_, side) => solids.map(({ name, lobe, mesh }): Solid => ({ name: `abacus/flower-${side}/${name}`, source: 'abacus.flower', lobe, mesh: turned(mesh, (side * 2 * PI) / sides) })));
}

/** A thin petal that points along `angle`, clockwise from the top. It is hollow, and turns back at its tip. */
function petal(size: number, count: number, angle: number, behind: number): Piece {
  const half = 0.68 * size * sin(PI / count); // so wide that neighbours just touch
  const relief = (a: number, t: number) => size * (0.1 + 0.22 * sin(PI * mix(0.1, 0.95, t)) - behind) + 0.35 * half * abs(a) ** 1.7 * sin(PI * t);
  return {
    name: 'petal',
    rows: [...Array.from({ length: 10 }, (_, j) => j / 16), ...Array.from({ length: 9 }, (_, j) => 1 - 0.375 * (1 - sin(((j / 8) * PI) / 2)))],
    at: (a, t) => {
      const [across, along] = [a * half * mix(0.45, 1, smooth(0, 0.6, t)) * sqrt(1 - smooth(0.55, 1, t) ** 2), size * mix(0.12, 1, t)];
      return [along * sin(angle) + across * cos(angle), along * cos(angle) - across * sin(angle)];
    },
    relief,
    back: (a, t) => relief(a, t) - mix(0.1, 0.02, t) * size,
  };
}

/**
 * A face with a rosette cut into it, so that nothing stands out. Each petal is a hollow, and the edges between them lie in the face. The
 * edge of the face is given by points all round the rosette, clockwise from the top: `HOLLOW` of them for each petal, the first at its left side.
 */
export function rosette(radius: number, petals: number, deep: number, edge: Flat[], place: Place): Mesh {
  const spot = (a: number, petal: number, t: number): Flat => {
    const [angle, far] = [((2 * petal + a) * PI) / petals, t * radius * mix(0.84, 1, dome(a))];
    return [far * sin(angle), far * cos(angle)];
  };
  const along = evenly(12).map((t) => sin((t * PI) / 2)); // closer together toward the tip, where the hollow is steep
  const at = ([x, y]: Flat, height = 0) => place(x, y, height);
  return merge([
    ...Array.from({ length: petals }, (_, petal) => patch(HOLLOW, 12, (i, j) => {
      const [a, t] = [(2 * i) / HOLLOW - 1, along[j]];
      return at(spot(a, petal, t), -deep * dome(a) * smooth(0, 0.7, t) * dome(smooth(0.7, 1, t)));
    })),
    patch(edge.length, 1, (i, j) => at(j ? edge[i % edge.length] : spot((2 * (i % HOLLOW)) / HOLLOW - 1, floor(i / HOLLOW), 1)), { wrap: true, lay: 'flat', rule: ([x, , z]) => [x, z] }),
  ]);
}
