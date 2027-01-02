// Tiers of niches, as in the Alhambra and under the domes of Islam (muqarnas). Seen from below, they are a grid. Legs stand on it, and from
// each of them half arches rise to the points round it, where they meet those of other legs. On every such point stands a leg of the next
// tier. So each tier reaches further out than the one below, and all of them hang together.
//
// Between two legs lies a niche. It is closed if an upright wall joins them. It is open if its walls stand on two arches of the tier below.
// Those rise from one leg, which then runs down through both tiers, and the walls meet in a hollow corner above it.
import { arabesque, ferns } from './arabesque.ts';
import { curved, half, type Half } from './arch.ts';
import type { Solid } from './core.ts';
import { facing, opening } from './face.ts';
import { within, type Field } from './field.ts';
import { evenly, slab, solidOf, type Flat, type Piece, type Place } from './flat.ts';
import { HOLLOW, rosette } from './flower.ts';
import { clamp, mix, type RZ } from './math.ts';
import { merge, patch, turned, type Mesh, type Point } from './mesh.ts';
import { curve, lathe } from './plan.ts';
import type { Foliage, Niches } from './preset.ts';

const LEDGE = 0.01; // how far a plate stands out
const TINY = 1e-3;
const CUT = 0.03; // how far ornament reaches into the stone
const RAISED = 0.01; // how far borders stand out
const NARROW = 0.36; // at most so much of a front is border, on each side
const PETALS = 8; // of a rosette
const ABOVE = 1.6; // the room for a border above a point, for each 1 of its breadth
const FEWEST = 6; // legs all round
const { PI, SQRT2, abs, ceil, cos, floor, hypot, max, min, sin, tan } = Math;

// ---- Plans ----------------------------------------------------------------------------------------------------------------

/** A place as seen from above: to the right, and toward the viewer. A leg there can have a width of its own, and this is half of that. */
type Spot = [x: number, z: number, slim?: number];

interface Niche {
  tier: number;
  /** From left to right, as seen from outside. */
  legs: [Spot, Spot];
  point: Spot;
  /** If it is open, the leg of the tier below in its corner. */
  corner?: Spot;
  /** How far its wall lies behind its legs, if not as far as others. */
  deep?: number;
  /** Its wall ends in the same arch as its front, so that the viewer sees only one. */
  single?: boolean;
}

/** A leg with a closed front, and the points to which that opens out, from left to right. Before and after it come the legs at the other end of its outer arches, if there are any. */
interface Front { tier: number; legs: [Spot | undefined, Spot, Spot | undefined]; points: Spot[] }

/** Where legs stand, and where their arches meet. This is one of `turns` equal parts, which is repeated round the axis. */
interface Plan {
  turns: number;
  niches: Niche[];
  fronts: Front[];
  /** For each tier with closed niches, the outline on which their walls stand. */
  outlines: (Spot[] | undefined)[];
  /** One wall of the neck, with the niches above it. */
  wall: { from: Spot; to: Spot; niches: Niche[] };
  /** What a plate at the very top covers, if there is no face. */
  lid?: Spot[];
  /** Stone behind flat panels of the face. */
  fills: Spot[][];
  /** The middle of a flat corner of the first plate, a square that stands on its corner, and how far its sides are from that. */
  flat?: { middle: Spot; room: number };
  /** The tier whose legs stand in the face, and the openings there: where the middle of each lies, and how far from that each of its arches begins and ends. */
  face?: { tier: number; back: number; slope: number; openings: { middle: number; arches: { tier: number; from: number; to: number }[] }[] };
}

const toward = (a: Spot, b: Spot, t: number): Spot => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const times = ([x, z]: Spot, by: number): Spot => [x * by, z * by];
const plus = (a: Spot, b: Spot, times = 1): Spot => [a[0] + times * b[0], a[1] + times * b[1]];
const less = (a: Spot, b: Spot): Spot => [a[0] - b[0], a[1] - b[1]];
const dot = (a: Spot, b: Spot) => a[0] * b[0] + a[1] * b[1];
/** Above 0 if b lies to the left of a, for someone who looks out from the axis. */
const turn = (a: Spot, b: Spot) => a[0] * b[1] - a[1] * b[0];
const apart = (a: Spot, b: Spot) => hypot(a[0] - b[0], a[1] - b[1]);
const at = ([x, z]: Spot, y: number): Point => [x, y, z];

/**
 * The grid of the largest capitals in the Alhambra, from an octagon to a square with half as much again between its sides. All half arches
 * run square to the block or at 45 degrees to it, and all are equally long. Its four tiers are not alike. The first two have walls of their
 * own. Above the legs D and F at the edge of the second one open niches lie, and above the leg G, which stands between those, another one.
 * Only the legs F stand on no arch, but at the outer corners of a flat square, with a rosette on its underside.
 */
function square({ half, hang }: { half: number; hang: number }, thick: number): Plan {
  const h = half / 1.5; // of the octagon
  const m = (h * (SQRT2 - 1)) / SQRT2; // one half arch
  const q = m / SQRT2; // and how far it runs to the side, if it lies at 45 degrees
  const back = half - thick;
  const slim = 0.6 * hang;
  // On the right half of the front. M hangs between the columns P.
  const [P, M, N, C, D, F, G]: Spot[] = [[h - 2 * m, h], [hang, h, hang ? slim : undefined], [q, h + q], [h - m, h], [h - 2 * m, h + m], [h, h + m], [h - m, h + m]];
  // These lie in the face, or right behind it.
  const [J1, J2, J3, J4, K, L]: Spot[] = [[h + q, back], [h - m + q, back], [h - m - q, back], [q, back], [back, back], [h - m, back]];
  const I: Spot = [h + m, h + m]; // on the diagonal
  const [inFront, onSlant]: Spot[] = [[0, h + q], [h - m / 2, h - m / 2]]; // the points of the small niches between two legs M
  const beyond: Spot = [0, h + 2 * q];
  const M2: Spot = [h - m - hang / SQRT2, h - m + hang / SQRT2, hang ? slim : undefined];

  const left = ([x, z, slim]: Spot): Spot => [-x, z, slim];
  const over = ([x, z, slim]: Spot): Spot => [z, x, slim]; // on the other side of the diagonal
  const both = (niche: Niche): Niche[] => [{ ...niche, legs: [left(niche.legs[1]), left(niche.legs[0])], point: left(niche.point), corner: niche.corner && left(niche.corner) }, niche];
  const twice = (tier: number, legs: Front['legs'], points: Spot[]): Front[] => [{ tier, legs: legs.map((leg) => leg && left(leg)).reverse() as Front['legs'], points: points.map(left).reverse() }, { tier, legs, points }];
  /** Places from the middle of the front to the corner, as an outline all the way round. */
  const ring = (spots: Spot[]) => {
    const quarter = [...spots, ...spots.slice().reverse().map(over)];
    return [0, 1, 2, 3].flatMap((k) => quarter.map(([x, z]): Spot => [[x, z], [z, -x], [-x, -z], [-z, x]][k] as Spot));
  };
  const above: Niche = { tier: 0, legs: [M, P], point: N };
  return {
    turns: 4,
    niches: [
      ...both(above),
      ...both({ tier: 0, legs: [P, M2], point: C }),
      ...(hang ? [{ tier: 0, legs: [left(M), M], point: inFront, deep: 0, single: true }, { tier: 0, legs: [M2, over(M2)], point: onSlant, deep: 0, single: true }] as Niche[] : []),
      ...both({ tier: 1, legs: [N, D], point: J4 }),
      ...both({ tier: 1, legs: [D, C], point: G }),
      ...both({ tier: 1, legs: [C, F], point: G }),
      { tier: 1, legs: [left(N), N], point: beyond, single: true },
      { tier: 1, legs: [F, over(F)], point: I },
      ...both({ tier: 2, legs: [J4, G], point: J3, corner: D }),
      ...both({ tier: 2, legs: [G, J1], point: J2, corner: F }),
      ...both({ tier: 3, legs: [J3, J2], point: L, corner: G }),
    ],
    fronts: [
      ...twice(0, [M, P, M2], [N, D, C]),
      ...(hang ? [...twice(0, [left(M), M, P], [inFront, N]), ...twice(0, [P, M2, over(M2)], [C, onSlant])] : [{ tier: 0, legs: [left(P), M, P], points: [left(N), N] }, { tier: 0, legs: [P, M2, over(P)], points: [C, over(C)] }] as Front[]),
      ...twice(1, [left(N), N, D], [beyond, J4]),
      ...twice(1, [undefined, F, over(F)], [J1, I]),
    ],
    outlines: [ring([P]), ring([N, D, C, F])],
    wall: { from: left(P), to: P, niches: both(above) },
    fills: [[beyond, J4, left(J4)], [I, over(J1), K, J1]],
    flat: { middle: [h, h], room: q },
    face: {
      tier: 2, back, slope: 1,
      openings: [-half, -L[0], 0, L[0], half].map((middle) => ({
        middle,
        arches: middle === 0 ? [{ tier: 2, from: q, to: 0 }]
          : middle ** 2 === half ** 2 ? [{ tier: 2, from: half - J1[0], to: 0 }]
          : [{ tier: 2, from: m + q, to: q }, { tier: 3, from: q, to: 0 }],
      })),
    },
  };
}

/**
 * Rings of legs, each half a step further round than the one below it. They begin as a circle and end as the outline of a slab with any
 * number of sides, which has a leg or a point at each corner. In the last tier under a face, points lie between the legs, not in front of them.
 */
function rings({ sides, count: wanted, half, bow, open }: { sides: number; count: number; half: number; bow: number; open: number }, near: number, heights: number[], thick?: number): Plan {
  const upright = thick !== undefined;
  const last = heights.length - (upright ? 1 : 0); // the ring that lies on the outline of the slab
  const count = max(wanted, ceil(FEWEST / sides));
  const all = sides * count;
  const risen = (k: number) => heights.slice(0, k).reduce((sum, height) => sum + height, 0);
  /** The legs of a tier, or the places between them, on one side of the slab. Azimuths count half steps, so that there are legs at every other one. */
  const legs = (k: number, between = 0) => Array.from({ length: 2 * count }, (_, i) => i + 1 - count).filter((step) => (step + count + last - k + between) % 2 === 0);
  /** Where something stands on a ring, if that is 1 wide from the axis to the middle of a side. */
  const placed = (k: number, step: number): Spot => {
    const angle = (PI * step) / all;
    const side = floor((step + count) / (2 * count));
    const [facing, aside] = [(2 * PI * side) / sides, ((step - 2 * count * side) / count) * tan(PI / sides)];
    const onSlab: Spot = [sin(facing) + aside * cos(facing), cos(facing) - aside * sin(facing)];
    return toward([sin(angle) / cos(PI / all), cos(angle) / cos(PI / all)], onSlab, last ? min(1, k / last) : 1);
  };
  const radii = [near];
  for (let k = 1; k <= last; k++) {
    // The two points of a leg have to lie further out than the leg itself, or it has no front. At the corners of a slab with few sides, that takes the most.
    const least = max(...legs(k - 1).map((step) => { const [a, b] = [placed(k, step - 1), placed(k, step + 1)]; return turn(placed(k - 1, step), less(b, a)) / turn(a, b); }));
    radii.push(max(mix(near, half - (thick ?? 0), (risen(k) / risen(last)) ** bow), radii[k - 1] * (least + 0.15 * tan(PI / all))));
  }
  const out = (k: number) => radii[min(k, last)];
  const spot = (k: number, step: number) => times(placed(k, step), out(k));
  const isOpen = (k: number) => k > 0 && (open > 0 || (upright && k === last));
  const whole = (k: number): Spot[] => Array.from({ length: all }, (_, i) => spot(k, legs(k)[0] + 2 * i));

  const tiers = heights.map((_, k) => k).slice(0, upright && !last ? 0 : undefined);
  const niches = tiers.flatMap((k) => legs(k, 1).map((step): Niche => ({
    tier: k, legs: [spot(k, step - 1), spot(k, step + 1)], point: spot(k + 1, step), ...(isOpen(k) && { corner: spot(k - 1, step) }),
  })));
  const [first] = legs(0, 1);
  const middle = (step: number) => (step * out(last) * tan(PI / sides)) / count;
  return {
    turns: sides,
    niches,
    fronts: tiers.filter((k) => !isOpen(k + 1) && !(upright && k === last)).flatMap((k) => legs(k).map((step): Front => ({ tier: k, legs: [spot(k, step - 2), spot(k, step), spot(k, step + 2)], points: [-1, 1].map((by) => spot(k + 1, step + by)) }))),
    outlines: heights.map((_, k) => (isOpen(k) ? undefined : whole(k))),
    wall: { from: spot(0, first - 1), to: spot(0, first + 1), niches: niches.slice(0, 1) },
    ...(!upright && { lid: whole(last) }),
    fills: [],
    ...(upright && { face: { tier: last, back: out(last), slope: tan(PI / sides), openings: legs(last, 1).map((step) => ({ middle: middle(step), arches: [{ tier: last, from: middle(1), to: 0 }] })) } }),
  };
}

// ---- The stone ------------------------------------------------------------------------------------------------------------

const level = { lay: 'level', rule: ([, y]: Point) => y } as const;
/** Upright lines on a flat face that looks any way. */
const upright = (from: Point, to: Point) => {
  const long = hypot(to[0] - from[0], to[2] - from[2]) || 1;
  const [u, w] = [(to[0] - from[0]) / long, (to[2] - from[2]) / long];
  return { rule: ([x, , z]: Point) => x * u + z * w };
};
/** What closes some upright edges at their feet or at their tops. All of it can be seen from `hub`, which is the first of them unless given. */
const lid = (corners: Point[], over: boolean, flip: boolean, hub = corners[0]) =>
  patch(corners.length, 1, (i, k) => (k === (over ? 1 : 0) ? hub : corners[i % corners.length]), { flip, rule: ([x]) => x });
const isClockwise = (outline: Spot[]) => outline.reduce((sum, spot, i) => sum + turn(spot, outline[(i + 1) % outline.length]), 0) > 0;

/** Something upright. Its outline goes round the axis, or is one without hollow corners. What closes it below is flat unless given. */
function prism(outline: Spot[], from: number, to: number, hub?: Spot, sole?: Mesh): Mesh {
  const flip = isClockwise(outline);
  const end = (y: number, over: boolean) => lid(outline.map((spot) => at(spot, y)), over, flip, hub && at(hub, y));
  return merge([
    sole ?? end(from, false),
    ...outline.map((spot, i) => { const next = outline[(i + 1) % outline.length]; return patch(1, 1, (k, j) => at(k ? next : spot, j ? to : from), { flip, ...upright(at(spot, 0), at(next, 0)) }); }),
    end(to, true),
  ]);
}

/** An outline round the axis that reaches so far further out, or in if less than 0. */
function grown(outline: Spot[], by: number): Spot[] {
  const way = isClockwise(outline) ? 1 : -1;
  const outward = outline.map((spot, i): Spot => {
    const next = outline[(i + 1) % outline.length];
    const long = apart(spot, next);
    return [(way * (next[1] - spot[1])) / long, (way * (spot[0] - next[0])) / long];
  });
  return outline.map((spot, i) => {
    const [a, b] = [outward.at(i - 1)!, outward[i]];
    const k = by / (1 + dot(a, b));
    return plus(plus(spot, a, k), b, k);
  });
}

/** An upright wall between two places, as seen from the side on which a third lies. */
function wallOf(from: Spot, to: Spot, front: Spot) {
  const long = apart(from, to);
  const along: Spot = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  const way = turn(along, less(front, from)) > 0 ? 1 : -1;
  const out: Spot = [-along[1] * way, along[0] * way];
  return {
    long, out, flip: way > 0,
    at: (far: number, off = 0) => plus(plus(from, along, far), out, off),
    /** How far along it a place lies, and how far in front of it. */
    of: (spot: Spot): [far: number, off: number] => [dot(less(spot, from), along), dot(less(spot, from), out)],
  };
}

/** A half arch and the place to which it rises. */
interface Arch { to: Spot; half: Half }

/** What lies behind a leg: the spot where the walls on both sides of it meet, and the way from the first of its arches back to the wall there. */
interface Behind { corner: Spot; back: Spot }

/** A leg that opens out like a fan between two of its half arches, and the stone above it, up to `roof`. */
function fan(leg: Spot, [a, b]: [Arch, Arch], roof: number, behind?: Behind): Mesh {
  const rows = curved(a.half).map(([v]) => v);
  // If one arch begins to curve further up than the other, a level line is needed where shading lines turn. Or they turn along a slope.
  const [low, high] = [a, b].map(({ half }) => half.springs).sort((a, b) => a - b);
  const turns = high - low > 1e-5 ? [low] : [];
  const edge = (spot: (v: number) => Spot, height: (v: number) => number): Point[] => [...[a.half.foot, ...turns].map((y) => at(spot(0), y)), ...rows.map((v) => at(spot(v), height(v))), at(spot(1), roof)];
  /** Somewhere between both arches. Each begins to curve at the edge of its own pier. */
  const places = ({ half: { pier } }: Arch) => (v: number) => mix(pier, 1, clamp((v - a.half.pier) / (1 - a.half.pier)));
  const [first, second] = [places(a), places(b)];
  const middle = (t: number) => edge((v) => toward(toward(leg, a.to, first(v)), toward(leg, b.to, second(v)), t), (v) => mix(a.half.at(first(v)), b.half.at(second(v)), t));
  const front = evenly(4).map(middle);
  const height = (v: number) => b.half.at(second(v));
  const hidden = behind ? [edge(() => behind.corner, height), edge((v) => plus(toward(leg, a.to, first(v)), behind.back), (v) => a.half.at(first(v)))] : [];
  const edges = [edge(() => leg, height), ...hidden, ...front];
  const top = edges[0].length - 1;
  const flip = isClockwise(edges.map((edge): Spot => [edge[top][0], edge[top][2]]));
  const shown = edges.length - front.length;
  return merge([
    lid(edges.map((edge) => edge[0]), false, flip),
    ...[...edges.slice(0, shown).keys(), edges.length - 1].map((i) => {
      const next = edges[(i + 1) % edges.length];
      const isReveal = behind && i === shown - 1; // as deep as the wall lies behind the arch
      return patch(1, top, (k, j) => (k ? next : edges[i])[j], { flip, ...(isReveal ? level : upright(edges[i][top], next[top])) });
    }),
    patch(front.length - 1, 1, (i, j) => front[i][j], { flip, ...upright(front[0][0], front.at(-1)![0]) }),
    patch(front.length - 1, top - 1, (i, j) => front[i][j + 1], { flip, ...level }),
    lid(edges.map((edge) => edge[top]), true, flip),
  ]);
}

/**
 * A border that runs down one edge of a leg's front, across its foot, and up the other edge. To someone who stands in front of an arch, it is
 * equally broad all round that, and ends right above its point, at most `room` higher. Legs and arches are given from left to right.
 */
function border([before, leg, after]: Front['legs'], arches: Arch[], broad: number, room: number): Mesh {
  /** Places from the edge of the stone (0) to that of the border (1), and which way the front looks at each. */
  type Row = { t: number; spot: Point; out: Point }[];
  const upOne = ({ to, half }: Arch, next: Arch, other?: Spot): Row[] => {
    const { foot, point } = half;
    const arm = less(to, leg);
    const chord = less(next.to, to);
    const square = times([-chord[1], chord[0]], 1 / apart(to, next.to));
    const front = times(square, dot(square, arm) > 0 ? 1 : -1);
    const wall = other ? times(less(leg, other), 1 / apart(leg, other)) : times(chord, 1 / apart(to, next.to));
    const ahead = at(front, 0);
    const [aside, deep] = [-dot(arm, wall), dot(arm, front)]; // from the leg to the point
    /** Where the stone lies, for someone in front of the arch. It comes forward up to the height of the points. Above that it is upright. */
    const on = (x: number, y: number): Point => { const v = half.by(y); return at(toward(leg, toward(to, next.to, clamp((x - (1 - v) * aside) / (v * dot(chord, wall)), 0, NARROW)), v), y); };
    const lines = curved(half).map(([v, y], j, all) => {
      const [[v0, y0], [v1, y1]] = j ? [all[j - 1], all[min(j + 1, all.length - 1)]] : [[v, 0], [v, 1]]; // it begins upright
      const [over, rise] = [v1 - v0, y1 - y0];
      const size = hypot(over * aside, rise);
      const lean = hypot(over * deep, rise);
      const x = (1 - v) * aside;
      return { edge: [x, y] as Flat, inner: [x + (broad * rise) / size, max(foot + broad, y + (broad * over * aside) / size)] as Flat, out: at(times(front, rise / lean), (-over * deep) / lean) };
    });
    // Where its outer line comes to the height of the points, the stone bends, and so does the border.
    const k = lines.findIndex(({ inner: [, y] }) => y > point + TINY);
    if (k > 0 && lines[k - 1].inner[1] < point - TINY) {
      const [a, b] = [lines[k - 1], lines[k]];
      const t = (point - a.inner[1]) / (b.inner[1] - a.inner[1]);
      const part = (p: Flat, q: Flat): Flat => [mix(p[0], q[0], t), mix(p[1], q[1], t)];
      lines.splice(k, 0, { edge: part(a.edge, b.edge), inner: part(a.inner, b.inner), out: a.out });
    }
    const rows = lines.map(({ edge, inner, out }): Row => {
      const bend = (point - edge[1]) / (inner[1] - edge[1]);
      return [0, bend > 0 && bend < 1 ? bend : 0.5, 1].map((t) => { const y = mix(edge[1], inner[1], t); return { t, spot: on(mix(edge[0], inner[0], t), y), out: t && y > point - TINY ? ahead : out }; });
    });
    const upright = (from: Point, to: Point): Row => [0, 0.5, 1].map((t) => ({ t, spot: from.map((x, q) => mix(x, to[q], t)) as Point, out: ahead }));
    const [{ edge: [x0, y0] }, { edge: [x1, y1] }] = lines.slice(-2);
    const [first, , last] = rows[0].map(({ spot: [x, , z] }): Spot => [x, z]);
    return [
      upright(at(first, foot), at(last, foot + broad)),
      ...rows,
      upright(at(to, point), at(to, point + min(room, broad * hypot(1, (y1 - y0) / (x1 - x0))))),
    ];
  };
  const [first, last] = [upOne(arches[0], arches[1], before), upOne(arches.at(-1)!, arches.at(-2)!, after)];
  const creases = arches.slice(1, -1).map(({ to, half }, i): Row => {
    const [a, b] = [[arches[i].to, to], [to, arches[i + 2].to]].map(([from, to]): Spot => { const long = apart(from, to); return [(from[1] - to[1]) / long, (to[0] - from[0]) / long]; });
    return [0, 0.5, 1].map((t) => ({ t, spot: at(toward(leg, to, half.pier), half.foot + t * broad), out: at(times(plus(a, b), 1 / (1 + dot(a, b))), 0) }));
  });
  const rows = [...first.reverse(), ...creases, ...last];
  const solid = slab(2, rows.length - 1, (i, j) => {
    const { spot, out } = rows[j][2 - i];
    const way = rows[j][2].spot.map((x, q) => x - rows[j][0].spot[q]);
    const size = hypot(...way);
    const cut = min(CUT, 0.6 * size);
    // Its sides lead from the edge into the stone, or they would show in the niche.
    return [spot.map((x, q) => x + RAISED * out[q]) as Point, spot.map((x, q) => x - cut * out[q] + (i === 2 ? (cut * way[q]) / size : 0)) as Point];
  });
  // Its shading lines keep their distance from the edge. Its face comes first, three corners to a row.
  rows.flat().forEach(({ t }, k) => { solid.rulings[3 * (k - (k % 3) + 2 - (k % 3))] = -broad * t; });
  return solid;
}

/** A border across the foot of a niche that hangs, from one of its legs to the other. */
function sill([a, b]: Arch[], legs: Spot[], broad: number): Mesh {
  const [from, to] = [a, b].map(({ to, half }, i) => toward(legs[i], to, half.pier));
  const { at: spot, long } = wallOf(from, to, a.to);
  return slab(1, 1, (i, j) => { const y = a.half.foot + j * broad; return [at(spot(i * long, RAISED), y), at(spot(i * long, -2 * CUT), y)]; });
}

/** A wall of an open niche, from the leg in its corner to one of its own. */
interface Bay {
  wall: ReturnType<typeof wallOf>;
  /** From its own leg to the point of the niche. */
  arch: Half;
  /** Between the strips that run up beside both legs lies a round-headed panel: where its middle is along the wall, half its width, and its outline. */
  middle: number;
  wide: number;
  panel: Half;
}

/**
 * The stone in front of such a wall, which stands on the arch between its legs. Strips run up beside both of them, and lean out above to
 * the point of the niche. The one in the corner begins at the height `low`, where the leg there has its foot.
 */
function bay({ wall, arch, middle, wide, panel }: Bay, point: Spot, low: number, roof: number): Mesh {
  const [far, deep] = wall.of(point);
  const { flip, long } = wall;
  const spot = ([along, off]: Flat, y: number): Point => at(wall.at(along, off), y);
  const heights = [arch.foot, arch.springs, panel.point, roof, ...[panel, arch].flatMap((half) => curved(half).map(([, y]) => y))].sort((a, b) => a - b).filter((y, i, all) => !i || y - all[i - 1] > 1e-5);
  const last = arch.by(panel.point); // how far the strips have come where the panel ends
  const rows = [low, ...heights].map((y) => {
    const v = arch.by(y);
    const [from, to] = [v * far, long + v * (far - long)];
    const open = y < panel.point - 1e-5 ? max(0, min(wide * (1 - panel.by(y)), 0.98 * (middle - from), 0.98 * (to - middle))) : 0;
    const t = open ? 0 : clamp((1 - v) / (1 - last || 1));
    const ridge: Flat = [mix(far, middle, t), mix(deep, last * deep, t)];
    return {
      corner: spot([0, 0], y), leg: spot([long, 0], y),
      wall: [spot([middle - open, 0], y), spot([middle + open, 0], y)],
      edge: [spot(open ? [middle - open, v * deep] : ridge, y), spot(open ? [middle + open, v * deep] : ridge, y)],
      from: spot([from, v * deep], y), to: spot([to, v * deep], y),
    };
  });
  type Row = (typeof rows)[number];
  const top = rows.length - 1;
  const row = (height: number) => 1 + heights.findIndex((y) => y >= height - 1e-5);
  const [shut, springs] = [row(panel.point), row(arch.springs)];
  const face = (from: number, to: number, a: (row: Row) => Point, b: (row: Row) => Point, flat = true) =>
    to <= from ? [] : [patch(1, to - from, (i, j) => (i ? b : a)(rows[from + j]), { flip, ...(flat ? upright(a(rows[0]), b(rows[0])) : level) })];
  const strips = (first: number, a: (row: Row) => Point, b: (row: Row) => Point) => [...face(first, springs, a, b), ...face(max(first, springs), top, a, b, false)];
  const beside = ({ corner, wall, edge, from }: Row) => [corner, wall[0], edge[0], from];
  const beyond = ({ leg, wall, edge, to }: Row) => [wall[1], leg, to, edge[1]];
  return merge([
    ...face(0, top, (row) => row.corner, (row) => row.wall[0]),
    ...face(0, shut, (row) => row.wall[0], (row) => row.edge[0], false),
    ...strips(0, (row) => row.edge[0], (row) => row.from),
    ...face(0, top, (row) => row.from, (row) => row.corner),
    lid(beside(rows[0]), false, flip),
    lid(beside(rows[top]), true, flip),
    ...face(1, top, (row) => row.wall[1], (row) => row.leg),
    ...face(1, top, (row) => row.leg, (row) => row.to),
    ...strips(1, (row) => row.to, (row) => row.edge[1]),
    ...face(1, shut, (row) => row.edge[1], (row) => row.wall[1], false),
    lid(beyond(rows[1]), false, flip),
    lid(beyond(rows[top]), true, flip),
  ]);
}

/** A small column. */
function colonnette(half: number, height: number): Mesh {
  const shaft = 0.72 * half;
  const [foot, head] = [min(0.6 * half, 0.1 * height), min(2.6 * half, 0.35 * height)];
  const neck = height - head;
  const ring = (from: number, high: number, out: number) => curve(6, (t): RZ => [shaft + out * sin(t * PI), from + high * t]);
  return lathe([
    ring(0, foot, half - shaft),
    [[shaft, foot], [shaft, neck]],
    ring(neck, 0.16 * head, 0.5 * (half - shaft)),
    curve(8, (t) => [mix(half, shaft, cos((t * PI) / 2)), neck + head * mix(0.16, 0.8, t)]),
    [[half, neck + 0.8 * head], [half, height]],
  ], 32);
}

const shifted = (mesh: Mesh, by: Point): Mesh => ({ ...mesh, positions: mesh.positions.map((x, k) => x + by[k % 3]) });

// ---- All of it ------------------------------------------------------------------------------------------------------------

/** Tiers from the bottom up, on something that is `near` wide from its axis and ends at the height `foot`. */
export function nichesOn(niches: Niches, foot: number, near: number) {
  const { neck, tiers, face, deep } = niches;
  const first = neck?.deep ?? deep; // how deep the first niches are
  const plan = niches.plan === 'square' ? square(niches, face!.deep) : rings(niches, near + first, tiers.map(({ height }) => height), face?.deep);
  const feet = [foot + (neck?.height ?? 0)];
  for (const { height } of tiers) feet.push(feet.at(-1)! + height);
  const plates = tiers.map(({ plate, height }) => min(plate, 0.3 * height));
  const rims = tiers.map(({ rim, height }) => min(rim, 0.12 * height));
  const points = tiers.map((_, k) => feet[k + 1] - plates[k] - ABOVE * rims[k]);
  const top = feet.at(-1)! + (face?.height ?? 0);
  /** Up to where the stone of a tier goes on: into the next plate, or to the top. */
  const roofs = tiers.map((_, k) => { const next = plan.outlines.findIndex((outline, j) => j > k && outline); return next < 0 ? top : feet[next] - 0.5 * plates[next - 1]; });
  const source = (k: number) => `niches.tiers.${k}`;

  const solids: Solid[] = [];
  const attached: Solid[][] = [];
  const sheets: { at: string; pieces: (Piece & { lobe: number })[] }[] = [];
  const turns = evenly(plan.turns).slice(1).map((t) => t * 2 * PI);
  /** Everything of one sort, repeated round the axis. */
  const around = (source: string, name: string, meshes: Mesh[], angles = turns) =>
    angles.flatMap((angle, k) => meshes.map((mesh, i) => ({ name: `${source}/${name}-${String(k * meshes.length + i).padStart(2, '0')}`, source, mesh: turned(mesh, angle) })));
  /** What lies on the stone. Each is a thing of its own. */
  const attach = (made: Solid[]) => { if (made.length) attached.push(made.map((solid, lobe) => ({ ...solid, lobe }))); };

  const hangs = (niche: Niche) => niche.deep === 0;
  const pierOf = (k: number, leg: Spot, long: number) => (leg[2] === undefined ? tiers[k].pier : min(0.45, leg[2] / long));
  const arch = (k: number, leg: Spot, to: Spot): Arch => { const long = apart(leg, to); return { to, half: half({ ...tiers[k], pier: pierOf(k, leg, long) }, long, feet[k], points[k]) }; };
  /** The head of a panel is lower than the arches in front of it, and rounder. */
  const headOf = (k: number, pier: number, long: number, most = Infinity) => half({ pier, spring: 0, tip: mix(tiers[k].tip, 1, 0.6) }, long, feet[k], min(most, mix(feet[k], points[k], tiers[k].head)));
  const closed = ({ tier: k, legs, point, single }: Niche) => {
    const wall = wallOf(legs[0], legs[1], point);
    const far = clamp(wall.of(point)[0], 0.2 * wall.long, 0.8 * wall.long);
    const arches = legs.map((leg, i) => { const long = i ? wall.long - far : far; return single ? arch(k, leg, point).half : headOf(k, pierOf(k, leg, long), long); });
    return { wall, far, arches };
  };
  const opened = ({ tier: k, legs, point }: Niche, corner: Spot) => legs.map((leg): Bay => {
    const wall = wallOf(corner, leg, point);
    const far = max(TINY, wall.of(point)[0]);
    const strip = pierOf(k - 1, corner, wall.long);
    // If the niche is much deeper than wide, its strips soon lean out past the panel. So they are narrow there, and the panel is low.
    const long = apart(leg, point);
    const arch = half({ ...tiers[k], pier: min(pierOf(k, leg, long), (0.8 * strip * wall.long) / far) }, long, feet[k], points[k]);
    const [middle, wide] = [((1 + strip - arch.pier) * wall.long) / 2, ((1 - strip - arch.pier) * wall.long) / 2];
    return { wall, arch, middle, wide, panel: headOf(k, 0, wide, arch.at(min(1, (0.85 * middle) / far))) };
  });

  // Walls and plates, from the inside out.
  const { outlines, lid: cover } = plan;
  const isCorner = (leg: Spot) => (spot: Spot) => apart(spot, leg) < TINY;
  /** How far the walls of each tier lie behind its legs: no further than a leg can hide the corner where two of them meet. */
  const sunk = outlines.map((outline, k) => {
    const wanted = k ? deep : first;
    if (!outline) return wanted;
    const corners = grown(outline, -1);
    return min(wanted, ...plan.niches.filter((niche) => niche.tier === k && !hangs(niche)).flatMap((niche) => {
      const { wall, far, arches } = closed(niche);
      return niche.legs.map((leg, i) => {
        const corner = corners[outline.findIndex(isCorner(leg))];
        const along = (x: number) => (i ? wall.long - x : x); // from this leg
        const aside = corner ? along(wall.of(corner)[0]) : 0;
        return aside > TINY ? (0.95 * arches[i].pier * along(far)) / aside : wanted;
      });
    }));
  });
  const walled = outlines.map((outline, k) => outline && grown(outline, -sunk[k]));
  outlines.forEach((outline, k) => {
    if (!outline) return;
    const inNeck = !k && neck;
    const mesh = prism(walled[k]!, k ? feet[k] - 0.5 * plates[k - 1] : foot, roofs[k], [0, 0]);
    solids.push({ name: inNeck ? 'niches.neck/wall' : `${source(k)}/wall`, source: inNeck ? 'niches.neck' : source(k), mesh, ground: !!(tiers[k].foliage || (inNeck && neck.foliage)) });
  });
  [...outlines.slice(1), cover].forEach((outline, k) => {
    if (!outline || plates[k] < TINY) return;
    const [low, high] = [feet[k + 1] - plates[k], feet[k + 1]];
    const edge = grown(outline, LEDGE);
    const cut = !k && niches.plan === 'square' && niches.rosettes > 0;
    solids.push({ name: `${source(k)}/plate`, source: source(k), mesh: prism(cut ? edge.filter(([x, z]) => abs(x) + abs(z) < 2 * plan.flat!.middle[0]) : edge, low, high, [0, 0]) });
    if (cut) solids.push(...around('niches', 'rosette', [corner(niches.rosettes, low, high)]));
  });

  tiers.forEach(({ foliage }, k) => {
    const here = plan.niches.filter(({ tier }) => tier === k);
    solids.push(...around(source(k), 'niche', here.flatMap((niche) => {
      const { legs, point, corner } = niche;
      if (corner) return opened(niche, corner).map((wall) => bay(wall, point, feet[k - 1], roofs[k]));
      const { wall, far, arches } = closed(niche);
      const back = times(wall.out, -sunk[k]);
      return legs.map((leg, i) => fan(leg, [{ to: wall.at(far), half: arches[i] }, arch(k, leg, point)], roofs[k], hangs(niche) ? undefined : { back, corner: walled[k]![outlines[k]!.findIndex(isCorner(leg))] ?? plus(leg, back) }));
    })));
    const fronts = plan.fronts.filter(({ tier }) => tier === k).map(({ legs, points }) => ({ legs, arches: points.map((point) => arch(k, legs[1], point)) }));
    solids.push(...around(source(k), 'leg', fronts.flatMap(({ legs, arches }) => arches.slice(1).map((next, i) => fan(legs[1], [arches[i], next], roofs[k])))));
    if (rims[k] >= 0.004) {
      attach(around(source(k), 'border', fronts.map(({ legs, arches }) => border(legs, arches, rims[k], ABOVE * rims[k]))));
      attach(around(source(k), 'sill', here.filter(hangs).map(({ legs, point }) => sill(legs.map((leg) => arch(k, leg, point)), legs, rims[k]))));
    }
    // What grows on the neck fills the first niches as well.
    if (foliage && (k || !neck?.foliage)) {
      const leaves = here.filter(({ single }) => !single).map((niche) => inNiche(niche, foliage));
      // All niches of a ring are of one kind. If one of them is too narrow for foliage, none has any.
      if (niches.plan === 'square' || leaves.every(({ length }) => length)) attach(around(`${source(k)}.foliage`, 'leaf', leaves.flat()));
    }
  });
  // Under a niche between two legs that hang, there is stone.
  const shields = plan.niches.filter(hangs).map(({ legs: [a, b] }) => prism([a, b, [0, 0]], feet[0], roofs[0]));
  solids.push(...around(source(0), 'shield', shields));
  solids.push(...around('niches.face', 'panel', plan.fills.map((outline) => prism(outline, points[1] + 0.4 * plates[1], top))));

  const { wall } = plan;
  const walls = evenly(outlines[0]!.length).slice(1).map((t) => t * 2 * PI);
  if (neck) {
    // The columns stand at the corners of the wall, and the legs on them a little further out.
    const corner = times(wall.to, 1 - sunk[0] / apart(toward(wall.from, wall.to, 0.5), [0, 0]));
    const column = min(neck.column, 0.9 * tiers[0].pier * apart(wall.to, plan.fronts[0]?.points[0] ?? wall.from));
    if (column >= 0.01) solids.push(...around('niches.neck', 'column', [shifted(colonnette(column, feet[0] - foot), at(corner, foot))], walls));
    if (neck.foliage) attach(around('niches.neck.foliage', 'leaf', onNeck(neck.foliage, column), walls));
  }

  if (face) {
    const { tier: k, openings, back, slope } = plan.face!;
    const low = k ? points[k - 1] : feet[0];
    const made = facing(openings.map(({ middle, arches }) => opening(middle, low, arches.map(({ tier, from, to }, i) => ({
      from, to, half: half({ ...tiers[tier], pier: i ? mix(tiers[tier].pier, face.pier, 0.5) : face.pier }, from - to, feet[tier], points[tier]),
    })))), { half: back + face.deep, back, slope, foot: low, top, rim: face.rim, loops: face.loops, foliage: face.foliage });
    solids.push(...around('niches.face', 'side', [made.stone]).map((side) => ({ ...side, ground: made.foliage.length + made.sheet.length > 0 })));
    attach(around('niches.face', 'border', made.border));
    attach(around('niches.face.foliage', 'leaf', made.foliage));
    if (made.sheet.length) sheets.push({ at: 'niches.face.foliage', pieces: made.sheet });
  }
  return { solids, attached, sheets, top: { y: top, half: plan.face ? plan.face.back + face!.deep : max(...cover!.map(([, z]) => z)) } };

  /** A flat corner of the first plate, as a tile of its own, with a rosette cut into it from below. It reaches a little way into the rest. */
  function corner(size: number, low: number, high: number): Mesh {
    const { middle: [x, z], room } = plan.flat!;
    const edge = evenly(PETALS * HOLLOW).slice(1).map((_, i): Flat => {
      const angle = ((2 * i - HOLLOW) * PI) / (PETALS * HOLLOW);
      const far = (SQRT2 * (room + LEDGE)) / (abs(sin(angle)) + abs(cos(angle)));
      return [far * sin(angle), far * cos(angle)];
    });
    // Half way up the plate the wall above it begins, so the hollows end below that.
    const sole = rosette(size * room, PETALS, min(0.16 * size * room, 0.45 * (high - low)), edge, (across, up, height) => [x + across, low - height, z + up]);
    return prism(edge.map(([across, up]): Spot => [x + across, z + up]), low, high, [x, z], sole);
  }

  /** Foliage on a wall. Places on it count from a spot at its foot, to the right as seen from outside. */
  function onWall(look: Foliage, outline: Flat[], from: Spot, out: Spot, source: string): Mesh[] {
    const inside = within([outline]);
    const [wide, heights] = [max(...outline.map(([x]) => x)), outline.map(([, y]) => y)];
    const low = min(...heights);
    const field: Field = { inside: (x, y) => inside(x, y) - 0.012, low, high: max(...heights), half: wide, roots: [[0, low]] };
    const place: Place = (x, y, height) => at(plus(plus(from, [out[1], -out[0]], x), out, height), y);
    const sheet = (wide < 1.7 * look.size ? ferns : arabesque)(look, field);
    if (sheet.length && !sheets.some((sheet) => sheet.at === source)) sheets.push({ at: source, pieces: sheet });
    return sheet.map((piece) => solidOf(piece, place, CUT, 4));
  }

  /** Where the panel of a closed niche ends, from its left foot up and down to its right one. Places count from the left leg. */
  function headed(niche: Niche): Flat[] {
    const { wall, far, arches: [a, b] } = closed(niche);
    return [
      ...curved(a).map(([v, y]): Flat => [v * far, y]),
      ...curved(b).map(([v, y]): Flat => [wall.long - v * (wall.long - far), y]).reverse(),
    ];
  }

  function inNiche(niche: Niche, look: Foliage): Mesh[] {
    const { tier: k, corner } = niche;
    if (!corner) {
      const { wall } = closed(niche);
      const outline = headed(niche);
      const [low, high] = [outline[0], outline.at(-1)!];
      const middle = (low[0] + high[0]) / 2;
      return onWall(look, [[low[0], feet[k]], ...outline, [high[0], feet[k]]].map(([x, y]): Flat => [x - middle, y]), wall.at(middle, -sunk[k]), wall.out, `${source(k)}.foliage`);
    }
    return opened(niche, corner).flatMap(({ wall, middle, wide, panel }) => {
      const edge = curved(panel).map(([v, y]): Flat => [wide * (1 - v), y]);
      return onWall(look, [[-wide, feet[k]], ...edge.map(([x, y]): Flat => [-x, y]), ...edge.slice().reverse(), [wide, feet[k]]], wall.at(middle), wall.out, `${source(k)}.foliage`);
    });
  }

  /** Between two columns, and up into the niches above them. */
  function onNeck(look: Foliage, column: number): Mesh[] {
    const side = wallOf(wall.from, wall.to, plus(wall.from, wall.to));
    const wide = side.long / 2 - 1.15 * column - 0.01;
    const heads = wall.niches.flatMap((niche) => {
      const from = side.of(niche.legs[0])[0] - side.long / 2;
      const outline = headed(niche).map(([x, y]): Flat => [clamp(x + from, -wide, wide), y]);
      return [[outline[0][0], feet[0]] as Flat, ...outline, [outline.at(-1)![0], feet[0]] as Flat];
    });
    const above = heads.length ? heads : [-wide, wide].map((x): Flat => [x, feet[0]]);
    return onWall(look, [[-wide, foot + 0.01], ...above, [wide, foot + 0.01]], side.at(side.long / 2, -sunk[0]), side.out, 'niches.neck.foliage');
  }
}
