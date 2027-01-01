// A ribbon that runs down and up again in loops like the letter U, as round the necks of the columns in the Court of the Lions. Straps
// cross on it, rounds run along its edges, and a stem stands in each loop.
import { beside, dome, evenly, lineOf, type Flat, type Piece } from './flat.ts';
import type { Frieze } from './preset.ts';
import { lattice } from './straps.ts';

const { PI, cos, max, min, round, sin } = Math;

/** One loop, laid out flat. It is as `high` as the frieze, and its middle lies at 0. `step` is the way from one to the next. */
export function ribbon({ wide, slot, edge, rows, thick, eyes, stem, relief }: Extract<Frieze, { kind: 'ribbon' }>, step: number, high: number): (Piece & { lobe: number })[] {
  const broad = min((wide * step) / 2, 0.6 * high); // of the ribbon
  const room = slot * (step - 2 * broad); // inside the loop
  const middle = (room + broad) / 2; // from the middle of the loop to that of the ribbon
  const deep = min(middle, 0.95 * high - broad / 2); // a half circle at the foot, or flatter if there is no room
  const turns = deep + broad / 2; // the height at which it begins to turn
  const down = high - turns;
  const long = 2 * down + (PI * (middle + deep)) / 2;
  const line = lineOf((t): Flat => {
    const [s, left] = [t * long, (1 - t) * long];
    if (s < down) return [-middle, high - s];
    if (left < down) return [middle, high - left];
    const angle = (2 * (s - down)) / (middle + deep);
    return [-middle * cos(angle), turns - deep * sin(angle)];
  }, 0, 1);
  const [to, from] = [down / long, 1 - down / long];
  const along = [...evenly(10).map((t) => t * to), ...evenly(16).slice(1, -1).map((t) => to + t * (from - to)), ...evenly(10).map((t) => from + t * to)];
  const [ground, rim] = [0.45 * relief, edge * broad];

  const pieces: Piece[] = [{ name: 'ribbon', rows: along, at: (a, t) => beside(line, t, (a * broad) / 2), relief: () => ground }];
  if (rows) {
    const inside = 0.96 * (broad - 2 * rim);
    const half = inside / 2 / (rows + thick); // from a crossing to the next on the same level, up or down. They cross at right angles
    const columns = max(1, round(long / 2 / half - thick));
    pieces.push(...lattice({ wide: long, high: inside, columns, rows, thick, eyes, relief: 0.45 * relief, endless: false }).map((piece): Piece => ({
      ...piece,
      at: (a, t) => { const [x, y] = piece.at(a, t); return beside(line, 0.5 + x / long, inside / 2 - y); },
      relief: (a, t) => ground + piece.relief(a, t),
    })));
  }
  if (edge) for (const way of [-1, 1]) pieces.push({ name: way < 0 ? 'edge-inside' : 'edge-outside', rows: along, at: (a, t) => beside(line, t, (way * (broad - rim)) / 2 + (a * rim) / 2), relief: (a) => relief * (0.6 + 0.4 * dome(a)) });
  if (stem) {
    const foot = min(0.9 * high, turns - deep + broad / 2 + 0.35 * room);
    pieces.push({ name: 'stem', rows: evenly(12), at: (a, t) => [(a * stem * room) / 2, foot + (high - foot) * t], relief: (a) => relief * (0.6 + 0.4 * dome(a)) });
  }
  return pieces.map((piece, lobe) => ({ ...piece, lobe }));
}
