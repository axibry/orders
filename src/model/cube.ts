// A cube whose lower part is rounded in like a bowl, so that it leads from a round neck to a square slab. In the Alhambra, leaves like
// tongues hang over the neck below it, and between them boughs rise. Each forks: into a scroll at a lower corner of the cube, which has a
// leaf round it, and a smaller one in the middle. From behind the outer ones, broad leaves rise and meet at the top like an arch.
//
// The ornament of one side is laid out as it looks from the front: x runs from the middle of the side, y from the foot of the cube.
import { arabesque, band, ENTERS } from './arabesque.ts';
import type { Solid } from './core.ts';
import { within } from './field.ts';
import { beside, curve as bezier, dome, evenly, lineOf, mirrored, solidOf, through, type Flat, type Line, type Piece, type Place } from './flat.ts';
import { clamp, mix, smooth } from './math.ts';
import { merge, patch, turned, type Mesh, type Point } from './mesh.ts';
import type { Boughs, Cube, Tongues } from './preset.ts';

const ROWS = 24; // of the rounded part
const LEAN = Math.PI / 9; // how steep the bowl is where it leaves the neck. Were it level there, ornament would have no hold
const DEEP = 0.04; // how far things reach into the stone
const GAP = 0.025; // between boughs and foliage
const { PI, abs, asin, cos, hypot, max, min, sin, sqrt, tan } = Math;

/** A level cut through the cube: how far the middle of a side is from the axis, and the radius of the corners. */
interface Cut { near: number; corner: number }

export interface Cubic {
  solids: Solid[];
  attached: Solid[][];
  sheet: (Piece & { lobe: number })[];
  top: { y: number; half: number };
}

/** It stands at the height `foot`, on something that is `below` from the axis some way down from there. */
export function cubeOn(cube: Cube, foot: number, below: (down: number) => number): Cubic {
  const { height, half, sides } = cube;
  const eighth = PI / sides; // from the middle of a side to its end
  const [slope, out] = [tan(eighth), 1 / cos(eighth)];
  const start = below(0);
  const level = cube.round * height;
  const edge = min(cube.corner, 0.9 * half);

  // Behind the tongues it is as round as the neck. From there on, both the sides and the corners follow a part of an ellipse, up to
  // where they stand upright.
  const hidden = min(0.45 * (cube.tongues?.rise ?? 0), 0.4 * level);
  const rows = evenly(ROWS).map((t): Cut & { y: number } => {
    const angle = mix(LEAN, PI / 2, t);
    const [near, far] = [half, (half - edge) * out + edge].map((end) => mix(start, end, (sin(angle) - sin(LEAN)) / (1 - sin(LEAN))));
    return { near, corner: (near * out - far) / (out - 1), y: mix(level, hidden, cos(angle) / cos(LEAN)) };
  });
  if (hidden) rows.unshift({ ...rows[0], y: 0 });
  if (cube.round < 1) rows.push({ near: half, corner: edge, y: height });
  /** The cut at a height, and how fast it grows there. What is below 0 lies on the neck. */
  const cutAt = (y: number): { cut: Cut; grows: Cut } => {
    if (y < 0) {
      const [r, lower] = [below(-y), below(-y + 1e-3)];
      const grows = (r - lower) / 1e-3;
      return { cut: { near: r, corner: r }, grows: { near: grows, corner: grows } };
    }
    const i = clamp(rows.findIndex((row) => row.y >= y), 1, rows.length - 1);
    const [a, b] = [rows[i - 1], rows[i]];
    const t = clamp((y - a.y) / (b.y - a.y));
    return {
      cut: { near: mix(a.near, b.near, t), corner: mix(a.corner, b.corner, t) },
      grows: { near: (b.near - a.near) / (b.y - a.y), corner: (b.corner - a.corner) / (b.y - a.y) },
    };
  };
  /** How far a side reaches from its middle, as seen from the front. */
  const reach = ({ near, corner }: Cut) => (near - corner) * slope + corner * sin(eighth);
  /** A point of the side so far to the right of its middle, and the way it faces. */
  const on = ({ near, corner }: Cut, grows: Cut, y: number, x: number, off = 0): { point: Point; facing: Point } => {
    const straight = (near - corner) * slope;
    const turn = corner > 1e-9 ? min(eighth, asin(clamp((abs(x) - straight) / corner))) : 0;
    const way = x < 0 ? -1 : 1;
    const [right, front] = [way * sin(turn), cos(turn)];
    const leans = (grows.near - grows.corner) * (front + slope * abs(right)) + grows.corner;
    const length = hypot(leans, 1);
    const facing: Point = [right / length, -leans / length, front / length];
    const most = straight + off * facing[2] * slope; // what stands out on two sides meets along a sharp corner
    return {
      point: [(turn ? way * (straight + corner * sin(turn)) : clamp(x, -most, most)) + off * facing[0], foot + y + off * facing[1], (turn ? near - corner + corner * front : near) + off * facing[2]],
      facing,
    };
  };
  const cuts = remembered(cutAt);
  const place: Place = (x, y, off) => {
    const { cut, grows } = cuts(y);
    return on(cut, grows, y, x, off).point;
  };

  const deep = min(DEEP, (0.6 * level ** 2) / max(0.01, half - start)); // no deeper than the bowl is round, where it curves most
  const root = start * sin(eighth / 2); // half way between two tongues
  const sheet = ornament(cube, { high: height, width: (y) => reach(cuts(y).cut), root, level });
  // What is joined reads as one thing, without a line where its pieces meet.
  const joined = new Map<string, Grown[]>();
  for (const piece of sheet) joined.set(piece.part, [...(joined.get(piece.part) ?? []), piece]);
  const meshes = [...joined].map(([name, pieces]) => ({ name, source: pieces[0].of, lobe: pieces[0].lobe, smooth: pieces[0].of === 'cube.boughs', mesh: merge(pieces.map((piece) => solidOf(piece, place, deep, 4))) }));
  const two = (k: number) => String(k).padStart(2, '0');
  const grown = Array.from({ length: sides }, (_, k) => meshes.map(({ name, source, lobe, smooth, mesh }): Solid => ({ name: `cube/${two(k)}/${name}`, source, lobe: 1024 * k + lobe, smooth, mesh: turned(mesh, k * 2 * eighth) })));
  const tongue = cube.tongues && tongueOf(cube.tongues, start, 0.8 * root);
  const tongues = Array.from({ length: tongue ? 2 * sides : 0 }, (_, k): Solid => ({ name: `cube/tongue-${two(k)}`, source: 'cube.tongues', mesh: turned(tongue!, k * eighth) }));
  return {
    solids: [{ name: 'cube', source: 'cube', mesh: body(), ground: meshes.length > 0 }],
    attached: [tongues, grown.flat()].filter((solids) => solids.length),
    sheet,
    top: { y: foot + height, half },
  };

  /** A leaf that springs from the neck, goes up and out, and hangs over with a blunt tip. Below it a keel is left as wide as that, with a hollow on either side. */
  function tongueOf({ out, rise, tip, hollow }: Tongues, neck: number, wide: number): Mesh {
    const [beside, middle, along, inside, under] = [6, 6, 18, 0.06, PI / 9];
    const across = 2 * beside + middle;
    const keel = tip * wide;
    const until = neck + out;
    /** Its profile bulges out a little above the tip. */
    const profile = evenly(along).map((t) => {
      const angle = mix(PI / 2, -under, t);
      const r = neck - inside + ((out + inside) * cos(angle)) / cos(under);
      const high = t < 1 ? { y: (rise * (sin(angle) + sin(under))) / (1 + sin(under)), arch: hollow * sin(PI * clamp((r - neck) / out)) } : { y: 0, arch: 0 }; // rounded off, those would leave a gap
      return { r, ...high, half: mix(wide, keel, smooth(0, 0.9, t)) };
    });
    const at = (i: number, j: number, height: 'face' | 'hollow' | 'keel'): Point => {
      const { r, y, arch, half } = profile[j];
      const x = i < beside ? mix(-half, -keel, i / beside) : i > beside + middle ? mix(keel, half, (i - beside - middle) / beside) : mix(-keel, keel, (i - beside) / middle);
      const round = height === 'face' && i % across ? sqrt(max(0, 1 - abs(x / half) ** 2.5)) : 0; // 0 at its edges, without a rounding error
      const far = mix(min(r, until), r, round);
      const turn = x / far;
      return [far * sin(turn), foot + (height === 'keel' ? 0 : arch + round * max(0, y - arch)), far * cos(turn)];
    };
    const lay = { lay: 'upright' } as const;
    return merge([
      patch(across, along, (i, j) => at(i, along - j, 'face'), lay),
      patch(beside, along, (i, j) => at(i, j, 'hollow'), lay),
      patch(1, along, (i, j) => at(beside, j, i ? 'keel' : 'hollow'), lay),
      patch(middle, along, (i, j) => at(beside + i, j, 'keel'), lay),
      patch(1, along, (i, j) => at(beside + middle, j, i ? 'hollow' : 'keel'), lay),
      patch(beside, along, (i, j) => at(beside + middle + i, j, 'hollow'), lay),
      patch(across, 1, (i, lower) => at(i, 0, lower ? 'hollow' : 'face'), lay),
    ]);
  }

  /** The bare stone: its sides, each with half of the corner at either end, and lids. */
  function body(): Mesh {
    const [ARC, FACE] = [8, 8];
    const spots = rows.map((cut) => {
      const straight = (cut.near - cut.corner) * slope;
      const arc = evenly(ARC).map((t) => straight + cut.corner * sin(t * eighth));
      const xs = [...arc.slice(1).reverse().map((x) => -x), ...evenly(FACE).map((t) => mix(-straight, straight, t)), ...arc.slice(1)];
      const [lower, upper] = [cutAt(max(0, cut.y - 1e-6)).grows, cutAt(min(height, cut.y + 1e-6)).grows];
      const grows = { near: (lower.near + upper.near) / 2, corner: (lower.corner + upper.corner) / 2 };
      return xs.map((x) => on(cut, grows, cut.y, x));
    });
    const ring = Array.from({ length: sides }, (_, k) => {
      const [c, s] = [cos(2 * k * eighth), sin(2 * k * eighth)];
      const spin = ([x, y, z]: Point): Point => (k ? [x * c + z * s, y, z * c - x * s] : [x, y, z]);
      return spots.map((row) => row.map(({ point, facing }) => ({ point: spin(point), facing: spin(facing) })));
    });
    // The end of each side is the start of the next, number for number, or there would be a gap.
    ring.forEach((side, k) => side.forEach((row, j) => { row[0] = { ...row[0], point: ring.at(k - 1)![j].at(-1)!.point }; }));
    const across = spots[0].length - 1;
    return merge(ring.flatMap((side) => {
      const face = patch(across, rows.length - 1, (i, j) => side[j][i].point, { lay: 'upright' });
      side.forEach((row, j) => row.forEach(({ facing }, i) => face.normals.set(facing, 3 * (j * (across + 1) + i))));
      const lids = [0, rows.length - 1].map((j, top) => patch(across, 1, (i, k) => (k === top ? [0, side[j][0].point[1], 0] : side[j][i].point), { rule: ([x]) => x }));
      return [lids[0], face, lids[1]];
    }));
  }
}

/** One side as seen from the front. */
interface Sheet {
  high: number;
  /** How far it reaches to each side at a height. */
  width: (y: number) => number;
  /** How far from its middle the boughs spring, and the height from which on it stands upright. */
  root: number;
  level: number;
}

interface Grown extends Piece {
  lobe: number;
  /** The path of its settings. */
  of: string;
  /** Pieces with the same one are joined. */
  part: string;
}

/** What is carved on one side, from back to front. */
function ornament({ boughs, foliage }: Cube, sheet: Sheet): Grown[] {
  const { high, width, root } = sheet;
  const grown = boughs ? boughsOn(boughs, sheet) : undefined;
  const carved = (grown?.parts ?? []).flatMap(({ name, pieces, middle }) => (middle ? [{ name, pieces }] : [{ name, pieces }, { name: `${name}-left`, pieces: pieces.map(mirrored) }]))
    .flatMap(({ name, pieces }, lobe) => pieces.map((piece): Grown => ({ ...piece, lobe, of: 'cube.boughs', part: name })));
  if (!foliage) return carved;
  const taken = (grown?.outlines ?? []).map((outline) => within([outline]));
  const half = max(...evenly(20).map((t) => width(t * high)));
  const inside = (x: number, y: number) => min(width(clamp(y, 0, high)) - abs(x), y, high - y, ...taken.map((edge) => -edge(x, y))) - GAP;
  const first = 1 + max(-1, ...carved.map(({ lobe }) => lobe));
  const leaves = arabesque(foliage, { inside, low: 0, high, half, roots: grown?.roots ?? [[root, GAP]] });
  return [...leaves.map((piece): Grown => ({ ...piece, lobe: first + piece.lobe, of: 'cube.foliage', part: piece.name })), ...carved];
}

/**
 * A scroll of some `size` with a broad band that fills almost all of it, down to the eye. `at` and `half` run from where it begins (0) to the eye (1).
 * Its outer edge keeps its distance from the eye until the last half turn. On the way out, each turn adds the width of a band.
 * The numbers are for every quarter turn from the eye outward, and were measured on no. 10 of the plate of Goury and Jones.
 */
function scrollOf([x, y]: Flat, size: number, start: number, way: number, turns: number, thick: number) {
  const quarters = Array.from({ length: 4 * Math.ceil(turns) + 4 }, (_, k) => [[0.28, 0.69, 1, 1.08][k % 4] + 0.84 * Math.floor(k / 4)]);
  const outward = through(quarters, () => 0.25);
  const edge = (left: number) => outward(max(0, left) / (0.25 * (quarters.length - 1)))[0];
  const radius = (1.12 * size) / edge(max(0.5, turns - 0.25)); // so that it is as large with more turns
  // Between two turns is a narrow gap. It closes where the line between them runs into the eye.
  const half = (s: number) => { const left = turns * (1 - s); return 0.5 * radius * (1 - (1 - thick) * smooth(1, 1.08, left)) * (edge(left) - edge(left - 1)); };
  return {
    half,
    at(s: number): Flat {
      const r = radius * edge(turns * (1 - s)) - half(s);
      const angle = start - way * 2 * PI * turns * s;
      return [x + r * cos(angle), y + r * sin(angle)];
    },
    /** Radius of the eye. It covers where the band ends. */
    eye: 0.3 * radius,
  };
}

/** One thing on the right half of a side, made of pieces that are joined. What lies in the `middle` is its own mirror image. */
interface Part { name: string; pieces: Piece[]; middle?: boolean }

/** The right half of the boughs: their parts from back to front, the outlines that foliage has to keep clear of, and where that can spring from. */
function boughsOn({ size, inner, rise, turns, thick, leaf, arch, collar, ...look }: Boughs, { high, width, root, level }: Sheet): { parts: Part[]; outlines: Flat[][]; roots: Flat[] } {
  // The outer scroll lies at the corner, a little above where the side begins to stand upright.
  const wide = width(min(level + size, high));
  const r1 = min(size, 0.3 * wide, 0.2 * high);
  const relief = min(look.relief, 0.5 * r1);
  const around = r1 * (1.05 + leaf);
  const y1 = clamp(rise * level + r1, 1.7 * r1, high - max(1.2 * r1, around) - 0.02);
  const eye1: Flat = [width(y1) - 1.25 * r1, y1];
  const outer = scrollOf(eye1, r1, -PI / 2, -1, turns, thick);
  // Both spring from the same stem, go up side by side, and part like the arms of a Y.
  const fork = min(0.25, 0.5 * y1);
  const r2 = min(inner * r1, 0.45 * (eye1[0] - around));
  const eye2: Flat = [1.12 * r2, max(eye1[1] - 0.09, fork + 1.05 * r2)];
  const helix = r2 > 0.04 ? scrollOf(eye2, r2, -0.75 * PI, 1, max(0.6, turns - 0.12), thick) : undefined;
  const foot: Flat[] = [[root, -0.05], [root, 0.02], [root, 0.3 * fork]]; // just below the cube, where a ribbon has its stems
  const arms = [outer, ...(helix ? [helix] : [])].map((scroll, i) => {
    const begins = scroll.at(0);
    const [near, far] = i ? [0.38, 0.38] : [0.19, 0.57];
    const way: Flat[] = [...foot, [mix(root, begins[0], near), 0.94 * fork], ...(i ? [] : [[mix(root, begins[0], far), mix(fork, begins[1], 0.35)] as Flat])];
    const line = through([...way, begins, scroll.at(0.03), scroll.at(0.06)]);
    const until = line.marks[way.length];
    const broad = scroll.half(0);
    const on = lineOf((t): Flat => (t < ENTERS ? (line((t / ENTERS) * until) as Flat) : scroll.at((t - ENTERS) / (1 - ENTERS))), 0, 1);
    return {
      scroll,
      line: on,
      half: (t: number) => (t < ENTERS ? broad * mix(0.42, 1, smooth(line.marks[2], line.marks[4], (t / ENTERS) * until)) : scroll.half((t - ENTERS) / (1 - ENTERS))),
      /** Where its collar lies. */
      tied: (line.marks[way.length - 1] / until) * ENTERS,
    };
  });
  const [bough, twig] = arms;
  // Where the two arms part.
  const edge = evenly(80).map((t) => beside(bough.line, t * ENTERS, -bough.half(t * ENTERS)));
  const notch = edge.find(([x]) => x > root) ?? edge[40];
  const ring = ([x, y]: Flat, radius: number): Flat[] => evenly(28).slice(1).map((t) => [x + radius * cos(2 * PI * t), y + radius * sin(2 * PI * t)]);
  const outlineOf = (piece: Piece): Flat[] => [...piece.rows.map((t) => piece.at(-1, t)), ...piece.rows.map((t) => piece.at(1, t)).reverse()];
  const inField = ([x, y]: Flat): Flat => [clamp(x, 0, width(clamp(y, 0, high)) + 0.1), min(y, high - 0.004)]; // what reaches over a corner is cut off along it

  /** Both are as high, or a line would show where they part. What reaches over the middle is cut off along it, or the two in the middle would tear where they meet. */
  const arm = (name: string, of: (typeof arms)[number]): Piece => { const { at, ...piece } = band(name, of, turns, relief, 2); return { ...piece, at: (a, t) => { const [x, y] = at(a, t); return [max(0, x), y]; }, relief: (a, t) => relief * (abs(a) < 0.95 ? 1 : 0.5) * (t < ENTERS ? mix(0.2, 1, smooth(foot[0][1], fork, of.line.at(t)[1])) : 1) }; };
  const parts: Part[] = [];
  const outlines: Flat[][] = [];
  const roots: Flat[] = [[0.72 * wide, high]];
  const low = 0.62 * relief; // of the leaves behind the boughs
  if (arch) {
    // A leaf that springs from behind the outer scroll, and meets that of the other side at the top.
    const begins: Flat = [eye1[0] - 0.62 * around, eye1[1] + 0.45 * around];
    const [x, y] = begins;
    const line = lineOf((t) => bezier(begins, [0.98 * x, mix(y, high, 0.48)], [0.55 * x, mix(y, high, 0.79)], [0, high - 0.01], t), 0, 1);
    const broad = (t: number) => 0.5 * min(arch, 0.5 * (high - y)) * mix(0.6, 1, smooth(0, 0.3, t)) * (1 - t ** 3) ** 0.8;
    const piece: Piece = { name: 'arch', rows: evenly(30).map((t) => 1 - (1 - t) ** 1.3), at: (a, t) => inField(beside(line, t, a * broad(t))), relief: (a) => low * (0.8 + 0.2 * a * a), root: 0 };
    parts.push({ name: 'arch', pieces: [piece] });
    outlines.push(outlineOf(piece));
  }
  if (leaf) {
    // It lies round the scroll, ends in a cusp beside that, and has a second lobe, which lies along the bough and points to where that forks.
    const at = (angle: number, r: number): Flat => inField([eye1[0] + r * cos(angle), eye1[1] + r * sin(angle)]);
    const [from, to] = [1.02 * PI, -0.2 * PI]; // its end lies beyond the corner
    const shell: Piece = { name: 'leaf', rows: evenly(30), at: (a, t) => at(mix(from, to, t), mix(0, around, (1 - a) / 2)), relief: () => low };
    const cusp = at(from, around);
    const tip: Flat = [min(notch[0] + 0.005, cusp[0] - 0.02), min(notch[1] + 0.005, cusp[1] - 0.02)];
    const upper = (t: number) => bezier(cusp, [mix(cusp[0], tip[0], 0.45), cusp[1] + 0.02], [tip[0] + 0.03, mix(tip[1], cusp[1], 0.6)], tip, t);
    // Its lower edge lies behind the bough, all the way to the eye.
    const lower = (t: number): Flat => (t < 0.2 ? between(eye1, bough.line.at(ENTERS), t / 0.2) : between(bough.line.at(mix(ENTERS, 0.35 * ENTERS, (t - 0.2) / 0.8)), tip, smooth(0.7, 1, t)));
    const lobe: Piece = { name: 'lobe', rows: evenly(20), at: (a, t) => { const [[x0, y0], [x1, y1]] = [upper(t), lower(t)]; return [mix(x0, x1, (1 - a) / 2), mix(y0, y1, (1 - a) / 2)]; }, relief: () => low, root: 0 };
    parts.push({ name: 'leaf', pieces: [shell, lobe] });
    outlines.push(ring(eye1, around), outlineOf(lobe));
  }
  if (helix) {
    // A bud rises between the two in the middle, and a tie holds them together below.
    const [y0, tall, broad] = [eye2[1] + 0.35 * r2, 2.1 * r2, 0.62 * r2];
    const shape = (t: number) => sqrt(1 - (1 - min(1, t / 0.4)) ** 2) * (1 - smooth(0.35, 1.06, t) ** 1.2);
    const bud: Piece = { name: 'bud', rows: evenly(18), at: (a, t) => [a * broad * shape(t), y0 + t * tall], relief: (a) => low * (1 - 0.4 * abs(a)), root: 0 };
    const tie: Piece = { name: 'tie', rows: evenly(12), at: (a, t) => { const x = 2 * t - 1; return [0.85 * r2 * x, eye2[1] - (0.62 + mix(0.05, 0.56, (1 + a) / 2) * (1 - x * x)) * r2]; }, relief: () => 1.3 * relief };
    parts.push({ name: 'bud', pieces: [bud], middle: true });
    outlines.push(outlineOf(bud), ring(eye2, 1.15 * r2));
    roots.push([0.2 * broad, y0 + 0.75 * tall]);
    parts.push({ name: 'boughs', pieces: [arm('twig', twig), arm('bough', bough)] }, { name: 'tie', pieces: [tie], middle: true });
  } else {
    parts.push({ name: 'boughs', pieces: [arm('bough', bough)] });
    roots.push([0.02, 0.3 * high]);
  }
  for (const [name, [x, y], { eye: radius }] of [['eye-outer', eye1, outer] as const, ...(helix ? [['eye-inner', eye2, helix] as const] : [])]) {
    parts.push({ name, pieces: [{ name, rows: evenly(10).map((t) => (1 - cos(PI * t)) / 2), at: (a, t) => { const up = 2 * t - 1; return [x + a * radius * dome(up), y + radius * up]; }, relief: (a, t) => { const up = 2 * t - 1; return relief * (0.7 + 0.7 * sqrt(max(0, 1 - up * up - (a * dome(up)) ** 2))); } }] });
  }
  if (collar > 0.05) {
    const { line, half, tied } = bough;
    const speed = hypot(...([0, 1].map((q) => line.at(tied + 0.01)[q] - line.at(tied - 0.01)[q]) as Flat)) / 0.02;
    const long = (0.8 * collar * half(tied)) / speed;
    parts.push({ name: 'collar', pieces: [{ name: 'collar', rows: evenly(8), at: (a, t) => beside(line, tied + (2 * t - 1) * long, 1.14 * a * half(tied)), relief: (_, t) => relief * (1.15 + 0.3 * sqrt(max(0, 1 - (2 * t - 1) ** 2))) }] });
  }
  // Nothing grows below the boughs.
  const way = ({ line }: { line: Line }) => evenly(16).map((t) => line.at(ENTERS * mix(0.45, 1, t)));
  outlines.push([[0, -1], ...(twig ? [[0, eye2[1]] as Flat, ...way(twig).reverse()] : []), ...way(bough), [wide + 1, outer.at(0)[1]], [wide + 1, -1]]);
  return { parts, outlines, roots };
}

const between = ([x0, y0]: Flat, [x1, y1]: Flat, t: number): Flat => [mix(x0, x1, t), mix(y0, y1, t)];

/** The same function, but it remembers its last answer, because it will be asked for it again straight away. */
function remembered<T>(f: (y: number) => T) {
  let [last, answer]: [number, T | undefined] = [NaN, undefined];
  return (y: number): T => {
    if (y !== last) [last, answer] = [y, f(y)];
    return answer!;
  };
}
