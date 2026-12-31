// A volute, laid out flat: a band that comes from somewhere and winds clockwise into an eye. Its mirror image winds the other way.
//
// The outer edge of the band is the spiral r(t) = eye + (radius - eye) (1 - t)^power, with t from 0 at its outer end to 1 at the
// eye. One turn further in, the same spiral is the band's inner edge. A raised edge runs along the outer one. Its inner side is
// a spiral of its own, so that it narrows on the way in. Volutes drawn with a compass come close to this formula: turns 3.6
// and power 2.9 to those of the temple on the Ilissus (James Stuart and Nicholas Revett, The Antiquities of Athens, vol. 1,
// ch. 2, pl. 7), turns 2.5 and power 1.5 to those of Neandria.
import { beside, boss, curve, lineOf, solidOf, type Flat, type Line, type Piece, type Place } from './flat.ts';
import { mix } from './math.ts';
import { merge, type Mesh } from './mesh.ts';
import type { Spiral } from './preset.ts';

/** Where a line sets out, and which way: an angle up from level. It keeps to that for a share `hold` of its length, more or less, and runs the way it arrives for a share `settle`. */
export interface Start {
  from: Flat;
  way: number;
  hold?: number;
  settle?: number;
}

export interface Volute {
  eye: Flat;
  look: Spiral;
  /** Both edges of the band. The outer one starts at -1, becomes a spiral at 0 and meets the eye at 1. The inner one runs from -1 to 0, where it joins the second turn. */
  outer: Line;
  inner: Line;
  /** How far the spiral gets in one turn, on the scale of the outer edge. */
  turn: number;
  /** Radius of the eye, up to the middle of the raised edge that goes round it. */
  hub: number;
  /** How deep the channel is where it is deepest. */
  depth: number;
  channel: Piece;
  /** The rounds of the raised edge, from the outermost in. Each runs along both edges of the band. */
  edges: Piece[][];
  /** The leaves that are laid out beside it on the same sheet. */
  leaves?: Piece[];
}

const TURN = 72; // rows of the mesh for each turn, or fewer if it is small
const LEAD = 24; // and for the way there
const LAST = 0.3; // width of the raised edge at the eye, as a share of its first
const { PI, atan2, ceil, cos, hypot, max, min, sin, sqrt } = Math;

/** The bare spiral around 0, 0, for a band that comes in along `way`, and how far its first turn reaches to each side. */
export function spiralOf({ radius, turns, power, eye }: Spiral, way: number) {
  const hub = eye * radius;
  const out = (t: number) => hub + (radius - hub) * max(0, 1 - t) ** power;
  const closing = (t: number) => (power * (radius - hub) * max(0, 1 - t) ** (power - 1)) / (2 * PI * turns);
  const start = -way - atan2(closing(0), radius); // clockwise from the top, and such that the band comes in without a kink
  const angle = (t: number) => start + 2 * PI * turns * t;
  const at = (t: number): Flat => [out(t) * sin(angle(t)), out(t) * cos(angle(t))];
  const heading = (t: number) => -angle(t) - atan2(closing(t), out(t));
  const right = (t: number): Flat => [-sin(angle(t)), -cos(angle(t))];
  const [xs, ys] = [0, 1].map((q) => Array.from({ length: 97 }, (_, i) => at(i / 96 / turns)[q]));
  return { hub, at, heading, right, reach: { left: -min(...xs), right: max(...xs), down: -min(...ys), up: max(...ys) } };
}

/** A volute around `eye`. The band comes in along `way`, from where its two edges start. Its channel is at most `deepest` deep. */
export function voluteOf(look: Spiral, eye: Flat, way: number, deepest: number, starts: { outer: Start; inner: Start }): Volute {
  const spiral = spiralOf(look, way);
  const turn = 1 / look.turns;
  const steps = min(TURN, 90 * sqrt(look.radius));
  const wide = look.edge * look.radius;
  const last = min(LAST * wide, 0.4 * spiral.hub);
  const edge = (t: number): Flat => { const [x, y] = spiral.at(t); return [eye[0] + x, eye[1] + y]; };
  const first = leading(starts.outer, edge(0), spiral.heading(0));
  const outer: Line = { at: (t) => (t < 0 ? first.at(t) : edge(t)), right: (t) => (t < 0 ? first.right(t) : spiral.right(t)) };
  const inner = leading(starts.inner, edge(turn), spiral.heading(turn));
  /** Width of the raised edge along both. On the way there it is the same on either side at first. */
  const onOuter = (t: number) => mix(last, wide, max(0, 1 - max(0, t)) ** look.power);
  const onInner = (t: number) => mix(onOuter(turn), wide, -t);

  /** Both sides of the channel, which lie under the middle of the raised edges. */
  const sides = (t: number) => [beside(outer, t, onOuter(t) / 2), t < 0 ? beside(inner, t, onInner(t) / 2) : beside(outer, t + turn, onOuter(t + turn) / 2)];
  const across = (t: number) => { const [[x0, y0], [x1, y1]] = sides(t); return hypot(x1 - x0, y1 - y0); };
  const lead = Array.from({ length: LEAD }, (_, j) => j / LEAD - 1);
  const widest = max(...[...lead, 0].map(across));
  const depth = min(look.hollow * widest, deepest); // below 0 if it bulges
  const winding = (to: number) => Array.from({ length: ceil(steps * look.turns * to) + 1 }, (_, j) => j / (steps * look.turns));
  const channel: Piece = {
    name: 'channel',
    rows: [...lead, ...winding(1)],
    at: (a, t) => { const [[x0, y0], [x1, y1]] = sides(t); return [mix(x0, x1, (1 + a) / 2), mix(y0, y1, (1 + a) / 2)]; },
    relief: (a, t) => ((-depth * across(t)) / widest) * (1 - a ** 4), // a flat floor with steep sides
  };
  const edges = Array.from({ length: look.rounds }, (_, k) => {
    const round = (line: Line, width: (t: number) => number, rows: number[]): Piece => ({
      name: `edge-${k + 1}`,
      rows,
      at: (a, t) => beside(line, t, (width(t) * (k + (1 + a) / 2)) / look.rounds),
      relief: (a, t) => (0.9 * width(t) * sqrt(1 - a * a)) / 2 / look.rounds,
    });
    return [round(outer, onOuter, [...lead, ...winding(1 + turn)]), round(inner, onInner, [...lead, 0])];
  });
  return { eye, look, outer, inner, turn, hub: spiral.hub - last / 2, depth: max(0, depth), channel, edges };
}

/** What a volute is made of, `thick` below the surface it is laid on. Its channel has so many cells `across`. */
export const solidsOf = ({ eye, hub, look, channel, edges }: Volute, place: Place, thick: number, across = 12): { name: string; mesh: Mesh }[] => [
  { name: 'channel', mesh: solidOf(channel, place, thick, across) },
  { name: 'eye', mesh: boss(eye, hub, look.boss * hub, place, thick) },
  ...edges.map((pieces) => ({ name: pieces[0].name, mesh: merge(pieces.map((piece) => solidOf(piece, place, thick))) })),
];

/** A line from -1 to 0 that sets out one way and arrives another. */
export function leading({ from, way, hold = 0.42, settle = 0.42 }: Start, to: Flat, arrives: number): Line {
  const far = hypot(to[0] - from[0], to[1] - from[1]);
  const out: Flat = [from[0] + hold * far * cos(way), from[1] + hold * far * sin(way)];
  const back: Flat = [to[0] - settle * far * cos(arrives), to[1] - settle * far * sin(arrives)];
  return lineOf((t) => curve(from, out, back, to, t + 1), -1, 0);
}
