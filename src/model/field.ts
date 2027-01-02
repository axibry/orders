// A field laid out flat, which ornament is to fill: any shape that is alike on both sides of x = 0. Circles find room in it.
import type { Flat } from './flat.ts';
import { clamp, mix } from './math.ts';

const { abs, ceil, floor, max, min, sqrt } = Math;
export const hypot = (x: number, y: number) => sqrt(x * x + y * y); // many times faster than the one in Math
export const apart = ([x, y]: Flat, [u, v]: Flat) => hypot(x - u, y - v);

/** It is alike on both sides of x = 0, and so is what fills it. */
export interface Field {
  /** How far a point lies inside its edge. Below 0 it lies outside. */
  inside(x: number, y: number): number;
  /** It lies between these heights, and reaches so far to each side. */
  low: number;
  high: number;
  half: number;
  /** Where stems spring from its edge, on the right side or in the middle. */
  roots: Flat[];
}

/** How far a point lies inside any of some closed outlines that do not overlap. Below 0 it lies outside all of them. */
export function within(outlines: Flat[][]) {
  // This runs for thousands of points, so each side is laid down as plain numbers: where it begins, how far it goes, and 1 over the square of its length.
  const shapes = outlines.map((outline) => {
    const sides = Float64Array.from(outline.flatMap(([x, y], i) => {
      const [u, v] = outline.at(i - 1)!;
      return [u, v, x - u, y - v, 1 / ((x - u) ** 2 + (y - v) ** 2 || 1)];
    }));
    const [xs, ys] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
    return { sides, x0: min(...xs), x1: max(...xs), y0: min(...ys), y1: max(...ys) };
  });
  return (x: number, y: number) => {
    let nearest = Infinity;
    let inside = false;
    for (const { sides, x0, x1, y0, y1 } of shapes) {
      const beyond = max(x0 - x, x - x1, 0), above = max(y0 - y, y - y1, 0);
      if (beyond * beyond + above * above >= nearest) continue;
      for (let k = 0; k < sides.length; k += 5) {
        const px = x - sides[k], py = y - sides[k + 1], dx = sides[k + 2], dy = sides[k + 3];
        const t = (px * dx + py * dy) * sides[k + 4];
        const s = t < 0 ? 0 : t > 1 ? 1 : t;
        const u = px - s * dx, v = py - s * dy;
        const far = u * u + v * v;
        if (far < nearest) nearest = far;
        if (py < 0 !== py < dy && px < (py * dx) / dy) inside = !inside;
      }
    }
    return inside ? sqrt(nearest) : -sqrt(nearest);
  };
}

/** The size of the cells in which a field is searched: so many across its shorter side, or fewer if the other is very long. */
export const cellOf = ({ low, high, half }: Field, across: number) => max(min(half, high - low), max(half, high - low) / 30) / across;

/** The same field, but how far inside a point lies is read from a table, because it will be asked for many times. */
export function tabled(field: Field): Field {
  const { inside, low, high, half, roots } = field;
  const cell = cellOf(field, 40);
  const [across, up] = [ceil(half / cell) + 1, ceil((high - low) / cell) + 1];
  const table = Float64Array.from({ length: (across + 1) * (up + 1) }, (_, k) => inside((k % (across + 1)) * cell, low + floor(k / (across + 1)) * cell));
  return {
    low, high, half, roots,
    inside(x, y) {
      const [u, v] = [clamp(abs(x) / cell, 0, across - 1e-6), clamp((y - low) / cell, 0, up - 1e-6)];
      const [i, j] = [floor(u), floor(v)];
      const k = j * (across + 1) + i;
      // Beyond the table it only gets further out.
      const beyond = max(0, abs(x) - half, low - y, y - high);
      return mix(mix(table[k], table[k + 1], u - i), mix(table[k + across + 1], table[k + across + 2], u - i), v - j) - beyond;
    },
  };
}

export interface Circle {
  centre: Flat;
  radius: number;
}
