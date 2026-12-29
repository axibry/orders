// The one leaf function: it fills a slot with a leaf of a given look, as closed solids.
import { acanthus, faceOf } from './acanthus.ts';
import type { Solid } from './core.ts';
import { mix, random, type RZ } from './math.ts';
import { merge, patch, turned, type Mesh, type Point } from './mesh.ts';
import { ARC, EDGE, fitLeaf, hangs, LATEST_TURN, shapeAt, shoulder, type Fit, type LeafShape, type Look, type Row, type Slot } from './shape.ts';

const ACROSS = 14;

function columns(halfWidth: number) {
  const rim = Math.min(EDGE, halfWidth * 0.5) / Math.max(halfWidth, 1e-9);
  const left = ARC.map((d) => -1 + d * rim);
  const middle = Array.from({ length: ACROSS - 1 }, (_, i) => mix(-1 + rim, 1 - rim, (i + 1) / ACROSS));
  return [...left, ...middle, ...left.map((u) => -u).reverse()];
}

/** Wrap a face and a back into one closed solid that spreads `spread(row)` to either side. */
function shell(rows: Row[], spread: (row: Row) => number, face: (row: Row, u: number) => RZ, back: (row: Row, u: number) => RZ) {
  const across = rows.map((row) => columns(spread(row) * row.r));
  const surface = (at: (row: Row, u: number) => RZ) => (i: number, j: number): Point => {
    const [r, y] = at(rows[j], across[j][i]);
    const angle = across[j][i] * spread(rows[j]);
    return [r * Math.sin(angle), y, r * Math.cos(angle)];
  };
  const [front, rear] = [surface(face), surface(back)];
  const [nu, nv] = [across[0].length - 1, rows.length - 1];
  return merge([
    patch(nu, nv, front),
    patch(nu, nv, rear, { flip: true }),
    patch(nu, 1, (i, j) => (j ? front(i, 0) : rear(i, 0))),
  ]);
}

/** Fill a slot with a leaf: a plain one, with a midrib if the look asks for one, or a nested one if it has lobes. */
export function leaf(slot: Slot, look: Look, seed: number, fit = fitLeaf(slot, look)): Solid[] {
  const solids = look.vary ? grow(varied(slot, look, seed, fit.shape)) : solidsOf(fit);
  return solids.map((solid) => ({ ...solid, name: slot.name + solid.name, source: slot.source, mesh: turned(solid.mesh, slot.azimuth) }));
}

/** The finished leaf of a whole ring, before it is turned to its place. */
export const solidsOf = (fit: Fit) => (fit.solids ??= grow(fit.shape));

/**
 * The part of a leaf's surface that nothing behind it may cut: its face, and its back too where it hangs in the open.
 * Its edge and the rest of its back do run into what lies behind, because that is how a leaf stays attached.
 */
export function skin(shape: LeafShape): Mesh {
  if (shape.look.lobes) return faceOf(shape);
  const { rows, at } = shape;
  const sheet = (some: Row[], side: 1 | -1) =>
    patch(12, some.length - 1, (i, j): Point => {
      const u = (i / 6 - 1) * shoulder(some[j]);
      const [r, y] = at(some[j], u, side);
      return [r * Math.sin(u * some[j].spread), y, r * Math.cos(u * some[j].spread)];
    });
  const body = rows.filter(({ s }) => s < rows.at(-ARC.length)!.s);
  const hanging = body.filter(hangs);
  return merge([sheet(body, 1), ...(hanging.length > 1 ? [sheet(hanging, -1)] : [])]);
}

/** Build the leaf as if it faced the viewer. */
function grow(shape: LeafShape): Solid[] {
  if (shape.look.lobes) return acanthus(shape);
  const { look, rows } = shape;
  const solids = [{ name: '', source: '', mesh: shell(rows, (row) => row.spread, (row, u) => shape.at(row, u, 1), (row, u) => shape.at(row, u, -1)) }];
  if (look.rib) {
    // The midrib is a part of its own, sunk a little into the face, so that the ink finds its outline.
    const end = 0.95;
    const taper = (s: number) => Math.max(0, 1 - (s / end) ** 3);
    const width = ({ s, r, spread }: Row) => Math.min(0.032 / r, spread * 0.4) * mix(1, 0.3, s / end) * Math.sqrt(taper(s));
    const height = (s: number, u: number) => (Math.abs(u) === 1 || s === end ? 0 : look.rib * Math.sqrt(1 - u * u) * taper(s));
    const onFace = (row: Row, u: number) => (row.spread ? (u * width(row)) / row.spread : 0);
    const ridge = [...rows.filter(({ s }) => s < end), shape.row(end)];
    const surface = (side: 1 | -1) => (row: Row, u: number) => shape.at(row, onFace(row, u), 1, side * height(row.s, u) - 0.004);
    solids.push({ name: '/rib', source: '', mesh: shell(ridge, width, surface(1), surface(-1)) });
  }
  return solids;
}

/** Small differences from leaf to leaf. Each one only holds the leaf back, so a varied leaf still fits its slot. */
function varied(slot: Slot, look: Look, seed: number, { spine }: LeafShape) {
  const next = random(seed);
  const less = (amount: number) => 1 - look.vary * amount * next();
  const own = { ...slot, halfAngle: slot.halfAngle * less(0.1), top: slot.foot + (slot.top - slot.foot) * less(0.05) };
  return shapeAt(own, look, LATEST_TURN - (LATEST_TURN - spine.turnStart) * less(0.4));
}
