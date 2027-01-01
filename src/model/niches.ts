// Tiers of niches, as in the Alhambra and under the domes of Islam (muqarnas). Small piers stand on the edge of what is below. Half
// arches rise from them and meet in points that hang in front, and between those the piers open out like fans and carry the next
// tier. So it leads from a narrow neck to a wide slab, and from a plan with eight sides to a square.
//
// Every half arch lies in an upright plane, from the foot of a pier to the point where it ends. Behind it, a niche is a cell: its walls
// stand upright up to where the arch springs. From there on they all close toward that point, each keeping the way it faces.
import { arabesque, ferns, within, type Field } from './arabesque.ts';
import type { Solid } from './core.ts';
import { evenly, slab, solidOf, type Flat, type Piece, type Place } from './flat.ts';
import { clamp, mix, type RZ } from './math.ts';
import { merge, patch, turned, type Mesh, type Point } from './mesh.ts';
import { curve, lathe, many, sweep } from './plan.ts';
import type { Foliage, Niche } from './preset.ts';

const LEDGE = 0.02; // how far the plate on a tier stands out
const SHELL = 0.05; // thickness of the stone in front of the cells
const INSET = 0.035; // how much narrower a cell is than the opening in front of it
const BACKED = 0.05; // stone behind the deepest cell
const TINY = 1e-3;
const CUT = 0.03; // how far foliage reaches into the stone
const { PI, abs, hypot, max, min, round, sin, cos, sqrt, tan } = Math;

/** An opening between two piers, laid out flat. It is alike on both sides of its middle. Where that is a corner of the plan, each side has half of it. */
interface Opening {
  middle: number;
  /** Half its width at its foot. */
  half: number;
  /** -1 or 1 if it lies across the corner at the left or right end of its side. */
  end: -1 | 0 | 1;
  /** Is the back of its cell folded, or flat? */
  folded: boolean;
  /** Half its width at some heights, from its foot to its crown. */
  outline: Flat[];
  /** The same where its cell begins. These points belong to those of the outline one by one. */
  inner: Flat[];
  /** The heights at which the outline has a corner. */
  corners: number[];
  /** Up to where its jambs are upright. */
  jambs: number;
  /** Half the width of a straight lintel between the curves of its arch. */
  lintel: number;
  /** If it closes in several steps: half the width of the cell just below and just above the last shoulder. */
  shoulder?: [below: number, above: number];
}

/** A place as seen from above: to the right, and toward the viewer. */
type Spot = [x: number, z: number];
/** An upright line that bends forward higher up. It is given by the heights of the front of its tier. */
type Edge = (y: number) => Spot;

/** What lies behind an opening. */
interface Cell {
  /** Its walls from left to right, and the two places behind each where its stone ends. */
  walls: { left: Edge; right: Edge; behind: [Spot, Spot] }[];
  /** Where two walls meet in a crease that can have ornament on both sides. */
  folds: { left: Edge; crease: Edge; right: Edge }[];
  /** The back, if it is flat. */
  flat?: number;
}

/** Tiers from the bottom up, on something that is `half` wide from its axis and ends at the height `foot`. */
export function nichesOn(tiers: Niche[], foot: number, half: number) {
  const solids: Solid[] = [];
  const attached: Solid[][] = [];
  let [y, was] = [foot, half];
  tiers.forEach((tier, k) => {
    const source = `niches.${k}`;
    const plate = min(tier.plate, 0.3 * tier.height);
    const [near, high] = [was + tier.step, tier.height - plate];
    /** What one side has, on all of them. */
    const around = (name: string, meshes: Mesh[], o: { ground?: boolean; of?: string } = {}): Solid[] =>
      Array.from({ length: tier.sides * meshes.length }, (_, i): Solid => {
        const mesh = turned(meshes[i % meshes.length], (Math.floor(i / meshes.length) * 2 * PI) / tier.sides);
        return { name: `${source}/${name}-${String(i).padStart(2, '0')}`, source: source + (o.of ?? ''), lobe: i, mesh, ground: o.ground };
      });
    const made = side(tier, near, high, y);
    solids.push({ name: `${source}/core`, source, mesh: prism(tier.sides, made.core, y, y + tier.height) });
    solids.push(...around('cell', made.cells, { ground: !!tier.panels }), ...around('side', [made.front], { ground: !!tier.foliage }), ...around('column', made.columns));
    attached.push(...[around('lobe', made.lobes, { ground: true, of: '.panels' }), around('panel', made.panels, { of: '.panels' }), around('rim', made.rims), around('foliage', made.foliage, { of: '.foliage' })].filter(({ length }) => length));
    const far = near + tier.out + (plate ? LEDGE : 0);
    if (plate) solids.push({ name: `${source}/plate`, source, mesh: prism(tier.sides, far, y + high, y + tier.height) });
    [y, was] = [y + tier.height, far];
  });
  return { solids, attached, top: { y, half: was } };
}

const prism = (sides: number, half: number, from: number, to: number) => sweep(many({ half, sides, bow: 0 }), [[0, from], [0, to]]);

/** Divides a side that reaches `long` to the left and right into openings. */
function openingsOf(tier: Niche, long: number, high: number): { openings: Opening[]; pier: number } {
  const { count, corner, middle, rise } = tier;
  const shares = Array.from({ length: count }, (_, i) => (i === (count - 1) / 2 ? middle : 1));
  const step = (2 * long) / (shares.reduce((sum, share) => sum + share, 0) + corner);
  const pier = (tier.pier * step * min(...shares, corner || 1)) / 2;
  let at = -long + (corner * step) / 2;
  // One in the middle with a width of its own is a place for a picture, so it keeps a flat back.
  const bays: Pick<Opening, 'middle' | 'half' | 'end' | 'folded'>[] = shares.map((share) => {
    at += share * step;
    return { middle: at - (share * step) / 2, half: (share * step) / 2 - pier, end: 0, folded: tier.fold >= 0.5 && share === 1 };
  });
  if (corner) {
    const half = (corner * step) / 2 - pier;
    bays.unshift({ middle: -long, half, end: -1, folded: false });
    bays.push({ middle: long, half, end: 1, folded: false });
  }
  const widths = bays.map(({ half }) => half);
  const [least, most] = [min(...widths), max(...widths)];
  const openings = bays.map((bay): Opening => {
    // Either wide ones are larger arches, or all are as high, and the widest have a straight lintel between their curves.
    const share = mix(1, bay.half / most, rise);
    return { ...bay, ...arch(tier, bay.half, mix(min(2 * least, bay.half), bay.half, min(1, 2 * rise)), share, tier.crown * high * share) };
  });
  return { openings, pier };
}

/** The outline of an opening, `half` its width. Its arch takes up `curved` of that on each side, and closes in one step or in several, with a shoulder between two. */
function arch({ spring, tip, foils }: Niche, half: number, curved: number, share: number, crown: number): Pick<Opening, 'outline' | 'inner' | 'corners' | 'jambs' | 'lintel' | 'shoulder'> {
  const steps = max(1, round(foils * share));
  const lintel = half - curved;
  /** How far from the lintel each step begins and ends. */
  const begins = (i: number) => (i < steps ? curved * (1 - i / (steps - 0.55)) : 0);
  const ends = (i: number) => (i < steps - 1 ? mix(begins(i + 1), begins(i), 0.2) : 0);
  // It is as high as compasses draw it, or lower where there is no room. If some height is left over, its jambs are higher.
  const radius = 1 + 3 * (1 - tip); // of both its arcs, in halves of its width. Round ones share one centre
  const slender = sqrt(2 * radius - 1);
  const all = evenly(steps).slice(1).reduce((sum, _, i) => sum + slender * (begins(i) - ends(i)) + (ends(i) && ends(i) - begins(i + 1)), 0);
  const room = (1 - spring) * crown;
  const flatter = min(1, room / all);
  const over = room - flatter * all;
  const jambs = spring * crown + (steps === 1 ? over : 0);
  const inset = min(INSET, ...evenly(steps).slice(1).map((_, i) => 0.3 * min(1, max(0.1, flatter * slender)) * (begins(i) - ends(i))));
  const [outline, inner]: [Flat[], Flat[]] = [[], []];
  const put = (x: number, y: number, x1: number, y1: number) => { outline.push([x, y]); inner.push([x1, y1]); };
  const corners = [0];
  put(half, 0, half - inset, 0);
  let y = jambs;
  if (y > TINY) put(half, y, half - inset, y);
  for (let i = 0; i < steps; i++) {
    const [from, to] = [lintel + begins(i), lintel + ends(i)];
    if (i) {
      const last = lintel + ends(i - 1);
      put(last, y + TINY, last - inset, y + TINY - inset);
      corners.push(y + TINY);
      y += TINY + flatter * (last - from);
      put(last, y, last - inset, y - inset);
      put(from, y + TINY, from - inset, y + TINY - inset);
      corners.push(y, y + TINY);
      y += TINY + over / (steps - 1);
      put(from, y, from - inset, y);
    }
    const high = flatter * slender * (from - to);
    for (let j = 1; j <= 14; j++) {
      const v = sin((j * PI) / 28);
      const wide = max(0, sqrt(max(0, radius ** 2 - (v * slender) ** 2)) - (radius - 1));
      put(mix(to, from, wide), y + v * high, mix(to, from - inset, wide), y + v * max(0, high - inset)); // both arcs have one centre
    }
    y += high;
  }
  if (lintel > TINY) {
    corners.push(y);
    y += TINY;
    put(0, y, 0, y - inset);
  }
  const shoulder: Opening['shoulder'] = steps > 1 ? [lintel + ends(steps - 2) - inset, lintel + begins(steps - 1) - inset] : undefined;
  return { outline, inner, corners: [...corners, y], jambs, lintel, shoulder };
}

/** At a height of the front: half the width of an opening, how far its arch has closed, and half the width and height of its cell there. */
function across({ outline, inner, half, lintel }: Opening, y: number, high: number): { wide: number; shut: number; cell: Flat } {
  const next = outline.findIndex(([, top]) => top >= y - 1e-9);
  if (next < 0) {
    const [crown, under] = [outline.at(-1)![1], inner.at(-1)![1]];
    return { wide: 0, shut: 1, cell: [0, mix(under, high, (y - crown) / (high - crown))] };
  }
  const i = max(1, next);
  const [[w0, y0], [w1, y1]] = [outline[i - 1], outline[i]];
  const t = clamp((y - y0) / (y1 - y0));
  const wide = mix(w0, w1, t);
  return { wide, shut: clamp((half - wide) / (half - lintel)), cell: [mix(inner[i - 1][0], inner[i][0], t), mix(inner[i - 1][1], inner[i][1], t)] };
}

/** One side of a tier, the one that faces the viewer. Its foot is `near` from the axis and at the height `up`, and it rises `high` from there. */
function side(tier: Niche, near: number, high: number, up: number) {
  const { out } = tier;
  const slope = tan(PI / tier.sides); // how far a corner lies from the middle of its side, for each 1 from the axis
  const { openings, pier } = openingsOf(tier, near * slope, high);
  const [first, last] = [openings[0], openings.at(-1)!];
  const shell = near - SHELL; // where the cells begin

  // Everything on a side has the same rows: those that any opening needs.
  const wanted = openings.flatMap(({ outline }) => outline.map(([, y]) => y)).sort((a, b) => a - b);
  const levels = wanted.filter((y, i) => y <= high - 2e-5 && !(y - wanted[i - 1] < 1e-5)).concat(high);
  const jambs = min(...openings.map(({ jambs }) => jambs));
  const columns = tier.columns >= 0.5 && jambs > 2 * pier;
  const foot = columns ? jambs : 0; // of the stone, if it stands on columns

  /** Where the middle of an opening is, some way from the axis. Across a corner, that leans out with the two sides. */
  const centre = ({ middle, end }: Opening, z: number) => (end ? end * z * slope : middle);
  /** How wide the cell of an opening is, compared with its inner outline. Across a corner, what lies further back is nearer to the corner. */
  const scale = ({ half, end, inner }: Opening) => (end ? 1 - (slope * SHELL) / max(inner[0][0], slope * SHELL + 0.2 * half) : 1);
  const shutAt = (opening: Opening, y: number) => across(opening, y, high).shut;

  /** Where stone and opening meet, at a height: in front and at the back. */
  interface Jamb { at: (y: number) => [front: Point, back: Point]; corners: number[] }
  /** The left jamb of an opening (-1) or its right one (1). */
  const jamb = (opening: Opening, way: number): Jamb => ({
    corners: opening.corners,
    at: (y) => {
      const { wide, shut, cell } = across(opening, y, high);
      const z = near + out * shut;
      return [[centre(opening, z) + way * wide, up + y, z], [centre(opening, shell) + way * scale(opening) * cell[0], up + cell[1], shell]];
    },
  });
  /** The end of a side without an opening there. The pier at a corner has two arms, one along each side. */
  const mitre = (way: -1 | 1): Jamb => ({
    corners: [0],
    at: (y) => { const z = near + out * shutAt(way < 0 ? first : last, y); return [[way * z * slope, up + y, z], [way * shell * slope, up + y, shell]]; },
  });

  /** The ridge of a pier that opens out like a fan. It fades toward the top, where the fan ends in a straight line. */
  const ridged = out > 0 && !columns;
  const ridge = (left: Opening, right: Opening, y: number): Point => {
    const shut = max(shutAt(left, y), shutAt(right, y));
    return [(left.middle + left.half + right.middle - right.half) / 2, up + y, near + mix(0.7 * pier, out, shut)];
  };
  /** The stone between two openings, from its foot up. */
  function stone(left: Jamb, right: Jamb, middle?: (y: number) => Point): Mesh {
    const rows = levels.filter((y) => y >= foot);
    const top = rows.length - 1;
    const edges = rows.map((y) => {
      const [l, r] = [left.at(y), right.at(y)];
      return middle ? [l, [middle(y), l[1].map((x, q) => (x + r[1][q]) / 2) as Point], r] : [l, r];
    });
    const spans = edges[0].length - 1;
    const inside = ({ corners }: Jamb, which: number) => {
      const kinks = [0, ...corners.map((y) => rows.findIndex((level) => level >= y - 1e-5)).filter((j) => j > 0 && j < top), top];
      return kinks.slice(1).map((to, k) => patch(1, to - kinks[k], (i, j) => edges[kinks[k] + j][which][1 - i], { flip: which > 0 }));
    };
    const lid = { lay: 'flat', rule: ([x, , z]: Point): [number, number] => [x, z] } as const;
    return merge([
      ...Array.from({ length: spans }, (_, k) => patch(1, top, (i, j) => edges[j][k + i][0], out ? { rule: ([, y]) => [y, 0] } : { lay: 'flat', rule: ([x, y]) => [x, y] })),
      patch(spans, top, (i, j) => edges[j][i][1], { flip: true, lay: 'upright' }),
      ...inside(left, 0),
      ...inside(right, spans),
      patch(spans, 1, (i, k) => edges[0][i][1 - k], lid),
      patch(spans, 1, (i, k) => edges[top][i][k], lid),
    ]);
  }
  const between = openings.slice(1).map((opening, i) => stone(jamb(openings[i], 1), jamb(opening, -1), ridged ? (y) => ridge(openings[i], opening, y) : undefined));
  const stones = tier.corner ? between : [stone(mitre(-1), jamb(first, -1)), ...between, stone(jamb(last, 1), mitre(1))];

  // Behind the stone are the cells. The one across the right corner belongs to this side, that at the left to the next.
  const deepest = shell - max(0.01, tier.deep - SHELL);
  const core = deepest - 0.6 * BACKED;
  const own = openings.filter(({ end }) => end >= 0);
  const cells = own.map((opening) => cellOf(opening, { slope, shell, deepest, pier, high, scale: scale(opening) }));
  const heightAt = (opening: Opening, y: number) => across(opening, y, high).cell[1];
  const walled = cells.map(({ walls }, n) => {
    const opening = own[n];
    const x0 = opening.end ? 0 : opening.middle;
    const kinks = [0, ...opening.corners.map((y) => levels.findIndex((level) => level >= y - 1e-5)).filter((j) => j > 0 && j < levels.length - 1), levels.length - 1];
    return merge(walls.flatMap(({ left, right, behind }) => kinks.slice(1).flatMap((to, k) => (to === kinks[k] ? [] : [slab(1, to - kinks[k], (i, j) => {
      const y = levels[kinks[k] + j];
      const [x, z] = (i ? right : left)(y);
      const height = up + heightAt(opening, y);
      return [[x0 + x, height, z], [x0 + behind[i][0], height, behind[i][1]]];
    }, 'upright')]))));
  });

  const piers = openings.slice(1).map((opening, i) => (openings[i].middle + openings[i].half + opening.middle - opening.half) / 2);
  const column = columns ? colonnette(0.96 * pier, jambs) : undefined;
  const posts = [...piers, ...(tier.corner ? [] : [(near - pier) * slope])]; // that at its left belongs to the next side
  const broad = min(tier.rim, 0.9 * pier);

  /** The front at a height, as seen from above: the places where it has an edge, from left to right. */
  const front = remembered((y: number): Spot[] => [
    ...(tier.corner ? [] : [mitre(-1).at(y)[0]]),
    ...openings.flatMap((opening, i) => [
      ...(opening.end < 0 ? [] : [jamb(opening, -1).at(y)[0]]),
      ...(opening.end > 0 ? [] : [jamb(opening, 1).at(y)[0]]),
      ...(ridged && i < openings.length - 1 ? [ridge(opening, openings[i + 1], y)] : []),
    ]),
    ...(tier.corner ? [] : [mitre(1).at(y)[0]]),
  ].map(([x, , z]): Spot => [x, z]));
  const onFront: Place = (x, y, height) => {
    const line = front(clamp(y, 0, high));
    const i = clamp(line.findIndex(([right]) => right >= x), 1, line.length - 1);
    const [[x0, z0], [x1, z1]] = [line[i - 1], line[i]];
    const z = (x1 - x0 > 1e-9 ? mix(z0, z1, clamp((x - x0) / (x1 - x0))) : z1) + height;
    return [clamp(x, -z * slope, z * slope), up + clamp(y, 0, high), z];
  };

  return {
    core,
    cells: walled,
    front: merge(stones),
    columns: column ? posts.map((x) => shifted(column, [x, up, near - pier])) : [],
    rims: broad < 0.004 ? [] : openings.map((opening) => border(opening, (y, way) => jamb(opening, way).at(y)[0][0], broad, foot, onFront)),
    ...(tier.panels ? inCells(tier.panels, own, cells, levels, high, up) : { lobes: [], panels: [] }),
    foliage: !tier.foliage ? [] : out ? onFans(tier.foliage) : onWall(tier.foliage),
  };

  /** Foliage all over an upright front. It springs from between the arches. */
  function onWall(look: Foliage): Mesh[] {
    const open = within(openings.map(({ middle, outline }) => bothSides(outline).map(([x, y]): Flat => [middle + x, y])));
    const inside = (x: number, y: number) => min(near * slope - abs(x), high - y, y, -open(x, y) - broad) - 0.012;
    const roots = piers.filter((at) => at > -1e-6).map((at): Flat => [at, evenly(60).map((t) => t * high).find((y) => inside(at, y) > 0.25 * look.size) ?? high]);
    return arabesque(look, { inside, low: 0, high, half: near * slope, roots }).map((piece) => solidOf(piece, onFront, CUT, 4, 'upright'));
  }
  /** Foliage that springs from the foot of each pier and spreads on its fan. */
  function onFans(look: Foliage): Mesh[] {
    const fans = openings.slice(1).map((right, i) => ({ at: piers[i], left: openings[i], right }));
    return fans.flatMap(({ at, left, right }) => {
      const halves = levels.map((y): Flat => [min(at - jamb(left, 1).at(y)[0][0], jamb(right, -1).at(y)[0][0] - at), y]);
      const edge = within([bothSides(halves)]);
      const inside = (x: number, y: number) => edge(x, y) - broad - 0.008;
      const low = evenly(40).map((t) => t * high).find((y) => inside(0, y) > 0) ?? high;
      const half = max(...halves.map(([x]) => x));
      return ferns(look, { inside, low, high, half, roots: [[0, low]] }).map((piece) => solidOf(piece, (x, y, height) => onFront(at + x, y, height), CUT, 4, 'upright'));
    });
  }
}

/** A closed outline, from half its width at some heights. */
const bothSides = (halves: Flat[]): Flat[] => [...halves.map(([x, y]): Flat => [-x, y]), ...halves.map(([x, y]): Flat => [x, y]).reverse()];

/** What lies behind an opening. Places count from the middle of that, but across a corner from the middle of its side. */
function cellOf(opening: Opening, { slope, shell, deepest, pier, high, scale }: { slope: number; shell: number; deepest: number; pier: number; high: number; scale: number }): Cell {
  const { middle, end, folded, lintel, shoulder } = opening;
  const wide = scale * opening.inner[0][0];
  const half = (y: number) => scale * across(opening, y, high).cell[0];
  const behind = deepest - BACKED;
  const toward = (from: Spot, to: Spot, by: (y: number) => number): Edge => (y) => { const t = by(y); return [mix(from[0], to[0], t), mix(from[1], to[1], t)]; };
  const wall = (left: Edge, right: Edge, ...behind: [Spot, Spot]) => ({ left, right, behind });
  if (end) {
    // Two walls that meet on the way from the axis to the corner. All of it closes toward that.
    const shut = (y: number) => 1 - half(y) / wide;
    const corner: Spot = [shell * slope, shell];
    const other = ([x, z]: Spot): Spot => { const along = (2 * (x * slope + z)) / (1 + slope * slope); return [along * slope - x, along - z]; }; // the same on the next side
    const z = max(deepest, shell - 0.66 * wide);
    const [jamb, back]: Spot[] = [[corner[0] - wide, shell], [z * slope, z]];
    const [outside, far]: Spot[] = [[corner[0] - wide - pier, shell], [behind * slope, behind]];
    const edges = [toward(jamb, corner, shut), toward(back, corner, shut), toward(other(jamb), corner, shut)];
    return { walls: [wall(edges[0], edges[1], outside, far), wall(edges[1], edges[2], far, other(outside))], folds: [{ left: edges[0], crease: edges[1], right: edges[2] }] };
  }
  // No cell may run into those of the next side.
  const back = min(shell - 0.01, max(deepest, (abs(middle) + wide + 0.01) / slope));
  const deep = shell - back;
  const thick = 0.42 * (shoulder?.[0] ?? 0); // half the width of the small pier that stands at the back of some
  /** Its stone reaches to that of its neighbours, or to where the next side begins. Where that comes too near to its middle, it ends further in front. */
  const limit = (way: number, z: number): Spot => {
    const from = max(z, (way * middle + thick + TINY) / slope);
    return [way * min(wide + pier + 0.003, slope * from - way * middle), from];
  };
  /** A spot, or an edge, on the other side of its middle. */
  const mirror = ([x, z]: Spot): Spot => [-x, z];
  const mirrored = (edge: Edge): Edge => (y) => mirror(edge(y));
  const left: Edge = (y) => [-half(y), shell];
  if (!folded || lintel > TINY) {
    const corner: Edge = (y) => [-half(y), back];
    return {
      flat: back,
      folds: [],
      walls: [wall(left, corner, limit(-1, shell), limit(-1, behind)), wall(corner, mirrored(corner), limit(-1, behind), limit(1, behind)), wall(mirrored(corner), mirrored(left), limit(1, behind), limit(1, shell))],
    };
  }
  const middling: Spot = [0, behind];
  const crown: Spot = [0, shell];
  if (!shoulder) {
    const crease = toward([0, back], crown, (y) => 1 - half(y) / wide);
    return { walls: [wall(left, crease, limit(-1, shell), middling), wall(crease, mirrored(left), middling, limit(1, shell))], folds: [{ left, crease, right: mirrored(left) }] };
  }
  // Three cells: a low one on each side, and a tall one between them, which stands on a pier at the back. Two half arches rise from that to
  // the shoulders of the opening, and carry the walls of the tall cell.
  const [below, above] = shoulder;
  const point = min(0.9 * thick, 0.45 * deep); // how far it stands out
  const low = (y: number) => clamp((wide - half(y)) / (wide - below));
  const tall = (y: number) => clamp(1 - half(y) / above);
  const hangs: Spot = [-below, shell];
  const jamb = toward([-wide, shell], hangs, low);
  const crease = toward([-wide + min(deep, 0.5 * (wide - thick)), back], hangs, low);
  const soffit = toward([-thick, back], hangs, low);
  const arris = (y: number) => (low(y) < 1 ? toward([0, back + point], [-above, shell], low)(y) : toward([-above, shell], crown, tall)(y));
  const inmost = toward([0, back + point], crown, tall);
  const half3 = [
    wall(jamb, crease, limit(-1, shell), limit(-1, behind)),
    wall(crease, soffit, limit(-1, behind), [-thick, behind]),
    wall(soffit, arris, [-thick, behind], middling),
    wall(arris, inmost, middling, middling),
  ];
  return {
    walls: [...half3, ...half3.map(({ left, right, behind: [a, b] }) => wall(mirrored(right), mirrored(left), mirror(b), mirror(a))).reverse()],
    folds: [
      { left: jamb, crease, right: soffit },
      { left: mirrored(soffit), crease: mirrored(crease), right: mirrored(jamb) },
      { left: arris, crease: inmost, right: mirrored(arris) },
    ],
  };
}

/** Foliage inside the cells: on a flat back as on a page, and where that is folded, in two panels with round heads, one on each side of the crease. */
function inCells(look: Foliage, openings: Opening[], cells: Cell[], levels: number[], high: number, up: number): { lobes: Mesh[]; panels: Mesh[] } {
  const lobes: Mesh[] = [];
  const panels: Mesh[] = [];
  const fill = (pieces: Piece[], place: Place) => panels.push(...pieces.map((piece) => solidOf(piece, place, CUT, 4, 'upright')));
  cells.forEach(({ flat, folds }, n) => {
    const opening = openings[n];
    const { middle, inner, end } = opening;
    if (flat !== undefined) {
      const inside = within([bothSides(inner)]);
      const field: Field = { inside: (x, y) => inside(x, y) - 0.012, low: 0, high: inner.at(-1)![1], half: inner[0][0], roots: [[0, 0]] };
      fill((field.half < 1.3 * look.size ? ferns : arabesque)(look, field), (x, y, height) => [middle + x, up + y, flat + height]);
      return;
    }
    for (const { left, crease, right } of folds) {
      const rows = levels.map((y) => ({ y: across(opening, y, high).cell[1], left: left(y), crease: crease(y), right: right(y) })).filter(({ y }, i, all) => !i || y > all[i - 1].y + 1e-6);
      const at = remembered((y: number) => {
        const i = clamp(rows.findIndex((row) => row.y >= y), 1, rows.length - 1);
        const t = clamp((y - rows[i - 1].y) / (rows[i].y - rows[i - 1].y));
        const on = (edge: 'left' | 'crease' | 'right'): Spot => [mix(rows[i - 1][edge][0], rows[i][edge][0], t), mix(rows[i - 1][edge][1], rows[i][edge][1], t)];
        return { left: on('left'), crease: on('crease'), right: on('right') };
      });
      const long = ([x, z]: Spot, [u, v]: Spot) => hypot(x - u, z - v);
      const half = (y: number) => { const { left, crease, right } = at(y); return min(long(left, crease), long(right, crease)); };
      const place: Place = (x, y, height) => {
        const spots = at(y);
        const [[cx, cz], [ex, ez]] = [spots.crease, x < 0 ? spots.left : spots.right];
        const far = hypot(ex - cx, ez - cz) || 1;
        const [u, v] = [(ex - cx) / far, (ez - cz) / far];
        const way = x < 0 ? -1 : 1;
        return [(end ? 0 : middle) + cx + abs(x) * u - way * v * height, up + y, cz + abs(x) * v + way * u * height];
      };
      // They end a little above where their cell begins to close.
      const full = max(...rows.map(({ y }) => half(y)));
      const closes = rows.findLast(({ y }) => half(y) > 0.93 * full)!.y;
      const gap = 0.012;
      const wide = (y: number) => half(y) - 2 * gap;
      const radius = wide(closes) / 2;
      if (radius < 0.02) continue;
      const low = rows.find(({ y }) => wide(y) > 0.2 * radius)!.y;
      const head = (y: number) => sqrt(max(0, 1 - (max(0, y - closes + radius) / radius) ** 2));
      const edge = (y: number): [number, number] => { const [from, to] = [gap, gap + wide(y)]; const [c, r] = [(from + to) / 2, (head(y) * (to - from)) / 2]; return [c - r, c + r]; };
      const heights = [...evenly(10).map((t) => mix(low, closes - radius, t)), ...evenly(8).slice(1).map((t) => closes - radius + radius * sin((t * PI) / 2))];
      for (const way of [-1, 1]) {
        lobes.push(solidOf({
          name: 'lobe',
          rows: evenly(heights.length - 1),
          at: (a, t) => { const y = heights[round(t * (heights.length - 1))]; const [from, to] = edge(y); return [way * mix(from, to, (1 + way * a) / 2), y]; },
          relief: () => 0.01,
        }, place, CUT, 1, 'upright'));
      }
      const outline = [...heights.map((y): Flat => [edge(y)[0], y]), ...heights.map((y): Flat => [edge(y)[1], y]).reverse()];
      const inside = within([outline]);
      // What stands out from two walls that face each other must not meet in the crease.
      const relief = min(look.relief, 0.12 * full);
      const { left: [lx, lz], crease: [cx, cz], right: [rx, rz] } = at(low);
      const [facing, along] = [(lx - cx) * (rx - cx) + (lz - cz) * (rz - cz), long([lx, lz], [cx, cz]) * long([rx, rz], [cx, cz])];
      const clear = 0.006 + (0.01 + relief) * sqrt(max(0, along + facing) / max(1e-9, along - facing)); // the tangent of half the angle between them, turned over
      const field: Field = { inside: (x, y) => min(inside(abs(x), y) - 0.006, abs(x) - clear), low, high: closes, half: full, roots: [[clear, low]] };
      fill(ferns({ ...look, relief }, field), (x, y, height) => place(x, y, height + 0.01));
    }
  });
  return { lobes, panels };
}

/** A border on the stone round an opening. It follows the corners of that, and is cut off square at its feet. `edge` says where its left (-1) and right (1) jamb is. */
function border({ outline, end }: Opening, edge: (y: number, way: number) => number, broad: number, foot: number, place: Place): Mesh {
  const rows = [foot, ...outline.map(([, y]) => y).filter((y) => y > foot + 1e-5)];
  const jambs = [end < 0 ? [] : rows.map((y): Flat => [edge(y, -1), y]), end > 0 ? [] : rows.map((y): Flat => [edge(y, 1), y]).reverse()];
  const path: Flat[] = [];
  for (const point of jambs.flat()) if (!path.length || hypot(point[0] - path.at(-1)![0], point[1] - path.at(-1)![1]) > 1.5 * TINY) path.push(point);
  const top = path.length - 1;
  // At each point, the way into the stone: square to the border on both sides of it, and longer where that has a corner.
  const square = path.slice(1).map(([x, y], i): Flat => { const [dx, dy] = [x - path[i][0], y - path[i][1]]; const length = hypot(dx, dy); return [-dy / length, dx / length]; });
  const joints = path.map(([x, y], i) => {
    const [[ax, ay], [bx, by]] = [square[max(0, i - 1)], square[min(top - 1, i)]];
    const both = max(0.3, 1 + ax * bx + ay * by);
    const [u, v] = [(broad * (ax + bx)) / both, (broad * (ay + by)) / both];
    return { x, y, u, v, inward: ax * by - ay * bx > 0.2 };
  });
  // Where a corner points into the stone, what comes from either side meets at the far end of the line that halves it.
  const halved = joints.filter(({ inward }) => inward);
  const outside = joints.map((joint): Flat => {
    const { x, y, u, v } = joint;
    const crossed = halved.find((corner) => {
      const turn = corner.u * v - corner.v * u;
      if (corner === joint || abs(turn) < 1e-12) return false;
      const [right, up] = [corner.x - x, corner.y - y];
      const [out, along] = [(up * corner.u - right * corner.v) / turn, (up * u - right * v) / turn]; // where the two lines meet, as a share of each
      return out > 0 && out < 1 && along > 0 && along < 1;
    });
    return crossed ? [crossed.x + crossed.u, crossed.y + crossed.v] : [x + u, y + v];
  });
  const rim = solidOf({
    name: 'rim',
    rows: evenly(top),
    at: (a, t) => { const i = round(t * top); return a > 0 ? path[i] : outside[i]; },
    relief: () => 0.012,
  }, place, CUT, 1);
  // Its shading lines keep their distance from the opening. Its face comes first, two corners to a row.
  path.forEach((_, i) => { rim.rulings.set([-broad], 6 * i); rim.rulings.set([0], 6 * i + 3); });
  return rim;
}

/** A small column, `half` as wide as the pier in whose place it stands. */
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

/** The same function, but it remembers its last answer, because it will be asked for it again straight away. */
function remembered<T>(f: (y: number) => T) {
  let [last, answer]: [number, T | undefined] = [NaN, undefined];
  return (y: number): T => {
    if (y !== last) [last, answer] = [y, f(y)];
    return answer!;
  };
}
