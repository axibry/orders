// The oblong core: a block whose front and back end in volutes to either side. Between front and back run the bolsters,
// which narrow in the middle on an Ionic capital.
import type { Solid } from './core.ts';
import { beside, solidOf, type Flat, type Piece, type Place } from './flat.ts';
import { clamp, mix } from './math.ts';
import { merge, patch, reflected, turned, type Point } from './mesh.ts';
import { cornerPalmette, palmette } from './palmette.ts';
import type { Block, Volutes } from './preset.ts';
import { solidsOf, spiralOf, voluteOf, type Start, type Volute } from './spiral.ts';

export interface Oblong {
  solids: Solid[];
  /** What is attached to it, from back to front. The solids of one list read as one thing. */
  attached: Solid[][];
  /** Its flat top: how far that reaches to the sides, and to the front. */
  top: { half: number; deep: number };
  /** The volute at the right end of the front. The others are its mirror images. */
  volute?: Volute;
}

const GROUND = 0.07; // how far the ground of a palmette lies behind the front
const { PI, abs, cos, max, min, sqrt } = Math;

/** A block that stands at the height `foot`, on something round. Its volutes stay above `leaves`. */
export function oblong(block: Block, volutes: Volutes | null, foot: number, round: number, leaves: number): Oblong {
  const { height, half, deep } = block;
  const at = (z: number): Place => (x, y, out) => [x, foot + y, z + out];
  /** A solid that runs from front to back, with an outline that is laid out flat. */
  const through = (outline: Piece, z: number): Solid => ({ name: outline.name, source: 'block', mesh: solidOf(outline, at(z), 2 * z, 1, 'upright') });
  if (!volutes) return { solids: [through(upTo('block', [[half, 0], [half, height]]), deep)], attached: [], top: { half, deep } };

  const volute = fitted(block, volutes, round, foot - leaves - 0.03);
  const { outer, inner, depth } = volute;
  // Front and back are slabs, just thick enough for their channels. The block and the bolsters run from one to the other.
  const thick = max(0.09, depth + 0.03);
  const between = deep - thick;
  const right = solidsOf(volute, at(deep), thick);
  const left = right.map(({ name, mesh }) => ({ name, mesh: reflected(mesh) }));
  // Joined volutes are one band, so they are one part, and no line shows where its halves meet.
  const face =
    volutes.attach === 'joined'
      ? right.map(({ name, mesh }, i): Solid => ({ name: `volutes/front/${name}`, source: 'volutes', smooth: name === 'channel', mesh: merge([left[i].mesh, mesh]) }))
      : [left, right].flatMap((solids, lobe) => solids.map(({ name, mesh }): Solid => ({ name: `volutes/front/${lobe ? 'right' : 'left'}/${name}`, source: 'volutes', lobe, smooth: name === 'channel', mesh })));
  const waist = volutes.attach === 'joined' ? volutes.waist : 0;
  const straps = volutes.attach === 'joined' ? volutes.straps : 0;
  const bolsters = [-1, 1].map((side) => bolster(volute, side, between, foot, waist, straps));

  if (volutes.attach === 'joined') {
    // It follows the band from one volute to the other, and reaches down to its foot, or a gap would show below small volutes.
    const outline: Piece = {
      name: 'block',
      rows: Array.from({ length: 49 }, (_, j) => j / 24 - 1),
      at: (a, t) => { const [[x0, y0], [x1, y1]] = [outer.at(abs(t) - 1), inner.at(abs(t) - 1)]; return [(t < 0 ? -1 : 1) * mix(x0, x1, (1 + a) / 2), mix(y0, min(0, y1), (1 + a) / 2)]; },
      relief: () => 0,
    };
    const leaves = cornerPalmette(volute, volutes.leaves);
    const corner = leaves.map((piece) => solidOf(piece, at(deep), 0.2));
    const corners = [corner.map(reflected), corner].flatMap((leaves, side) =>
      leaves.map((mesh, i): Solid => ({ name: `volutes/front/palmette-${side ? 'right' : 'left'}/leaf-${i}`, source: 'volutes.leaves', lobe: side * volutes.leaves + i, mesh })),
    );
    return { solids: [through(outline, between)], attached: [...bolsters, ...bothWays(corners), ...bothWays(face)], top: { half: volute.eye[0], deep }, volute: { ...volute, leaves } };
  }

  const crown = volutes.leaves ? palmette(volute, volutes.leaves, height) : undefined;
  const crowned = crown?.pieces.map((piece, lobe): Solid => ({ name: `volutes/front/palmette/${piece.name}`, source: 'volutes.leaves', lobe, smooth: true, mesh: solidOf(piece, at(deep - 0.02), GROUND) }));
  // The block stands behind the stems of the volutes. Between them rises the ground of the palmette, which carries the beam.
  const stems = Array.from({ length: 25 }, (_, j) => inner.at(j / 24 - 1));
  const side = (t: number) => beside(outer, t, 0.02); // a little under the volutes
  const crest = 80 / 360 / volutes.turns; // almost at their highest point
  const top = { half: crown?.half ?? side(crest)[0], deep: deep - GROUND };
  const wedge = [...stems.map((_, j) => side(j / 24 - 1)), ...Array.from({ length: 80 }, (_, j) => side((crest * (j + 1)) / 80))].filter(([x]) => x < top.half);
  return {
    solids: [through(upTo('block', stems), between), { ...through(upTo('block/ground', [...wedge, [top.half, wedge.at(-1)![1]], [top.half, height]]), top.deep), ground: !!crowned }],
    attached: [...bolsters, ...bothWays(face), ...(crowned ? bothWays(crowned) : [])],
    top,
    volute: { ...volute, leaves: crown?.pieces },
  };
}

/** Volutes keep the size they are asked to have, unless there is no room for it. Joined ones may hang down as far as `below` the block, but the band between them may not. */
function fitted({ height, half, deep }: Block, volutes: Volutes, round: number, below: number): Volute {
  const apart = volutes.attach === 'apart';
  const way = apart ? PI / 2 : 0;
  const { reach, at } = spiralOf({ ...volutes, radius: 1 }, way);
  const band = reach.up - at(1 / volutes.turns)[1] + volutes.edge; // how wide it is where it comes to the volute, with its lower border
  const bulge = sqrt(max(0, round ** 2 - deep ** 2)); // half the width of what stands out in front of the block, below it
  const down = max(reach.down, volutes.edge + 0.12 - at(0)[1]); // the spiral of one that stands on the block begins a little above its foot
  const room = apart
    ? height / (reach.up + down + (volutes.leaves ? 0.25 : 0))
    : min((half - 0.05) / reach.left, height / band, (height + below) / (reach.up + reach.down), max((half - bulge - 0.05) / reach.left, height / (reach.up + reach.down)));
  const look = { ...volutes, radius: min(volutes.radius, room) };
  const edge = look.edge * look.radius; // the raised one lies to the right of both lines
  if (apart) {
    const eye: Flat = [look.radius * (volutes.gap + reach.left), look.radius * down];
    /** Its stem starts as near to `x` as it can. It needs height to swing across, or it would sag below the foot. */
    const stem = (x: number, t: number): Start => {
      const [to, high] = at(t).map((s, q) => eye[q] + look.radius * s);
      const most = 0.6 * (high - edge);
      return { from: [clamp(x, to - most, to + most), 0], way };
    };
    const foot = min(half, eye[0] - 0.45 * eye[1]); // wider, and it would run into the volutes
    return voluteOf(look, eye, way, deep / 2, { outer: stem(0, 0), inner: stem(foot - edge, 1 / volutes.turns) });
  }
  return voluteOf(look, [half, height - look.radius * reach.up], way, deep / 2, { outer: { from: [0, height], way }, inner: { from: [0, edge], way } });
}

/** The same on the back, and on the front. */
const bothWays = (front: Solid[]) => [front.map((solid): Solid => ({ ...solid, name: solid.name.replace('/front/', '/back/'), mesh: turned(solid.mesh, PI) })), front];

/** A piece that is as wide as `right` says on both sides of the axis, from its foot up. */
const upTo = (name: string, right: Flat[]): Piece => ({ name, rows: right.map((_, j) => j), at: (a, j) => [a * right[j][0], right[j][1]], relief: () => 0 });

/**
 * The roll behind a volute, from the front of the block to its back, and the straps round its middle. It has the outline of the
 * volute's first turn. Toward its middle it shrinks into its upper inner corner.
 */
function bolster({ outer, turn }: Volute, side: number, half: number, foot: number, waist: number, straps: number): Solid[] {
  const [around, along] = [72, 40];
  const corner = outer.at(0);
  // It narrows like a trumpet, over half of its length.
  const size = (z: number) => 1 - waist * (1 - clamp(1 - (half - abs(z)) / (0.5 * half)) ** 2);
  const at = ([x, y]: Flat, z: number): Point => [side * mix(corner[0], x, size(z)), foot + mix(corner[1], y, size(z)), z];
  const rim = Array.from({ length: around + 2 }, (_, i) => outer.at(((i % (around + 1)) / around) * turn)); // the last step closes it
  const middle: Flat = [(rim[around][0] + rim[around / 4][0]) / 2, (rim[0][1] + rim[around / 2][1]) / 2];
  const z = (j: number) => side * half * cos((j / along) * PI); // closer together near both ends
  const lid = (j: number, flip: boolean) => patch(around + 1, 1, (i, k) => at(k ? middle : rim[i], z(j)), { flip });
  const roll = merge([
    patch(around, along, (i, j) => at(rim[i], z(j)), { lay: 'upright' }),
    patch(1, along, (i, j) => at(rim[around + i], z(j)), { lay: 'upright' }),
    lid(0, true),
    lid(along, false),
  ]);

  const bead = 0.03;
  const strap = (middle: number) =>
    merge([-bead, bead].map((shift) =>
      solidOf({
        name: 'strap',
        rows: Array.from({ length: around + 1 }, (_, j) => (j / around) * turn),
        at: (a, t) => [shift + a * bead, t],
        relief: (a) => bead * sqrt(1 - a * a),
      }, (x, t, out) => { const [u, v] = beside(outer, t, -out); return at([u, min(v, corner[1])], middle + side * x); }, 0.02, 6),
    ));
  const name = `volutes/bolster-${side < 0 ? 'left' : 'right'}`;
  return [
    { name, source: 'volutes', lobe: 0, mesh: roll },
    ...Array.from({ length: straps }, (_, i): Solid => ({ name: `${name}/strap-${i}`, source: 'volutes.straps', lobe: 1 + i, mesh: strap(half * 0.9 * ((i + 0.5) / straps - 0.5)) })),
  ];
}
