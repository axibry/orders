// The face of a block: an upright slab with openings that reach down to its foot, a border that runs up and down round all of them, and
// foliage above. Niches lie behind it.
import { arabesque } from './arabesque.ts';
import { curved, type Half } from './arch.ts';
import { within } from './field.ts';
import { beside, curve, evenly, lineOf, slab, solidOf, type Flat, type Line, type Piece, type Place } from './flat.ts';
import { clamp, mix } from './math.ts';
import { merge, patch, type Mesh, type Point } from './mesh.ts';
import type { Foliage } from './preset.ts';

const TINY = 1e-3;
const CUT = 0.03; // how far ornament reaches into the stone
const RAISED = 0.012; // how far the border stands out
const { PI, abs, cos, hypot, max, min, sin } = Math;

/** An opening, laid out flat. It is alike on both sides of its middle. Where that is a corner of the block, each side of the block has half of it. */
export interface Opening {
  middle: number;
  /** Half its width at some heights, from its foot to its point. */
  outline: Flat[];
  /** The heights at which that has a corner. */
  corners: number[];
}

/** An opening of one arch, or of several that stand on the points of each other. Each leads from one distance from the middle to another. */
export function opening(middle: number, foot: number, arches: { from: number; to: number; half: Half }[]): Opening {
  const outline: Flat[] = [];
  const corners: number[] = [];
  const put = (x: number, y: number) => { if (!outline.length || y > outline.at(-1)![1] + 1e-6) outline.push([x, y]); };
  arches.forEach(({ from, to, half }, i) => {
    const low = i ? half.foot + TINY : foot;
    if (i) {
      const [x, y] = outline.at(-1)!;
      put(x, half.foot);
      corners.push(y, half.foot);
    }
    put(mix(from, to, half.pier), low);
    corners.push(low);
    for (const [v, y] of curved(half)) put(mix(from, to, v), y);
  });
  return { middle, outline, corners: [...corners, outline.at(-1)![1]] };
}

/** Half the width of an opening at some height. */
function across({ outline }: Opening, y: number) {
  const i = outline.findIndex(([, top]) => top >= y - 1e-9);
  if (i < 1) return i ? 0 : outline[0][0];
  const [[w0, y0], [w1, y1]] = [outline[i - 1], outline[i]];
  return mix(w0, w1, clamp((y - y0) / (y1 - y0)));
}

/** A closed outline, from half its width at some heights. */
const bothSides = (halves: Flat[]): Flat[] => [...halves.map(([x, y]): Flat => [-x, y]), ...halves.map(([x, y]): Flat => [x, y]).reverse()];

interface Look {
  /** How far it is from the axis, and how far its back is. */
  half: number;
  back: number;
  /** How far its corners are from its middle, for each 1 from the axis. */
  slope: number;
  foot: number;
  top: number;
  rim: number;
  loops: number;
  foliage: Foliage | null;
}

/** One side of a block, the one that faces the viewer. Its openings are given from left to right. */
export function facing(openings: Opening[], { half, back, slope, foot, top, rim, loops, foliage }: Look) {
  const wide = half * slope;
  const wanted = openings.flatMap(({ outline }) => outline.map(([, y]) => y)).sort((a, b) => a - b);
  const levels = wanted.filter((y, i) => y <= top - 2e-5 && !(y - wanted[i - 1] < 1e-5)).concat(top);
  /** Where stone ends at the side, at any height. */
  interface Jamb { at(y: number): number; corners: number[] }
  const jambs = openings.flatMap((opening): Jamb[] => [-1, 1].map((way) => ({ corners: opening.corners, at: (y) => opening.middle + way * across(opening, y) })));
  const ends = [-1, 1].map((way): Jamb => ({ corners: [foot], at: () => way * wide }));
  // Between each opening and the next stands stone. At the corners of the block, it is mitred, or half an opening lies there.
  const edges = [ends[0], ...jambs, ends[1]];
  const stones = Array.from({ length: openings.length + 1 }, (_, k) => [edges[2 * k], edges[2 * k + 1]]).filter(([left, right]) => right.at(top) - left.at(top) > TINY);

  const stone = merge(stones.flatMap(([left, right]) => {
    const last = levels.length - 1;
    const point = (jamb: Jamb, j: number, behind: number): Point => {
      const x = jamb.at(levels[j]);
      return behind ? [clamp(x, -back * slope, back * slope), levels[j], back] : [x, levels[j], half];
    };
    const reveal = (jamb: Jamb, flip: boolean) => {
      const kinks = [0, ...jamb.corners.map((y) => levels.findIndex((level) => level >= y - 1e-5)).filter((j) => j > 0 && j < last), last];
      return kinks.slice(1).flatMap((to, k) => (to === kinks[k] ? [] : [patch(1, to - kinks[k], (i, j) => point(jamb, kinks[k] + j, 1 - i), { flip })]));
    };
    const face = (behind: number) => patch(1, last, (i, j) => point(i ? right : left, j, behind), { flip: !!behind, lay: 'flat', rule: ([x, y]) => [x, y] });
    const lid = (j: number, flip: boolean) => patch(1, 1, (i, k) => point(i ? right : left, j, flip ? 1 - k : k), { lay: 'flat', rule: ([x, , z]) => [x, z] });
    return [face(0), face(1), ...reveal(left, false), ...reveal(right, true), lid(0, true), lid(last, false)];
  }));

  const place: Place = (x, y, height) => [clamp(x, -(half + height) * slope, (half + height) * slope), clamp(y, foot, top), half + height];
  const legs = stones.map(([left, right]) => [left.at(foot), right.at(foot)]);
  const broad = min(rim, ...legs.map(([from, to]) => 0.45 * (to - from)));
  const ties = broad < 0.004 ? [] : tied();
  return { stone, border: broad < 0.004 ? [] : [...ties.flatMap(strands), border(), ...(ties.length ? [strip()] : [])], ...(foliage ? leaves(foliage) : { foliage: [], sheet: [] }) };

  /** Above the tallest openings, the border crosses itself and runs round an eyelet that hangs from a band along the top. */
  function tied(): Line[] {
    const crown = max(...openings.map(({ outline }) => outline.at(-1)![1]));
    const radius = (loops * (top - crown - broad)) / 2; // of its middle line
    if (radius < 0.7 * broad) return [];
    return openings.filter(({ outline }) => outline.at(-1)![1] > crown - 1e-3).map((opening) => {
      const middle: Flat = [opening.middle, top - broad / 2 - radius];
      // It leaves the border on one side, comes up on the other side of the eyelet, and goes down the same way.
      const y = crown - 0.9 * radius;
      const off = (y: number) => across(opening, y) + 0.5 * broad;
      const from: Flat = [-off(y), y];
      const slope = [off(y) - off(y + 0.01), 0.01];
      const long = hypot(slope[0], slope[1]);
      const turn = -0.15 * PI;
      const to: Flat = [radius * cos(turn), middle[1] + radius * sin(turn)];
      const reach = 0.5 * hypot(to[0] - from[0], to[1] - from[1]);
      const rising = (t: number) => curve(from, [from[0] + (reach * slope[0]) / long, from[1] + (reach * slope[1]) / long], [to[0] + reach * sin(turn), to[1] - reach * cos(turn)], to, t);
      const at = (t: number): Flat => {
        if (t > 0.5) { const [x, y] = at(1 - t); return [2 * opening.middle - x, y]; }
        if (t > 0.25) { const angle = mix(turn, PI / 2, 4 * t - 1); return [middle[0] + radius * cos(angle), middle[1] + radius * sin(angle)]; }
        const [x, y] = rising(4 * t);
        return [opening.middle + x, y];
      };
      return lineOf(at, 0, 1);
    });
  }

  /** One half of a loop, and the other, which lies over it where they cross. */
  function strands(line: Line): Mesh[] {
    return [0, 1].map((k) => solidOf({
      name: 'loop',
      rows: evenly(28).map((t) => (k + t) / 2),
      at: (a, t) => beside(line, t, (a * broad) / 2),
      relief: () => RAISED * (0.4 + 0.4 * k),
    } satisfies Piece, place, CUT, 1));
  }

  function strip(): Mesh {
    const ends = [-wide, wide];
    return solidOf({ name: 'band', rows: [0, 1], at: (a, t) => [ends[t], top - (broad * (1 + a)) / 2], relief: () => 2 * RAISED } satisfies Piece, place, CUT, 1);
  }

  /** One border along all of the lower edge: across the foot of every leg, and up and down round every opening. */
  function border(): Mesh {
    const points: Flat[] = openings.flatMap(({ middle, outline }) => [...outline.map(([x, y]): Flat => [middle - x, y]), ...outline.map(([x, y]): Flat => [middle + x, y]).reverse()]);
    if (stones[0][0] === ends[0]) points.unshift([-wide, foot]);
    if (stones.at(-1)![1] === ends[1]) points.push([wide, foot]);
    const path: Flat[] = [];
    for (const [x, y] of points) {
      if (abs(x) < wide + 1e-6 && (!path.length || hypot(x - path.at(-1)![0], y - path.at(-1)![1]) > 1.5 * TINY)) path.push([x, y]);
    }
    return edging(path, broad, place);
  }

  /** Foliage all over the stone. It springs from between the arches. */
  function leaves(look: Foliage) {
    const open = within(openings.map(({ middle, outline }) => bothSides(outline).map(([x, y]): Flat => [middle + x, y])));
    const loops = ties.flatMap((line) => evenly(40).map(line.at));
    const lowest = min(...loops.map(([, y]) => y));
    const ceiling = ties.length ? top - broad : top;
    const inside = (x: number, y: number) => {
      let free = min(wide - abs(x), ceiling - y, y - foot, -open(x, y) - broad);
      if (y > lowest - free) for (const [u, v] of loops) free = min(free, hypot(x - u, y - v) - broad / 2);
      return free - 0.012;
    };
    /** The lowest place up some line that has so much room round it. */
    const rooted = (x: number, room: number): Flat => [x, evenly(60).map((t) => mix(foot, top, t)).find((y) => inside(x, y) > room) ?? top];
    const roots = legs.map(([from, to]) => (from + to) / 2).filter((x) => x > -1e-6).map((x) => rooted(x, 0.25 * look.size));
    // Broad scrolls also rise from the top of an opening in the middle.
    if (look.groove && openings.some(({ middle }) => abs(middle) < 1e-6)) roots.push(rooted(0, 0));
    const sheet = arabesque(look, { inside, low: foot, high: top, half: wide, roots });
    return { foliage: sheet.map((piece) => solidOf(piece, place, CUT, 4, 'upright')), sheet };
  }
}

/** A border to the left of a path, which follows its corners and ends in upright lines. */
function edging(path: Flat[], broad: number, place: Place): Mesh {
  const top = path.length - 1;
  // At each point, the way in: square to the border on both sides of it, and longer where that has a corner.
  const square = path.slice(1).map(([x, y], i): Flat => { const [dx, dy] = [x - path[i][0], y - path[i][1]]; const length = hypot(dx, dy); return [-dy / length, dx / length]; });
  const joints = path.map(([x, y], i) => {
    if (i % top === 0) return { x, y, u: 0, v: broad / square[i && top - 1][1], inward: false };
    const [[ax, ay], [bx, by]] = [square[i - 1], square[i]];
    const both = max(0.3, 1 + ax * bx + ay * by);
    const [u, v] = [(broad * (ax + bx)) / both, (broad * (ay + by)) / both];
    return { x, y, u, v, inward: ax * by - ay * bx > 0.2 };
  });
  // Where it turns to the left, what comes from either side meets at the far end of the line that halves the corner.
  const halved = joints.filter(({ inward }) => inward);
  const inner = joints.map((joint): Flat => {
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
  const solid = slab(1, top, (i, j) => {
    const [[x, y], [u, v]] = [path[j], inner[j]];
    // Its side leads from the edge into the stone, or it would show in the opening.
    return i ? [place(x, y, RAISED), place(mix(x, u, 0.6), mix(y, v, 0.6), -CUT)] : [place(u, v, RAISED), place(u, v, -CUT)];
  });
  // Its shading lines keep their distance from the edge. Its face comes first, two corners to a row.
  path.forEach((_, i) => { solid.rulings.set([-broad], 6 * i); solid.rulings.set([0], 6 * i + 3); });
  return solid;
}
