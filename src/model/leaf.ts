// The one leaf function: it fills a slot with a leaf of a given look, as closed solids.
import { acanthus, faceOf } from './acanthus.ts';
import type { Solid } from './core.ts';
import { clamp, mix, random, type RZ } from './math.ts';
import { merge, patch, turned, type Lay, type Mesh, type Middle, type Middles, type Point } from './mesh.ts';
import { ARC, edgeOf, fitLeaf, hangs, isCut, isEnd, isRimmed, LATEST_TURN, type Fit, type LeafShape, type Look, type Row, type Slot } from './shape.ts';

const ACROSS = 14;

type Columns = (row: Row) => number[];
const even = (from: number, to: number, cells: number) => Array.from({ length: cells + 1 }, (_, i) => mix(from, to, i / cells));

/** From one side of a leaf to the other, closer together where its edge is round. */
const columns = (halfWidth: number, round: number) => {
  const edge = Math.min(round, halfWidth * 0.5) / Math.max(halfWidth, 1e-9);
  const left = ARC.map((d) => -1 + d * edge);
  return [...left, ...even(-1 + edge, 1 - edge, ACROSS).slice(1, -1), ...left.map((u) => -u).reverse()];
};

/** Points `u` across a row, on the way from one side of the leaf (-1) to the other (1). */
const onLeaf = (rows: Row[], spread: (row: Row) => number, at: (row: Row, u: number) => RZ, across: Columns) => {
  const us = rows.map(across);
  return (i: number, j: number): Point => {
    const [r, y] = at(rows[j], us[j][i]);
    const angle = us[j][i] * spread(rows[j]);
    return [r * Math.sin(angle), y, r * Math.cos(angle)];
  };
};

/** Wrap a face and a back into one closed solid that spreads `spread(row)` to either side. Shading lines run along the leaf. */
function shell(rows: Row[], spread: (row: Row) => number, face: (row: Row, u: number) => RZ, back: (row: Row, u: number) => RZ, round: number) {
  const across: Columns = (row) => columns(spread(row) * row.r, round);
  const [front, rear] = [face, back].map((at) => onLeaf(rows, spread, at, across));
  const [nu, nv] = [across(rows[0]).length - 1, rows.length - 1];
  return merge([
    patch(nu, nv, front, { lay: 'face' }),
    patch(nu, nv, rear, { flip: true, lay: 'back' }),
    patch(nu, 1, (i, j) => (j ? front(i, 0) : rear(i, 0))),
  ]);
}

/** How far across a leaf the hollow inside its rim goes. */
const hollowOf = ({ width, inside, shoulder }: Row) => (width ? Math.min(inside / width, shoulder) : 0);

/** The same for a leaf with a border round its face, or one that is cut off square. It has hard edges between its pieces. */
function pieces({ look, rows, at, spine }: LeafShape) {
  const [cut, rimmed] = [isCut(look), isRimmed(look)];
  const [nose, edge] = [cut ? ARC.length - 1 : 0, ARC.length - 1];
  const all: Columns = (row) => {
    const [side, hollow] = [row.shoulder, rimmed ? hollowOf(row) : row.shoulder];
    const left = [...ARC.map((d) => -1 + d * (1 - side)), ...(rimmed ? even(-side, -hollow, 3).slice(1) : [])];
    return [...left, ...even(-hollow, hollow, ACROSS).slice(1, -1), ...left.map((u) => -u).reverse()];
  };
  const [front, rear] = ([1, -1] as const).map((side) => onLeaf(rows, (row) => row.spread, (row, u) => at(row, u, side), all));
  const [nu, nv] = [all(rows[0]).length - 1, rows.length - 1 - nose];
  /** Part of the face or the back, between two columns. */
  const strip = (from: number, to: number, lay: Lay, onBack = false) => patch(to - from, nv, (i, j) => (onBack ? rear : front)(from + i, j), { lay, flip: onBack });
  /** The border on one side. It is too narrow for lines that run over the whole leaf, so it has its own, which follow it round the arch. */
  const border = (from: number, to: number) =>
    patch(to - from, nv, (i, j) => front(from + i, j), {
      rule: (_, i, j) => {
        const [row, u] = [rows[j], Math.abs(all(rows[j])[from + i])];
        const beyond = clamp(1 - ((1 - row.s) * spine.length) / look.rim); // past the crown of the arch, the border goes all the way across
        const out = mix((u - hollowOf(row)) / (1 - hollowOf(row)), 1, beyond);
        return [(out - 0.5) * look.rim, 0];
      },
    });
  /** The narrow side of a leaf that is cut off square. Its lines run along it as well, counted from the middle, until it bends round to the end. */
  const flank = (column: number, f: (i: number, j: number) => Point) => {
    const bend = clamp(rows.findIndex(({ s }) => s >= look.widest), 1, nv - 1);
    const rule = ([x, y, z]: Point, i: number, j: number): [number, number] => {
      const middle = front(column, j);
      return [Math.sign(i - edge) * Math.hypot(x - middle[0], y - middle[1], z - middle[2]), 0];
    };
    return [patch(2 * edge, bend, f, { lay: 'side', rule }), patch(2 * edge, nv - bend, (i, j) => f(i, bend + j), { lay: 'end' })];
  };
  const [side, inner] = [cut ? edge : 0, edge + 3];
  return merge([
    ...(rimmed ? [border(side, inner), strip(inner, nu - inner, 'hollow'), border(nu - inner, nu - side)] : [strip(side, nu - side, 'face')]),
    strip(side, nu - side, 'back', true),
    ...(cut
      ? [
          ...flank(0, (i, j) => (i < edge ? rear(edge - i, j) : front(i - edge, j))),
          ...flank(nu, (i, j) => (i < edge ? front(nu - edge + i, j) : rear(nu + edge - i, j))),
          patch(nu, 2 * nose, (i, j) => (j < nose ? front(i, nv + j) : rear(i, nv + 2 * nose - j)), { lay: 'end' }),
        ]
      : []),
    patch(nu, 1, (i, j) => (j ? front(i, 0) : rear(i, 0))),
  ]);
}

/** Fill a slot with a leaf: a plain one, with a midrib if the look asks for one, or a nested one if it has lobes. */
export function leaf(slot: Slot, look: Look, seed: number, fit = fitLeaf(slot, look)): Solid[] {
  const { solids, middles } = look.vary ? grow(varied(slot, look, seed, fit.shape)) : grown(fit);
  const leaf = middles && { azimuth: slot.azimuth, middles };
  return solids.map((solid) => ({ ...solid, name: slot.name + solid.name, source: slot.source, mesh: turned(solid.mesh, slot.azimuth), leaf }));
}

/** The finished leaf of a whole ring, before it is turned to its place. */
const grown = (fit: Fit) => (fit.grown ??= grow(fit.shape));
export const solidsOf = (fit: Fit) => grown(fit).solids;

/**
 * The part of a leaf's surface that nothing behind it may cut: its face, and its back too where it hangs in the open.
 * Its edge and the rest of its back do run into what lies behind, because that is how a leaf stays attached.
 */
export function skin(shape: LeafShape): Mesh {
  if (shape.look.lobes) return faceOf(shape);
  const { rows, at } = shape;
  const across: Columns = (row) => {
    if (!isRimmed(shape.look)) return even(-row.shoulder, row.shoulder, 12);
    const hollow = hollowOf(row);
    return [-row.shoulder, ...even(-hollow, hollow, 10), row.shoulder];
  };
  const sheet = (some: Row[], side: 1 | -1) => patch(12, some.length - 1, onLeaf(some, (row) => row.spread, (row, u) => at(row, u, side), across));
  const body = rows.filter(({ s }) => s < rows.at(-ARC.length)!.s);
  const hanging = body.filter((row) => hangs(row) || isEnd(row, shape));
  return merge([sheet(body, 1), ...(hanging.length > 1 ? [sheet(hanging, -1)] : [])]);
}

/** A leaf as if it faced the viewer, and the lines down its middle that its shading follows. The leaflets of a nested leaf have lines of their own. */
export interface Grown {
  solids: Solid[];
  middles?: Middles;
}

function grow(shape: LeafShape): Grown {
  if (shape.look.lobes) return { solids: acanthus(shape) };
  const { look, rows } = shape;
  const body = isCut(look) || isRimmed(look) ? pieces(shape) : shell(rows, (row) => row.spread, (row, u) => shape.at(row, u, 1), (row, u) => shape.at(row, u, -1), edgeOf(look));
  const solids = [{ name: '', source: '', mesh: body }];
  if (look.rib) {
    // The midrib is a part of its own, sunk a little into the face, so that the ink finds its outline.
    const end = 0.95;
    const taper = (s: number) => Math.max(0, 1 - (s / end) ** 3);
    const width = ({ s, r, spread }: Row) => Math.min(0.032 / r, spread * 0.4) * mix(1, 0.3, s / end) * Math.sqrt(taper(s));
    const height = (s: number, u: number) => (Math.abs(u) === 1 || s === end ? 0 : look.rib * Math.sqrt(1 - u * u) * taper(s));
    const onFace = (row: Row, u: number) => (row.spread ? (u * width(row)) / row.spread : 0);
    const ridge = [...rows.filter(({ s }) => s < end), shape.row(end)];
    const above = (row: Row, u: number) => shape.at(row, onFace(row, u), 1, height(row.s, u) - 0.004);
    const below = (row: Row, u: number) => shape.at(row, onFace(row, u), 1, -Math.min(height(row.s, u), 0.4 * row.sheet) - 0.004); // or it would come out of the back
    solids.push({ name: '/rib', source: '', mesh: shell(ridge, width, above, below, edgeOf(look)) });
  }
  const middle = (side: 1 | -1): Middle =>
    rows.map((row) => {
      const [[r, y], [edge, height]] = [shape.at(row, 0, side), shape.at(row, row.shoulder, side)];
      const angle = row.shoulder * row.spread;
      const [across, through] = [edge * Math.sin(angle), edge * Math.cos(angle)];
      return { lean: row.lean, facing: 0, centre: [0, y, r], edges: [[-across, height, through], [across, height, through]] };
    });
  return { solids, middles: { face: middle(1), back: middle(-1) } };
}

/** Small differences from leaf to leaf. Each one only holds the leaf back, and a tip that would pass its reach lower down turns later. */
function varied(slot: Slot, look: Look, seed: number, { spine }: LeafShape) {
  const next = random(seed);
  const less = (amount: number) => 1 - look.vary * amount * next();
  const own = { ...slot, halfAngle: slot.halfAngle * less(0.1), top: slot.foot + (slot.top - slot.foot) * less(0.05) };
  return fitLeaf(own, { ...look, turnStart: LATEST_TURN - (LATEST_TURN - spine.turnStart) * less(0.4) }).shape;
}
