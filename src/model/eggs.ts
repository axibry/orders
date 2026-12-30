// Egg and dart: the carving of an Ionic echinus. It is laid out flat and then bent round the cushion.
import type { Solid } from './core.ts';
import { lineOf, beside, solidOf, type Flat, type Piece, type Place } from './flat.ts';
import { mix, smooth } from './math.ts';
import { turned, type Point } from './mesh.ts';
import type { Echinus } from './preset.ts';

const { PI, abs, cos, hypot, min, sin, sqrt } = Math;

/** The cushion's outline: a point `t` of the way up from its foot, some way out from its surface. */
export type Cushion = (t: number, out?: number) => [r: number, y: number];

export const cushionOf = ({ height, out }: Echinus, foot: number, y: number): Cushion => (t, by = 0) => {
  const [s, c] = [sin((t * PI) / 2), cos((t * PI) / 2)];
  const steep = hypot(height * s, out * c);
  return [foot + out * s + (by * height * s) / steep, y + height * (1 - c) - (by * out * c) / steep];
};

/** How deep the ground between the eggs lies. The eggs themselves reach up to the cushion's own surface. */
export const carved = ({ height, eggs }: Echinus) => (eggs ? min(0.06, 0.16 * height) : 0);

/** Every egg with its shell, and every dart between two of them. One egg faces the viewer. */
export function eggsOn(echinus: Echinus, cushion: Cushion): Solid[] {
  const { eggs: count } = echinus;
  if (!count) return [];
  const depth = carved(echinus);
  const step = (2 * PI) / count;
  // The sheet is as wide as one step, and as high as the cushion is from foot to top along its surface.
  const wide = step * cushion(0.7)[0];
  const outline = Array.from({ length: 33 }, (_, i) => cushion(i / 32));
  const high = outline.slice(1).reduce((sum, [r, y], i) => sum + hypot(r - outline[i][0], y - outline[i][1]), 0);
  const [, top] = outline[32];
  const place = (azimuth: number): Place => (x, y, out): Point => {
    const [r, height] = cushion(y / high, out - depth);
    const angle = azimuth + (x / wide) * step;
    return [r * sin(angle), min(height, top), r * cos(angle)]; // everything is cut off level with the top
  };

  const belly = 0.62 * high; // where eggs are widest
  /** Half the width of an oval at a height, down to its lower end. Above its belly it narrows only a little. */
  const oval = (y: number, half: number, low: number) => half * sqrt(1 - (y < belly ? ((belly - y) / (belly - low)) ** 2 : 0.3 * ((y - belly) / (high - belly)) ** 2));
  const rows = (steps: number) => Array.from({ length: steps + 1 }, (_, j) => j / steps);
  const [half, low] = [0.3 * wide, 0.1 * high];
  const height = (t: number) => mix(low, high, 1 - sqrt(1 - t * t) * (1 - 0.3 * t)); // rows crowd at the lower end, where it is round
  const egg: Piece = {
    name: 'egg',
    rows: rows(16),
    at: (a, t) => [a * oval(height(t), half, low), height(t)],
    relief: (a, t) => (depth + 0.01) * (oval(height(t), half, low) / half) * sqrt(1 - a * a),
  };
  // The shell goes down on the left of the egg, round below it, and up on its right.
  const [side, bottom] = [0.42 * wide, 0.02 * high];
  const round = (t: number): Flat => {
    const angle = (t - 0.5) * PI; // from the left, through the bottom, to the right
    return [side * sin(angle), belly - (belly - bottom) * cos(angle)];
  };
  const thick = 0.045 * wide;
  const upward = (t: number) => mix(belly, high + min(thick, 0.3 * (high - belly)), t); // a little too far, so that the cut goes all the way across
  const along = lineOf((t) => (t < 0 ? [-oval(upward(-t), side, bottom), upward(-t)] : t > 1 ? [oval(upward(t - 1), side, bottom), upward(t - 1)] : round(t)), -1, 2);
  const shell: Piece = {
    name: 'shell',
    rows: [-1, -0.75, -0.5, -0.25, ...rows(20), 1.25, 1.5, 1.75, 2],
    at: (a, t) => beside(along, t, thick * a),
    relief: (a) => 0.75 * depth * sqrt(1 - a * a),
  };
  // A narrow leaf that ends in an arrowhead.
  const dart: Piece = {
    name: 'dart',
    rows: rows(16),
    at: (a, t) => [a * wide * (0.075 * smooth(0, 0.16, t) - 0.055 * smooth(0.16, 0.34, t) + 0.025 * smooth(0.34, 1, t)), t * high],
    relief: (a) => 0.8 * depth * (1 - abs(a)),
  };
  return [egg, shell, dart].flatMap((piece, kind) => {
    const mesh = solidOf(piece, place(kind === 2 ? step / 2 : 0), 0.02, 6);
    return Array.from({ length: count }, (_, i): Solid => ({ name: `echinus/${piece.name}-${String(i).padStart(2, '0')}`, source: 'echinus.eggs', lobe: 3 * i + kind, mesh: turned(mesh, i * step) }));
  });
}
