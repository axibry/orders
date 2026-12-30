// The flower in the middle of each side of an abacus: petals round a button, and as many behind them that show in the gaps.
import type { Solid } from './core.ts';
import { boss, solidOf, type Piece, type Place } from './flat.ts';
import { mix, smooth } from './math.ts';
import { turned } from './mesh.ts';
import type { Flower } from './preset.ts';

const { PI, abs, cos, sin, sqrt } = Math;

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
