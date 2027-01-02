// Friezes: patterns that run round the bell. One step of the pattern is laid out flat, in a box as wide as that step and as high
// as the frieze. Then it is put on the bell, and repeated all the way round.
import { arabesque } from './arabesque.ts';
import type { Solid } from './core.ts';
import { beside, cord, dome, evenly, lineOf, mirrored, solidOf, type Flat, type Piece, type Place } from './flat.ts';
import { curl } from './hair.ts';
import { clamp, mix, smooth } from './math.ts';
import { turned, type Lay } from './mesh.ts';
import { alongRun, type Plan, type Run } from './plan.ts';
import type { Bead, Frieze } from './preset.ts';
import { ribbon } from './ribbon.ts';
import { narrowing } from './shape.ts';
import { lattice } from './straps.ts';

const { PI, abs, ceil, cos, floor, hypot, max, min, sin, sqrt, tan } = Math;
const degrees = PI / 180;
const DEEP = 0.03; // how far things reach into the bell

/** A piece of the pattern. Those of one lobe read as one thing. What lies `between` two steps is left out where the last one ends. */
type Carved = Piece & { lobe: number; between?: boolean; lay?: Lay; smooth?: boolean };
type Of<K extends Frieze['kind']> = Extract<Frieze, { kind: K }>;

/** The frieze as solids that run round the axis, between two heights, and one step of it laid out flat. `bell` is the radius of what it lies on. */
export function friezeOn(frieze: Frieze, bell: (y: number) => number, low: number, high: number, source: string): { solids: Solid[]; sheet: Carved[] } {
  const { count } = frieze;
  const wide = (2 * PI * bell((low + high) / 2)) / count;
  const place: Place = (x, y, out) => {
    const up = low + y;
    const slope = (bell(up + 1e-3) - bell(up - 1e-3)) / 2e-3;
    const long = sqrt(1 + slope * slope);
    const [r, angle] = [bell(up) + out / long, ((x / wide) * 2 * PI) / count];
    return [r * sin(angle), up - (out * slope) / long, r * cos(angle)];
  };
  const sheet = patternOf(frieze, wide, high - low);
  const solids = solidsOf(sheet, place);
  const first = frieze.kind === 'ribbon' ? 0.5 : 0; // the middle of the front lies between two loops, like that of a cube between two stems
  return { solids: Array.from({ length: count }, (_, i) => named(solids, `${source}/${String(i).padStart(2, '0')}`, source, i, ((i + first) * 2 * PI) / count)).flat(), sheet };
}

/**
 * The same on the faces of a slab. Each is a line as seen from above, from left to right as you face it, and stands for as many as there
 * are `turns`: how far round the axis each of those lies. As many steps go on each as come nearest to `count` in all.
 */
export function friezeOnFaces(frieze: Frieze, faces: { line: Flat[]; turns: number[] }[], low: number, high: number, source: string): { solids: Solid[]; sheet: Carved[] } {
  const measured = faces.map(({ line, turns }) => {
    const far = [0];
    line.slice(1).forEach(([x, z], i) => far.push(far[i] + hypot(x - line[i][0], z - line[i][1])));
    return { line, turns, far, long: 0.97 * far.at(-1)! };
  });
  const round = measured.reduce((sum, { long, turns }) => sum + long * turns.length, 0);
  let [sheet, first]: [Carved[], number] = [[], 0];
  const solids = measured.flatMap(({ line, turns, far, long }) => {
    const { steps, wide, sheet: own } = onSide(frieze, long, high - low, round);
    if (!sheet.length) sheet = own;
    const all = Array.from({ length: steps }, (_, i) => {
      const place: Place = (x, y, out) => {
        const at = far.at(-1)! / 2 + (i - (steps - 1) / 2) * wide + x;
        const k = clamp(far.findIndex((d) => d >= at), 1, line.length - 1); // -1 past the end
        const [[x0, z0], [x1, z1], t] = [line[k - 1], line[k], (at - far[k - 1]) / (far[k] - far[k - 1])];
        const length = hypot(x1 - x0, z1 - z0);
        return [mix(x0, x1, t) - (out * (z1 - z0)) / length, low + y, mix(z0, z1, t) + (out * (x1 - x0)) / length];
      };
      return solidsOf(i < steps - 1 ? own : own.filter(({ between }) => !between), place);
    });
    return turns.flatMap((turn) => all.flatMap((step) => named(step, `${source}/${String(first).padStart(2, '0')}`, source, first++, turn)));
  });
  return { solids, sheet };
}

/** How a side that is so long is filled, if all sides together measure `round`: with steps, or with one pattern from end to end. */
function onSide(frieze: Frieze, long: number, high: number, round: number) {
  const steps = max(1, Math.round((frieze.count * long) / round));
  if (frieze.kind === 'straps') return { steps: 1, wide: long, sheet: patternOf(frieze, long, high, steps) };
  const wide = long / (steps + (frieze.kind === 'pearls' ? abs(frieze.twist) : 0)); // the last one may not lean out over the corner
  return { steps, wide, sheet: patternOf(frieze, wide, high) };
}

/**
 * A frieze on a molding of any shape. It is laid out along the outline of that, and gets wider and narrower with its sides. So at the
 * corners of a slab it ends where they meet. `slab` is its plan, and which of its sides have to be built, each with the turns that
 * give the others; or the radius of a round one.
 */
export function friezeOnMolding(frieze: Frieze, run: Run, slab: { plan: Plan; sides: { side: number; turns: number[] }[] } | number, source: string): { solids: Solid[]; sheet: Carved[] } {
  const outline = alongRun(run);
  const { count, from, to, border } = frieze;
  const [low, high] = [from * outline.long + border, to * outline.long - border];
  const numbered = (i: number) => `${source}/${String(i).padStart(2, '0')}`;
  if (typeof slab === 'number') {
    const wide = (2 * PI * (slab + outline.at((low + high) / 2)[0])) / count;
    const sheet = patternOf(frieze, wide, high - low);
    const solids = solidsOf(sheet, (x, y, height) => {
      const [[out, up], angle] = [outline.at(low + y, height), ((x / wide) * 2 * PI) / count];
      return [(slab + out) * sin(angle), up, (slab + out) * cos(angle)];
    });
    return { solids: Array.from({ length: count }, (_, i) => named(solids, numbered(i), source, i, (i * 2 * PI) / count)).flat(), sheet };
  }
  // The sides at some distances from the plan. What lies between two of them is read from both.
  const LEVELS = 16;
  const outs = run.map(([out]) => out);
  const [least, most] = [min(...outs) - 2 * DEEP, max(...outs) + 0.15];
  const plans = evenly(LEVELS).map((t) => slab.plan(mix(least, most, t)));
  const middle = slab.plan(outline.at((low + high) / 2)[0]);
  const measured = slab.sides.map(({ side, turns }) => ({ side, turns, long: middle[side].slice(1).reduce((sum, [x, z], i) => sum + hypot(x - middle[side][i][0], z - middle[side][i][1]), 0) }));
  const round = measured.reduce((sum, { long, turns }) => sum + long * turns.length, 0);
  let [sheet, first]: [Carved[], number] = [[], 0];
  const solids = measured.flatMap(({ side, turns, long }) => {
    const { steps, wide, sheet: own } = onSide(frieze, max(0.8 * long, long - 2 * max(border, 0.015 * long)), high - low, round);
    if (!sheet.length) sheet = own;
    /** A point of the side, a share of the way along it from left to right, where a molding stands out that far. */
    const across = (out: number, share: number) => {
      const level = clamp((out - least) / (most - least)) * LEVELS;
      const j = min(LEVELS - 1, floor(level));
      const [lower, upper] = [plans[j][side], plans[j + 1][side]];
      const i = clamp(floor(share * (lower.length - 1)), 0, lower.length - 2);
      const [s, t] = [share * (lower.length - 1) - i, level - j];
      const on = (q: 0 | 1) => mix(mix(lower[i][q], lower[i + 1][q], s), mix(upper[i][q], upper[i + 1][q], s), t);
      return [on(0), on(1)];
    };
    const all = Array.from({ length: steps }, (_, i) =>
      solidsOf(i < steps - 1 ? own : own.filter(({ between }) => !between), (x, y, height) => {
        const [out, up] = outline.at(low + y, height);
        const [u, v] = across(out, 0.5 + ((i - (steps - 1) / 2) * wide + x) / long);
        return [u, up, v];
      }));
    return turns.flatMap((turn) => all.flatMap((step) => named(step, numbered(first), source, first++, turn)));
  });
  return { solids, sheet };
}

const solidsOf = (sheet: Carved[], place: Place) => sheet.map((piece) => ({ piece, mesh: solidOf(piece, place, DEEP, piece.rows.length > 30 ? 6 : 4, piece.lay) }));

const named = (solids: ReturnType<typeof solidsOf>, name: string, source: string, step: number, turn: number) =>
  solids.map(({ piece, mesh }): Solid => ({ name: `${name}/${piece.name}`, source, lobe: (solids.length > 64 ? 4096 : 64) * step + piece.lobe, smooth: piece.smooth, mesh: turned(mesh, turn) }));

const CORE = 0.6; // radius of what is left between the pearls, as a share of that of the bead
/** How thick a bead still is once it is cut. */
export const uncut = ({ cuts }: Bead) => (cuts ? CORE : 1);

const REEL = 0.13; // width of a reel and the gap beside it, as a share of a step without any
/** Where the pearl and the reels of a step lie, from its left end (0) to its right one (1), and how wide they are. The pearl is in the middle, and one reel in two halves if their number is odd. */
const strung = (reels: number) => {
  const wide = REEL / (1 + REEL * reels);
  return { pearl: 1 - reels * wide, reels: Array.from({ length: reels }, (_, i) => ({ at: 1 - (reels / 2 - i - 0.5) * wide - 0.5, wide })) };
};

/** The pearls of a bead, or the strands of a rope. The bead goes round the axis at the distance `out` and the height `y`, and is `half` as thick as that. */
export function pearls({ cuts, twist, reels }: Bead, out: number, y: number, half: number, name: string): Solid[] {
  if (!cuts) return [];
  const step = (2 * PI) / cuts;
  const share = strung(reels);
  // Laid out flat, the bead goes to the right, and up its outer side from below (-1) to above (1).
  const cut = (name: string, at: number, wide: number, round: number): Piece => ({
    name,
    rows: evenly(14).map((t) => (1 - cos(PI * t)) / 2),
    at: (a, t) => { const up = 2 * t - 1; return [(at + 0.5 * twist * up + 0.485 * wide * a * (1 - abs(up) ** mix(round, 5, min(1, abs(twist)))) ** 0.5) * step, up]; },
    relief: (a) => (1 - CORE) * half * dome(a),
  });
  return [cut('pearl', 0, share.pearl, reels ? 4 : 2), ...share.reels.map(({ at, wide }, i) => cut(`reel-${i}`, at, wide, 5))].flatMap((piece, lobe) => {
    const mesh = solidOf(piece, (x, up, high) => {
      const [r, angle] = [CORE * half + high, up * 1.85];
      return [(out + r * cos(angle)) * sin(x), y + r * sin(angle), (out + r * cos(angle)) * cos(x)];
    }, 0.3 * CORE * half, 6);
    return Array.from({ length: cuts }, (_, i): Solid => ({ name: `${name}/${piece.name}-${String(i).padStart(2, '0')}`, source: 'bead.cuts', lobe: i * (1 + reels) + lobe, mesh: turned(mesh, i * step) }));
  });
}

/** One step of a frieze. Straps fill a side from end to end, if they are told how many columns go there. */
function patternOf(frieze: Frieze, wide: number, high: number, columns?: number): Carved[] {
  if (frieze.kind === 'straps') return lattice({ ...frieze, wide, high, columns: columns ?? 1, endless: !columns });
  if (frieze.kind === 'ribbon') return ribbon(frieze, wide, high);
  if (frieze.kind === 'scales') return scales(frieze, wide, high);
  if (frieze.kind === 'lozenges') return lozenges(frieze, wide, high);
  if (frieze.kind === 'frets') return frets(frieze, wide, high);
  // The others fill one row, and are moved by half a step in every second one.
  const row = high / frieze.rows;
  const one = frieze.kind === 'foliage' ? foliage(frieze, wide, 0.96 * row) : frieze.kind === 'fans' ? fans(frieze, wide, 0.96 * row) : frieze.kind === 'scrolls' ? scrolls(frieze, wide, 0.96 * row) : frieze.kind === 'plait' ? plait(frieze, wide, 0.96 * row) : string(frieze, wide, 0.96 * row);
  const lobes = max(...one.map(({ lobe }) => lobe)) + 1;
  return Array.from({ length: frieze.rows }, (_, k) => one.map((piece) => ({ ...moved(piece, (k % 2) * (wide / 2), (k + 0.02) * row), name: frieze.rows > 1 ? `row-${k}/${piece.name}` : piece.name, lobe: k * lobes + piece.lobe, between: piece.between || k % 2 > 0 }))).flat();
}

const moved = <P extends Piece>(piece: P, x: number, y: number): P => ({ ...piece, at: (a, t) => { const [u, v] = piece.at(a, t); return [u + x, v + y]; } });

/** The same piece upside down, in a row that is so high. It is turned round, not mirrored. */
const hung = <P extends Piece>(piece: P, high: number): P => ({ ...piece, at: (a, t) => { const [u, v] = piece.at(a, t); return [-u, high - v]; } });

/** A round knob. */
const knob = (name: string, [x, y]: Flat, radius: number, high: number): Piece => ({
  name,
  rows: evenly(12).map((t) => (1 - cos(PI * t)) / 2),
  at: (a, t) => { const up = 2 * t - 1; return [x + a * radius * dome(up), y + radius * up]; },
  relief: (a, t) => { const up = 2 * t - 1; return high * (0.4 + 0.6 * sqrt(max(0, 1 - up * up - (a * dome(up)) ** 2))); },
});

/** Foliage that springs from the lower edge, as wide as its step. Every second one can hang from the upper edge instead. */
function foliage({ pendant, ...look }: Of<'foliage'>, wide: number, high: number): Carved[] {
  const [half, middle] = [(pendant ? wide / 2 : wide) / 2, pendant ? wide / 4 : 0];
  const one = arabesque(look, { inside: (x, y) => min(half - abs(x), y, high - y), low: 0, high, half, roots: [[0, 0]] });
  if (!pendant) return one;
  return [...one.map((piece) => moved(piece, -middle, 0)), ...one.map((piece) => ({ ...moved(hung(piece, high), middle, 0), name: `pendant/${piece.name}`, lobe: one.length + piece.lobe }))];
}

/** Fans of rays round a heart. With the right numbers they are rosettes, palmettes or lotus flowers. */
function fans({ rays, spread, crown, tip, heart, curls, pendant, links, relief }: Of<'fans'>, wide: number, high: number): Carved[] {
  const arch = links ? 0.24 * high : 0; // room for the links below
  /** One fan, standing on the lower edge of a box that is centred on 0. */
  const fan = (across: number, up: number): Piece[] => {
    const coil = 0.25 * curls * min(across, up);
    const [step, half] = [(spread * degrees) / rays, (spread * degrees) / 2];
    // First with a radius of 1, and the middle of the heart at 0, 0.
    const angles = Array.from({ length: rays }, (_, i) => (i + 0.5) * step - half);
    const long = (angle: number) => 1 - crown * (abs(angle) / PI) ** 1.2;
    const broad = tan(min(step / 2, 38 * degrees));
    const ray = (angle: number): ((a: number, t: number) => Flat) => (a, t) => {
      const along = mix(0.4 * heart + 0.06, long(angle), t);
      const beyond = a * 0.95 * min(broad * along, 0.34) * (t < 0.55 ? 1 : narrowing((t - 0.55) / 0.45, tip));
      return [along * sin(angle) + beyond * cos(angle), along * cos(angle) - beyond * sin(angle)];
    };
    const edge = angles.flatMap((angle) => evenly(8).flatMap((t) => [ray(angle)(-1, t), ray(angle)(1, t)]));
    const [side, top, bottom] = [max(...edge.map(([x]) => abs(x))), max(...edge.map(([, y]) => y)), min(-heart, ...edge.map(([, y]) => y))];
    // Then as large as the box, but not much wider or narrower than it was.
    const [fitX, fitY] = [across / 2 / side, (up - 1.7 * coil) / (top - bottom)];
    const [kx, ky] = [min(fitX, 1.25 * fitY), min(fitY, 1.25 * fitX)];
    const rest = (up - 1.7 * coil - ky * (top - bottom)) * mix(0, 0.5, smooth(230, 320, spread)); // what is round lies in the middle
    const put = ([x, y]: Flat): Flat => [kx * x, 1.7 * coil + rest + ky * (y - bottom)];
    const middle = put([0, 0]);
    return [
      ...angles.map((angle, i): Piece => ({
        name: `ray-${i}`,
        rows: [...evenly(6).map((t) => 0.55 * t), ...evenly(8).slice(1).map((t) => mix(0.55, 1, 1 - (1 - t) ** 1.7))],
        at: (a, t) => put(ray(angle)(a, t)),
        relief: (a, t) => relief * mix(0.35, 0.8, t) * (0.45 + 0.55 * dome(a)),
        root: 0,
      })),
      ...(coil ? [curl('curl-0', [-0.95 * coil, 0.95 * coil], coil, 0.3 * PI, -1, 0.25), curl('curl-1', [0.95 * coil, 0.95 * coil], coil, 0.7 * PI, 1, 0.25)] : []),
      ...(heart ? [knob('heart', middle, heart * min(kx, ky), relief)] : []),
    ];
  };
  const fit = mix(0.62, 0.5, smooth(120, 200, spread)); // narrow fans reach in between the ones that hang
  const upright = fan((pendant ? fit : 0.97) * wide, high - arch).map((piece) => ({ ...moved(piece, 0, arch), lobe: 0 }));
  const hanging = pendant ? fan(fit * wide * pendant, (high - arch) * pendant).map((piece) => ({ ...moved(hung(piece, high), wide / 2, -arch), name: `pendant/${piece.name}`, lobe: 1, between: true })) : [];
  const bow = (x: number, foot: number, down: number): Flat[] => evenly(8).map((t) => [x + wide * t, foot + down * arch * sin(PI * t) ** 0.7]);
  const joined: Carved[] = links ? [{ ...cord('link', bow(0, arch, -0.85), 0.07 * high * links, [1, 1]), lobe: 2, between: true }] : [];
  return [...joined, ...hanging, ...upright];
}

/** Scrolls that run into each other. A cord winds out of each eye and into the next, so that two of them wind round every eye. */
function scrolls({ turns, thick, eye, mirror, relief }: Of<'scrolls'>, wide: number, high: number): Carved[] {
  const half = mirror ? wide / 4 : wide / 2; // from one eye to where the cord is half way to the next
  const radius = min(0.96 * half, high / 2);
  const [hub, all] = [eye * radius, 2 * PI * turns];
  const spiral = (angle: number) => hub + (radius - hub) * max(0, 1 - angle / all) ** 1.15;
  const broad = (angle: number) => 0.5 * thick * max(0.25 * (spiral(0) - spiral(PI)), spiral(angle) - spiral(angle + PI));
  const most = radius - broad(0);
  const squeeze = (high / 2 - broad(0)) / most; // it is as high as the frieze, whatever its width
  const limit = clamp(squeeze, 0.7, 1.4);
  /** From half way to the next eye (0) into it (1). That eye is at 0, 0. */
  const lead = 0.16; // share of the way before it winds, if it comes in level
  const inward = (s: number): Flat => {
    if (mirror) {
      if (s < lead) return [mix(-half, 0, s / lead), limit * most];
      const angle = ((s - lead) / (1 - lead)) * all;
      const r = max(hub, spiral(angle) - broad(0));
      return [r * sin(angle), limit * r * cos(angle)];
    }
    const angle = s ** 1.1 * all;
    const r = max(hub, spiral(angle) - broad(0)) + (half - most) * (1 - sin(min(angle, PI / 2)));
    return [-r * cos(angle), limit * r * sin(angle)];
  };
  const width = (s: number) => broad(mirror ? max(0, (s - lead) / (1 - lead)) * all : s ** 1.1 * all);
  const steps = floor(26 * turns) + 6;
  const link = (name: string, lobe: number, x: number, flip: boolean, between: boolean): Carved => {
    const line = lineOf((t) => {
      const [u, v] = inward(abs(2 * t - 1));
      const [p, q] = t >= 0.5 ? [half + u, v] : mirror ? [-half - u, v] : [-half - u, -v];
      return [x + p, high / 2 + (flip ? -q : q)];
    }, 0, 1);
    const side = flip ? -1 : 1; // the other way up, left and right change places
    return {
      name,
      lobe,
      between,
      rows: evenly(2 * steps),
      at: (a, t) => beside(line, t, a * width(abs(2 * t - 1))),
      relief: (a, t) => relief * (0.35 + 0.65 * dome(side * a)) * mix(1, 0.75, abs(2 * t - 1)),
    };
  };
  const knobs = (mirror ? [0, wide / 2] : [0]).map((x, i): Carved => ({ ...knob(`eye-${i}`, [x, high / 2], max(1.25 * hub, 1.4 * width(1)), relief), lobe: 4 + i }));
  return mirror ? [link('link-0', 0, wide / 4, false, false), link('link-1', 1, (3 * wide) / 4, true, true), ...knobs] : [link('link', 0, wide / 2, false, true), ...knobs];
}

/** A plait of flat strands that go over and under each other. Each piece of a strand runs from where it is under one to where it is under the next. */
function plait({ strands, thick, eyes, relief }: Of<'plait'>, wide: number, high: number): Carved[] {
  const [step, levels] = [wide / 2, strands - 1]; // two steps from one crossing to the next on the same level
  const TURN = 2 / PI; // how far a strand rises above its last crossing before it turns back, in steps
  let half = 0;
  let rise = 0;
  // The wider the strands, the less they can rise.
  for (let i = 0; i < 6; i++) {
    rise = (high / 2 - half) / ((levels - 1) / 2 + TURN);
    half = (thick * (step * rise)) / hypot(step, rise) / (strands === 2 ? 1.5 : 1.05);
  }
  const period = 2 * strands;
  /** The level of a strand, some steps after it has crossed the lowest one on its way up. */
  const level = (u: number) => {
    const v = ((u % period) + period) % period;
    if (v <= levels - 1) return v;
    if (v <= levels + 1) return levels - 1 + TURN * sin(((v - levels + 1) * PI) / 2);
    if (v <= 2 * levels) return 2 * levels - v;
    return -TURN * sin(((v - 2 * levels) * PI) / 2);
  };
  const height = (at: number) => high / 2 + (at - (levels - 1) / 2) * rise;
  const pieces = Array.from({ length: levels }, (_, j): Carved => {
    const up = j % 2 === 0;
    const start = up ? j : 2 * levels - j; // where on its way the strand is on top
    const [before, after] = up ? [j > 0 ? 1 : 2, j < levels - 1 ? 1 : 2] : [j < levels - 1 ? 1 : 2, j > 0 ? 1 : 2];
    const middle = j % 2 ? step : 0;
    const steps = (t: number) => (t < 0.5 ? before * (2 * t - 1) : after * (2 * t - 1));
    const line = lineOf((t) => [middle + steps(t) * step, height(level(start + steps(t)))], 0, 1);
    return {
      name: `strand-${j}`,
      lobe: j,
      rows: evenly(8 * (before + after)),
      at: (a, t) => beside(line, t, a * half),
      relief: (a, t) => relief * (0.42 + 0.33 * cos(PI * (2 * t - 1)) + 0.25 * dome(a)),
      smooth: half > 0.035, // a broad strand needs a tone, a narrow one is shaded enough by its edges
    };
  });
  const room = strands === 2 ? 0.8 * (TURN * rise - half) : 0.75 * ((step * rise) / hypot(step, rise) - half);
  const knobs = eyes * room > 0.008 ? Array.from({ length: levels }, (_, j): Carved => ({ ...knob(`eye-${j}`, [j % 2 ? 0 : step, height(j)], eyes * room, 0.7 * relief), lobe: levels + j })) : [];
  return [...knobs, ...pieces];
}

/** Scales that overlap, with their tips up. Each row lies on the feet of the next. */
function scales({ rows, tip, rib, relief }: Of<'scales'>, wide: number, high: number): Carved[] {
  const row = high / rows;
  return Array.from({ length: rows }, (_, k): Carved => {
    const [foot, top] = [max(0, (k - 0.95) * row), (k + 1) * row];
    const broadest = 0.45;
    return {
      name: `scale-${k}`,
      lobe: k,
      rows: [...evenly(6).map((t) => broadest * t), ...evenly(10).slice(1).map((t) => mix(broadest, 1, 1 - (1 - t) ** 1.7))],
      at: (a, t) => [(k % 2) * (wide / 2) + a * 0.49 * wide * (t < broadest ? mix(0.85, 1, smooth(0, broadest, t)) : narrowing((t - broadest) / (1 - broadest), tip)), mix(foot, top, t)],
      relief: (a, t) => relief * mix(k ? 0.12 : 0.6, 0.85, t) + rib * max(0, 1 - 6 * abs(a)) * (1 - smooth(0.8, 1, t)) + 0.15 * relief * a * a,
      root: 0,
      smooth: true,
    };
  }).reverse();
}

/** Lozenges in steps, one on another. Their sides are straight, or go up in stairs. */
function lozenges({ rows, steps, stairs, relief }: Of<'lozenges'>, wide: number, high: number): Carved[] {
  const pitch = high / (rows + 1);
  /** Half the width of a lozenge at a height, from its lower end (0) to its upper one (1). */
  const half = (t: number) => { const away = 1 - abs(2 * t - 1); return stairs ? min(1, (floor(max(0, away * (stairs + 0.5) - 1e-9)) + 0.5) / (stairs + 0.5)) : away; };
  const jumps = stairs ? Array.from({ length: stairs }, (_, i) => (i + 1) / (stairs + 0.5) / 2).flatMap((t) => [t - 1e-4, t + 1e-4]) : [0.25];
  const levels = [0, ...jumps, 0.5, ...jumps.map((t) => 1 - t).reverse(), 1];
  return Array.from({ length: rows }, (_, k) =>
    Array.from({ length: steps }, (_, i): Carved => {
      const size = 0.94 * (1 - i / steps);
      return {
        name: rows > 1 ? `row-${k}/step-${i}` : `step-${i}`,
        lobe: k,
        between: k % 2 > 0,
        rows: levels,
        at: (a, t) => [(k % 2) * (wide / 2) + a * 0.5 * wide * size * half(t), (k + 1) * pitch + size * pitch * (2 * t - 1)],
        relief: () => (relief * (i + 1)) / steps,
      };
    }),
  ).flat();
}

/** A string of pearls. Between reels they are drawn out like barrels. */
function string({ reels, twist, relief }: Of<'pearls'>, wide: number, high: number): Carved[] {
  const stretch = min(1, abs(twist));
  if (!reels && !twist) return [{ ...knob('pearl', [0, high / 2], min(0.48 * wide, high / 2), relief), lobe: 0 }];
  const share = strung(reels);
  const cut = (name: string, lobe: number, at: number, broad: number, round: number): Carved => ({
    name,
    lobe,
    between: lobe > 0,
    rows: evenly(12).map((t) => (1 - cos(PI * t)) / 2),
    at: (a, t) => { const up = 2 * t - 1; return [(at + 0.5 * twist * up + 0.47 * broad * a * (1 - abs(up) ** mix(round, 6, stretch)) ** 0.5) * wide, high * t]; },
    relief: (a, t) => relief * (0.3 + 0.7 * dome(0.96 * a) * dome(0.9 * (2 * t - 1))),
  });
  return [cut('pearl', 0, 0, share.pearl, 4), ...share.reels.map(({ at, wide }, i) => cut(`reel-${i}`, 1 + i, at, wide, 6))];
}

/** A band with straight edges, along pairs of points: one on its left side and one on its right. */
function straight(name: string, pairs: [left: Flat, right: Flat][], relief: number): Piece {
  const along = ([x0, y0]: Flat, [x1, y1]: Flat, t: number): Flat => [mix(x0, x1, t), mix(y0, y1, t)];
  // More rows lie between those that are far apart, so that it bends with what it lies on.
  const all = pairs.flatMap(([left, right], k) => {
    if (!k) return [pairs[0]];
    const [l, r] = pairs[k - 1];
    const steps = ceil(max(hypot(left[0] - l[0], left[1] - l[1]), hypot(right[0] - r[0], right[1] - r[1])) / 0.07);
    return Array.from({ length: steps }, (_, i): [Flat, Flat] => [along(l, left, (i + 1) / steps), along(r, right, (i + 1) / steps)]);
  });
  const last = all.length - 1;
  return {
    name,
    rows: evenly(last),
    at: (a, t) => {
      const j = min(last - 1, floor(t * last + 1e-9));
      const [left, right] = [0, 1].map((side) => along(all[j][side], all[j + 1][side], t * last - j));
      return along(left, right, (1 + a) / 2);
    },
    relief: () => relief,
  };
}

/**
 * Stepped frets. A flight of stairs comes down from the upper edge, and runs out into a hook that winds in at right angles. A second
 * flight lies below the first. In every second row all this is upside down.
 */
function frets({ rows, stairs, legs, thick, relief }: Of<'frets'>, wide: number, high: number): Carved[] {
  const up = (0.95 * high) / rows;
  const [level, upright] = [ceil((legs + 1) / 2), floor(legs / 2)]; // bars above each other, and side by side
  const most = up / (level - 1 + thick);
  const flight = stairs ? max(0.4 * wide, wide - 1.2 * up - 2 * (1 - thick) * most) : 0;
  const pitch = min(most, (wide - flight) / (upright + 1 - thick)); // from one bar to the next, as far as there is room
  const [band, gap] = [thick * pitch, (1 - thick) * pitch];

  // The hook, corner by corner. It keeps its distance from the stairs, from the next step, and from itself.
  const [left, right] = [flight + (stairs ? gap : 0) + band / 2, wide - gap - band / 2];
  const corners: Flat[] = [[stairs ? flight : -gap, band / 2]];
  for (let k = 0; k < legs; k++) {
    const turn = floor(k / 4) * pitch;
    const next: Flat = [[right - turn, band / 2 + turn], [right - turn, up - band / 2 - turn], [left + turn, up - band / 2 - turn], [left + turn, band / 2 + turn + pitch]][k % 4] as Flat;
    const [x, y] = corners[k];
    // It stops where it would have no room, or come too close to the leg before the last.
    if (k > 1 && (hypot(x - corners[k - 1][0], y - corners[k - 1][1]) < band + 0.5 * gap || (next[0] - x) * [1, 0, -1, 0][k % 4] + (next[1] - y) * [0, 1, 0, -1][k % 4] < 0.6 * band)) break;
    corners.push(next);
  }
  const ways = corners.slice(1).map(([x, y], k): Flat => { const [u, v] = corners[k]; const long = hypot(x - u, y - v); return [(x - u) / long, (y - v) / long]; });
  const hook = corners.map(([x, y], k): [Flat, Flat] => {
    const [before, after] = [ways[k - 1], ways[k]];
    if (!before) return [[x, y + band / 2], [x, y - band / 2]];
    const [u, v] = after ? [before[0] - after[0], before[1] - after[1]] : [before[0], before[1]]; // to the outer corner, or straight on to the end
    const out: Flat = [x + (u * band) / 2, y + (v * band) / 2];
    if (after) return [[2 * x - out[0], 2 * y - out[1]], out]; // it only ever turns to the left
    return [[out[0] - (v * band) / 2, out[1] + (u * band) / 2], [out[0] + (v * band) / 2, out[1] - (u * band) / 2]];
  });

  // The upper flight goes all the way down where the hook begins.
  const tread = flight / stairs;
  const jump = 1e-4;
  const upper = Array.from({ length: stairs }, (_, i): [Flat, Flat][] => [i * tread + (i ? jump : 0), (i + 1) * tread].map((x) => [[x, up], [x, (up * (stairs - 1 - i)) / stairs]])).flat();
  const lower = Array.from({ length: stairs }, (_, i): [Flat, Flat][] => {
    const [from, to, top] = [max(0, i * tread - 0.8 * gap), (i + 1) * tread - 0.8 * gap, (up * (stairs - 1 - i)) / stairs - 0.8 * gap];
    return to > from && top > 0.02 * up ? [from + (i ? jump : 0), to].map((x) => [[x, top], [x, 0]]) : [];
  }).flat();
  const flights: Carved[] = [
    { ...straight('fret', [...upper, ...hook.map(([l, r], k): [Flat, Flat] => (k || !stairs ? [l, r] : [[l[0] + jump, l[1]], [r[0] + jump, r[1]]]))], relief), lobe: 0, lay: 'upright', smooth: true },
    ...(lower.length ? [{ ...straight('stairs', lower, relief), lobe: 1, lay: 'upright' as const, smooth: true }] : []),
  ];
  const one = flights.map((piece) => moved(piece, (stairs ? 0 : gap) - wide / 2, 0));
  return Array.from({ length: rows }, (_, k) =>
    one.map((piece) => {
      const own = moved(k % 2 ? hung(mirrored(piece), up) : piece, (k % 2) * (wide / 2), ((k + 0.025) * high) / rows);
      return { ...own, name: rows > 1 ? `row-${k}/${piece.name}` : piece.name, lobe: 2 * k + piece.lobe, between: k % 2 > 0 };
    }),
  ).flat();
}
