// Capitals as in the Alhambra: tiers of niches, cubes that are rounded in below, ribbons and straps, and foliage that fills a field.
import { describe, expect, it } from 'vitest';
import { arabesque } from '../src/model/arabesque.ts';
import { curved, half as halfArch } from '../src/model/arch.ts';
import { build, type Capital } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { within, type Field } from '../src/model/field.ts';
import type { Flat, Piece } from '../src/model/flat.ts';
import type { Point } from '../src/model/mesh.ts';
import { boughSettings, cubeSettings, faceSettings, foliageSettings, neckSettings, nicheSettings, readPreset, tierSettings, tongueSettings, type Foliage } from '../src/model/preset.ts';
import type { Raw } from '../src/model/settings.ts';
import { lattice } from '../src/model/straps.ts';
import { least, middle, most, named, part, points, preset } from './measure.ts';

const errors = (raw: Raw) => check(build(raw)).findings.flatMap(({ level, at, code }) => (level === 'error' ? [`${at} ${code}`] : []));
type Table = Record<string, readonly [number, number, number, ...unknown[]]>;
/** What breaks at either end of each slider of a table, if `raw` makes a capital from one changed setting. */
const broken = (table: Table, raw: (changed: Record<string, number>) => Raw) =>
  Object.entries(table).flatMap(([key, [, low, high]]) => [low, high].flatMap((value) => errors(raw({ [key]: value })).map((error) => `${key}=${value}: ${error}`)));
const round = ([x, , z]: number[]) => Math.hypot(x, z);
const square = ([x, , z]: number[]) => Math.max(Math.abs(x), Math.abs(z));
/** How far some parts reach from the axis, counted along the sides of a square. */
const half = (capital: Capital, name: RegExp) => most(capital, name, square);
const tall = (capital: Capital, name: RegExp) => most(capital, name, ([, y]) => y) - least(capital, name, ([, y]) => y);

describe('half an arch', () => {
  it('is drawn with compasses, and its two halves meet in a point, unless it is round', () => {
    for (const tip of [0, 0.4, 0.8, 1]) {
      const arch = halfArch({ pier: 0.2, spring: 0.1, tip }, 1, 0, 5);
      const radius = 0.8 * (1 + 3 * (1 - tip)); // the further its centre lies beyond the middle, the more pointed it is
      for (const [v, y] of curved(arch)) expect(Math.hypot(v - 0.2 - radius, y - arch.springs), `tip ${tip}`).toBeCloseTo(radius, 6);
      for (const [v, y] of curved(arch)) expect(arch.by(y), `tip ${tip}`).toBeCloseTo(v, 6);
      const slope = (arch.at(1) - arch.at(0.999)) / 0.001;
      if (tip === 1) expect(slope).toBeLessThan(0.01);
      else expect(slope).toBeGreaterThan(0.4 * (1 - tip));
    }
  });

  it('gets lower where there is no room, and a longer leg where there is more than it needs', () => {
    const [low, high] = [1, 5].map((point) => halfArch({ pier: 0.2, spring: 0.5, tip: 1 }, 1, 0, point));
    expect(low.springs).toBeCloseTo(0.5, 6);
    expect(high.springs).toBeCloseTo(4.2, 6);
  });
});

describe('niches', () => {
  const slab = { plan: 'square', half: 1.8 };
  const on = (niches: Raw): Raw => ({ bell: null, bead: null, niches, abacus: slab });
  const leafy = { foliage: {} };
  const grids: [string, { plan: 'square' | 'rings'; open?: number; neck?: Raw; tiers: Raw[]; face?: Raw }][] = [
    ['the grid of the Alhambra', { plan: 'square', neck: leafy, tiers: [{ rim: 0.03, ...leafy }, {}, leafy, {}], face: leafy }],
    ['rings whose legs run down', { plan: 'rings', neck: leafy, tiers: [{ rim: 0.03 }, leafy, {}], face: leafy }],
    ['rings on plates', { plan: 'rings', open: 0, tiers: [{ rim: 0.03, ...leafy }, { rim: 0.03 }] }],
  ];

  it.each(grids)('break at neither end of any slider: %s', (_, niches) => {
    const { plan, neck, face, tiers } = niches;
    expect(broken(nicheSettings[plan], (changed) => on({ ...niches, ...changed }))).toEqual([]);
    expect(broken(tierSettings, (changed) => on({ ...niches, tiers: tiers.map((tier) => ({ ...tier, ...changed })) })), 'tiers').toEqual([]);
    const grown = (part: Raw | undefined, foliage: Raw) => (part?.foliage ? { ...part, foliage } : part);
    expect(broken(foliageSettings, (foliage) => on({ ...niches, neck: grown(neck, foliage), tiers: tiers.map((tier) => grown(tier, foliage)), face: grown(face, foliage) })), 'foliage').toEqual([]);
    if (neck) expect(broken(neckSettings, (changed) => on({ ...niches, neck: { ...neck, ...changed } })), 'neck').toEqual([]);
    if (face) expect(broken(faceSettings, (changed) => on({ ...niches, face: { ...face, ...changed } })), 'face').toEqual([]);
  });

  it('fit any number of sides, legs and tiers', () => {
    for (const sides of [3, 4, 7, 12]) for (const count of [1, 2, 5]) for (const open of [0, 1]) for (const tiers of [1, 2, 4]) for (const face of [null, {}]) {
      const what = `${sides} sides, ${count} legs, ${tiers} tiers, open ${open}, ${face ? 'with' : 'without'} a face`;
      expect(errors(on({ plan: 'rings', sides, count, open, tiers: Array(tiers).fill({ rim: 0.02 }), face })), what).toEqual([]);
    }
  });

  /** At each corner of the grid, two legs stand on the outer corners of a flat square that juts out beyond the arches. On the plate, a rosette is under it. */
  const onSquare = ([x, , z]: Point) => {
    const [near, far] = [Math.abs(x), Math.abs(z)].sort((a, b) => a - b);
    return Math.hypot(near - 1.58 / 1.5, far - (1.58 / 1.5) * (2 - Math.SQRT1_2)) < 1e-4;
  };

  it.each(grids)('hang together, for every leg stands on the point of an arch, and no arch ends without a leg on it: %s', (_, { plan, open, tiers }) => {
    const all = tiers.map(() => ({ height: 0.5, plate: 0.05 }));
    const capital = build(on({ plan, ...(open !== undefined && { open }), tiers: all }));
    const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[2] - b[2]);
    const same = (a: Point, b: Point) => apart(a, b) < 1e-4;
    const far = (line: Point[], from: Point) => Math.max(...line.map((corner) => apart(corner, from)));
    /** The corners of each part of a tier at some height, but not those where the part goes on below. */
    const ends = (k: number, what: string, y: number) => named(capital, new RegExp(`^niches\\.tiers\\.${k}/${what}`)).map(({ mesh }) => points(mesh)).map((corners) =>
      corners.filter((corner) => Math.abs(corner[1] - y) < 1e-5 && !corners.some((other) => other[1] < y - 1e-5 && same(other, corner))));
    for (let k = 1; k < all.length; k++) {
      const point = 0.5 * k - 0.05;
      // The front of a leg ends above in a line from one point to the next, so its tips are the two corners there that are furthest apart.
      const tips = [...ends(k - 1, 'niche', point).flat(), ...ends(k - 1, 'leg', point).flatMap((line) => line.filter((corner) => far(line, corner) > Math.max(...line.map((other) => far(line, other))) - 1e-5))];
      const legs = ends(k, '(niche|leg)', 0.5 * k);
      expect(Math.min(tips.length, legs.length), `tier ${k}`).toBeGreaterThan(0);
      const loose = legs.filter((leg) => !leg.some((corner) => tips.some((tip) => same(tip, corner))));
      expect(plan === 'square' && k === 1 ? loose.filter((leg) => !leg.some(onSquare)) : loose, `legs of tier ${k}`).toEqual([]);
      const bare = tips.filter((tip) => !legs.some((leg) => leg.some((corner) => same(tip, corner))));
      // In the grid, some arches meet their own mirror image, in front or at a corner. No leg stands there.
      expect(plan === 'square' ? bare.filter(([x, , z]) => Math.min(Math.abs(x), Math.abs(z), Math.abs(Math.abs(x) - Math.abs(z))) > 1e-5) : bare, `points of tier ${k - 1}`).toEqual([]);
    }
  });

  it.each(grids)('do not reach into each other where they meet, even if legs are thin and walls lie deep: %s', (_, { plan, open, tiers }) => {
    const thin = { plan, ...(open !== undefined && { open }), deep: 0.08, tiers: tiers.map(() => ({ height: 0.5, pier: 0.1 })) };
    for (const sides of plan === 'square' ? [{}] : [{ sides: 3 }, { sides: 4, count: 2 }, { sides: 12, count: 1 }]) {
      const capital = build(on({ ...thin, ...sides }));
      tiers.forEach((_, k) => {
        /** What someone sees who looks up at the feet of each part: triangles, which all run the same way round. */
        const feet = named(capital, new RegExp(`^niches\\.tiers\\.${k}/(niche|leg)`)).map(({ name, mesh }) => {
          const corners = points(mesh);
          const foot = Math.min(...corners.map(([, y]) => y));
          const triangles = Array.from({ length: mesh.indices.length / 3 }, (_, i) => [0, 1, 2].map((j) => corners[mesh.indices[3 * i + j]]));
          return { name, triangles: triangles.filter((triangle) => triangle.every(([, y]) => y < foot + 1e-5)) };
        });
        const side = (p: number[], a: Point, b: Point) => (b[0] - a[0]) * (p[1] - a[2]) - (b[2] - a[2]) * (p[0] - a[0]);
        const isIn = (p: number[], [a, b, c]: Point[]) => { const all = [side(p, a, b), side(p, b, c), side(p, c, a)]; return Math.min(...all) > 1e-7 || Math.max(...all) < -1e-7; };
        const shared = feet.flatMap(({ name, triangles }) => triangles.flatMap((triangle) =>
          [[1, 1, 1], [8, 1, 1], [1, 8, 1], [1, 1, 8]].flatMap((weights) => {
            const p = [0, 2].map((q) => triangle.reduce((sum, corner, j) => sum + (weights[j] * corner[q]) / weights.reduce((a, b) => a + b), 0));
            return feet.filter((other) => other.name !== name && other.triangles.some((triangle) => isIn(p, triangle))).map((other) => `${name} and ${other.name}`);
          })));
        expect([...new Set(shared)], `${JSON.stringify(sides)}, tier ${k}`).toEqual([]);
      });
    }
  });

  it('have legs that run down through two tiers, unless each tier stands on a plate', () => {
    const lowest = (open: number) => [0, 1, 2].map((k) => least(build(on({ plan: 'rings', open, tiers: Array(3).fill({ height: 0.5 }) })), new RegExp(`^niches\\.tiers\\.${k}/niche`), ([, y]) => y));
    lowest(0).forEach((y, k) => expect(y).toBeCloseTo(0.5 * k, 5));
    lowest(1).forEach((y, k) => expect(y).toBeCloseTo(0.5 * Math.max(0, k - 1), 5));
  });

  it('lead from a round neck to the outline of a slab', () => {
    const capital = build(on({ plan: 'rings', half: 1.5, sides: 4, count: 3, open: 0, deep: 0.05, tiers: [{}, {}], face: { deep: 0.03 } }));
    // The wall behind the lowest legs has twelve sides, and each of them touches the neck.
    expect(most(capital, /^niches\.tiers\.0\/wall/, round) * Math.cos(Math.PI / 12)).toBeCloseTo(1, 5);
    expect(half(capital, /^niches\.face\/side/)).toBeCloseTo(1.5, 5);
    expect(half(capital, /^niches\.tiers\.1\/niche/)).toBeCloseTo(1.47, 5);
  });

  it('have foliage on the neck that fills the first niches too, which then have none of their own', () => {
    for (const sides of [3, 4, 5]) for (const tiers of [1, 2, 3]) for (const face of [null, {}]) {
      const capital = build(on({ plan: 'rings', sides, neck: { height: 0.5, foliage: { size: 0.1 } }, tiers: Array(tiers).fill({ foliage: {} }), face }));
      const what = `${sides} sides, ${tiers} tiers, ${face ? 'with' : 'without'} a face`;
      const tops = most(capital, /^niches\.neck\.foliage/, ([, y]) => y);
      if (tiers > 1 || !face) expect(tops, what).toBeGreaterThan(0.55);
      else expect(tops, what).toBeGreaterThan(0.4); // the only tier lies in the face, where no niches are
      expect(named(capital, /^niches\.tiers\.0\.foliage/), what).toEqual([]);
    }
  });

  it('have foliage in all niches of a ring or in none, though those at the corners of a slab are wider', () => {
    const filled = [3, 4, 5, 6, 7, 8].map((count) => {
      const capital = build(on({ plan: 'rings', sides: 4, count, half: 1.5, tiers: Array(3).fill({ pier: 0.15, foliage: { size: 0.1 } }), face: {} }));
      const ahead = named(capital, /^niches\.tiers\.2\.foliage/).map(({ mesh }) => middle(mesh)).filter(([x, , z]) => z > Math.abs(x));
      return new Set(ahead.map(([x]) => Math.floor((x / 1.5 + 1) * (count / 2)))).size; // each takes up the same share of the front
    });
    expect(filled).toEqual([3, 4, 0, 0, 0, 0]);
  });

  it('have a border that ties a loop above each of the tallest openings, below a band along the top, and foliage keeps clear of both', () => {
    const face = { height: 0.3, rim: 0.05, foliage: { groove: 0.01 } };
    const [plain, tied] = [0, 1].map((loops) => build(on({ plan: 'square', face: { ...face, loops } })));
    expect(named(plain, /^niches\.face\/border/)).toHaveLength(4);
    const front = (name: RegExp) => named(tied, name).map(({ mesh }) => points(mesh)).filter((corners) => corners.every(([x, , z]) => z > 1.5 && Math.abs(x) <= z + 1e-6));
    const [loops, rest] = [front(/^niches\.face\/border/).filter((corners) => corners.every(([x]) => Math.abs(Math.abs(x) - 0.746) < 0.3)), front(/^niches\.face\.foliage/).flat()];
    expect(loops).toHaveLength(4); // two halves for each of the two
    const [top, crown] = [most(tied, /^niches\.face\/side/, ([, y]) => y), 1.97];
    for (const corners of loops) {
      const heights = corners.map(([, y]) => y);
      expect(Math.max(...heights)).toBeCloseTo(top, 2);
      expect(Math.min(...heights)).toBeGreaterThan(crown - 0.2); // it runs down beside the arch to meet the border there
    }
    expect(rest.length).toBeGreaterThan(0);
    for (const [, y] of rest) expect(y).toBeLessThan(top - 0.05);
  });

  it('have rosettes under the four flat corners of the grid, cut in so that nothing hangs below the plate', () => {
    const capital = build(on({ plan: 'square', rosettes: 0.7, tiers: [{ plate: 0.05 }, {}, {}, {}] }));
    const level = least(capital, /^niches\.tiers\.0\/plate/, ([, y]) => y);
    const rosettes = named(capital, /^niches\/rosette/).map(({ mesh }) => points(mesh));
    expect(rosettes).toHaveLength(4);
    for (const corners of rosettes) {
      expect(Math.min(...corners.map(([, y]) => y))).toBeCloseTo(level, 6);
      // The hollows lie round the middle of the corner, and go no deeper than where the next wall begins.
      const sunk = corners.filter(([, y]) => y > level + 1e-4 && y < level + 0.045);
      const far = sunk.map(([x, , z]) => Math.hypot(Math.abs(x) - 1.58 / 1.5, Math.abs(z) - 1.58 / 1.5));
      expect(Math.max(...far)).toBeLessThan(0.7 * 0.2185);
      expect(Math.max(...far)).toBeGreaterThan(0.6 * 0.2185);
      expect(Math.max(...sunk.map(([, y]) => y))).toBeLessThan(level + 0.025);
    }
    expect(named(build(on({ plan: 'square' })), /^niches\/rosette/)).toEqual([]);
  });

  it('may not be where a cube, a block or volutes are, and the grid of the Alhambra has four tiers', () => {
    expect(() => readPreset({ niches: {}, cube: {} })).toThrow(/Leave out one of the two/);
    expect(() => readPreset({ core: 'oblong', niches: 'rings' })).toThrow(/no block or volutes/);
    expect(() => readPreset({ cube: {}, volutes: { attach: 'corner' } })).toThrow(/no block or volutes/);
    expect(() => readPreset({ niches: { plan: 'square', tiers: [{}, {}] } })).toThrow(/four tiers, not 2/);
  });
});

describe('a cube', () => {
  const ornate = { tongues: {}, boughs: {}, foliage: {} };
  const bell = { height: 0.5, neck: 1, taper: 0, flare: 0 };
  const on = (cube: object): Raw => ({ bell, cube, abacus: { plan: 'square', half: 1.5 } });

  it('breaks at neither end of any slider', () => {
    expect(broken(cubeSettings, (changed) => on({ ...ornate, ...changed }))).toEqual([]);
    for (const [key, table] of Object.entries({ tongues: tongueSettings, boughs: boughSettings, foliage: foliageSettings })) {
      expect(broken(table, (changed) => on({ ...ornate, [key]: changed })), key).toEqual([]);
      expect(errors(on({ [key]: {} })), `${key} alone`).toEqual([]);
      expect(errors({ ...on({ [key]: {} }), bell: null }), `${key} right above the bead`).toEqual([]);
    }
  });

  it('is as round as the neck at its foot, and square at its top', () => {
    const cube = points(part(build(on({ height: 1, half: 1.4 })), 'cube'));
    const rim = (y: number) => cube.filter((point) => Math.abs(point[1] - y) < 1e-6 && round(point) > 0.5);
    for (const point of rim(0.5)) expect(round(point)).toBeCloseTo(1, 4);
    for (const point of rim(1.5)) expect(square(point)).toBeCloseTo(1.4, 4);
  });

  it('can have any number of sides, with the same ornament on each', () => {
    for (const sides of [3, 5, 6, 8]) {
      const raw = on({ ...ornate, sides });
      expect(errors(raw), `${sides} sides`).toEqual([]);
      expect(named(build(raw), /^cube\/\d\d\/eye-outer$/), `${sides} sides`).toHaveLength(sides);
    }
  });

  it('parts the two scrolls in the middle along one clean line', () => {
    const ornament = build(on(ornate));
    expect(least(ornament, /^cube\/00\/boughs$/, ([x]) => x)).toBeCloseTo(0, 9);
    expect(most(ornament, /^cube\/00\/boughs-left$/, ([x]) => x)).toBeCloseTo(0, 9);
  });
});

describe('foliage', () => {
  const look: Foliage = { size: 0.16, turns: 1.2, thick: 0.8, spray: 0, buds: 1, groove: 0, relief: 0.04 };
  const broad = { groove: 0.01 };
  const arch: Flat[] = [[-0.6, 0], [0.6, 0], [0.6, 0.5], ...Array.from({ length: 20 }, (_, i): Flat => [0.6 * Math.cos((Math.PI * (i + 1)) / 21), 0.5 + 0.6 * Math.sin((Math.PI * (i + 1)) / 21)]), [-0.6, 0.5]];
  const field: Field = { inside: within([arch]), low: 0, high: 1.1, half: 0.6, roots: [[0, 0]] };
  const outline = ({ at, rows }: Piece): Flat[] => rows.flatMap((t) => [-1, 0, 1].map((a) => at(a, t)));

  it.each<[string, Partial<Foliage>]>([['curls', {}], ['sprays of three leaves', { spray: 3 }], ['sprays of six', { spray: 6 }], ['broad scrolls', broad], ['broad scrolls with wide grooves', { groove: 0.04, size: 0.06 }]])('fills a field, alike on both sides, and stays in it: %s', (_, more) => {
    const pieces = arabesque({ ...look, ...more }, field);
    const all = pieces.flatMap(outline);
    for (const [x, y] of all) expect(field.inside(x, y)).toBeGreaterThan(-0.02);
    for (const { name, rows, at } of pieces) expect(Math.max(...rows.map((t) => { const [[x, y], [u, v]] = [at(-1, t), at(1, t)]; return Math.hypot(u - x, v - y); })), name).toBeGreaterThan(0.001);
    for (const piece of pieces.filter(({ name }) => !name.endsWith('-left'))) {
      const other = pieces.find(({ name }) => name === `${piece.name}-left`) ?? piece; // what lies in the middle is its own mirror image
      const [right, left] = [piece, other].map((piece) => outline(piece).map(([x, y]) => [Math.abs(x), y]).flat().reduce((a, b) => a + b, 0));
      expect(left, piece.name).toBeCloseTo(right, 6);
    }
    // No spot is far from any of it.
    const far = Array.from({ length: 400 }, (_, i): Flat => [-0.6 + 0.06 * (i % 20) + 0.03, 0.055 * Math.floor(i / 20) + 0.03])
      .filter(([x, y]) => field.inside(x, y) > 0.05).map(([x, y]) => Math.min(...all.map(([u, v]) => Math.hypot(u - x, v - y))));
    expect(Math.max(...far)).toBeLessThan(0.15);
  });

  it.each([['curls', {}], ['broad scrolls', broad]])('gets finer as it gets smaller, and leaves out what would not fit: %s', (_, more) => {
    const count = (size: number) => arabesque({ ...look, ...more, size }, field).filter(({ name }) => name.startsWith('eye-')).length;
    expect(count(0.08)).toBeGreaterThan(2 * count(0.16));
    expect(arabesque({ ...look, ...more }, { ...field, inside: () => 0.001 })).toEqual([]);
  });

  /** Where pieces lie, on a grid of points: their names, and how far along each of them the point is. */
  const laid = (pieces: Piece[], step = 0.01) => {
    const spots = new Map<string, Map<string, number>>();
    for (const { name, rows, at } of pieces) for (let j = 1; j < rows.length; j++) for (let i = 0; i < 8; i++) {
      const cell = [[i, j - 1], [i + 1, j - 1], [i + 1, j], [i, j]].map(([i, j]) => at(i / 4 - 1, rows[j]));
      const [xs, ys] = [0, 1].map((q) => cell.map((corner) => corner[q]));
      for (let u = Math.ceil(Math.min(...xs) / step); u * step <= Math.max(...xs); u++) for (let v = Math.ceil(Math.min(...ys) / step); v * step <= Math.max(...ys); v++) {
        const side = ([x, y]: Flat, [z, w]: Flat) => (z - x) * (v * step - y) - (w - y) * (u * step - x);
        const isIn = ([a, b, c]: Flat[]) => { const all = [side(a, b), side(b, c), side(c, a)]; return Math.min(...all) > 1e-9 || Math.max(...all) < -1e-9; };
        if (!isIn(cell) && !isIn([cell[0], cell[2], cell[3]])) continue;
        const key = `${u},${v}`;
        spots.set(key, (spots.get(key) ?? new Map<string, number>()).set(name, rows[j]));
      }
    }
    return spots;
  };

  it('covers more of a field with broad scrolls, and these lie side by side', () => {
    const [curls, scrolls] = [{}, broad].map((more) => laid(arabesque({ ...look, ...more }, field)));
    expect(scrolls.size).toBeGreaterThan(1.25 * curls.size);
    // Only eyes lie in their scrolls, and where one scroll springs from the back of another, its foot lies under that.
    const crossed = [...scrolls.values()].filter((here) => {
      const names = [...here.keys()].map((name) => ({ name, kind: name.split('-')[0], number: Number(name.split('-')[1]), side: name.endsWith('-left') }));
      return names.some((a, i) => names.slice(i + 1).some((b) => {
        if (a.side !== b.side) return true;
        if (a.kind === 'eye' || b.kind === 'eye') return a.number !== b.number || a.kind === b.kind;
        const [first, second] = a.number < b.number ? [a, b] : [b, a];
        return !(a.kind === 'scroll' && b.kind === 'scroll' && second.number === first.number + 1 && here.get(second.name)! < 0.3);
      }));
    });
    expect(crossed.length / scrolls.size).toBeLessThan(0.004);
  });

  it('has no two small scrolls side by side in the middle, where they would look like eyes', () => {
    for (const size of [0.08, 0.1, 0.13, 0.16, 0.2, 0.25]) for (const piece of arabesque({ ...look, ...broad, size }, field).filter(({ name }) => /^eye-\d+$/.test(name))) {
      const [[x, low], [, high]] = [piece.at(0, 0), piece.at(0, 1)];
      const radius = (high - low) / 2 / 0.24; // of the scroll round it
      if (radius < 0.6 * size) expect(x, `size ${size}, ${piece.name}`).toBeGreaterThan(2 * radius);
    }
  });

  it('can be looked at laid out flat, wherever it grows', () => {
    const leafy = { foliage: broad };
    const sheets = (niches: Raw) => build({ bell: null, bead: null, niches, abacus: { plan: 'square', half: 1.8 } }).core.sheets.map(({ at }) => at);
    expect(sheets({ plan: 'square', neck: leafy, tiers: [{}, leafy, {}, {}], face: leafy })).toEqual(['niches.tiers.1.foliage', 'niches.neck.foliage', 'niches.face.foliage']);
  });

  it('sends no long leaves down a pier that has no room for curls', () => {
    const face: Flat[] = [[-1, 0], [-0.9, 0], [-0.9, 1], [0.9, 1], [0.9, 0], [1, 0], [1, 1.5], [-1, 1.5]];
    const inside = within([face]);
    const pieces = arabesque(look, { inside, low: 0, high: 1.5, half: 1, roots: [[0, 1]] });
    for (const piece of pieces) for (const [x, y] of outline(piece)) {
      expect(inside(x, y), piece.name).toBeGreaterThan(-0.02);
      expect(y, piece.name).toBeGreaterThan(0.7);
    }
  });
});

it('weaves straps over and under each other by turns', () => {
  const straps = lattice({ wide: 2, high: 1, columns: 5, rows: 2, thick: 0.6, eyes: 0, relief: 1, endless: false });
  expect(straps).toHaveLength(13); // of the 9 by 3 places where straps could cross, every second one
  for (const { relief } of straps) expect(Math.max(relief(0, 0), relief(0, 1))).toBeLessThan(0.75 * relief(0, 0.5));
});

describe('measured against the plate of Goury and Jones', () => {
  // All counted in radii of the neck. An engraving like this can be read to about 0.03.
  const near = (found: number, wanted: number, what: string) => expect(Math.abs(found - wanted), `${what}: ${found.toFixed(2)} instead of ${wanted}`).toBeLessThan(0.05);

  it('the capital of the Court of the Lions, no. 10', () => {
    const lions = build(preset('alhambra-lions'));
    near(least(lions, /^cube$/, ([, y]) => y), 1.69, 'height of the neck');
    near(tall(lions, /^cube$/), 1.65, 'height of the cube');
    near(half(lions, /^cube$/), 1.47, 'half its width');
    near(tall(lions, /^abacus\/torus/), 0.294, 'height of the round');
    near(half(lions, /^abacus\/torus/), 1.73, 'half its width');
    near(half(lions, /^abacus\/flat-4/), 1.95, 'half the width at the top');
    const [x, y] = middle(part(lions, 'cube/00/eye-outer'));
    near(x, 1.24, 'eye of the scroll, from the middle');
    near(y - 1.69, 0.58, 'eye of the scroll, from the foot of the cube');
  });

  it('the capital of the Court of the Fish Pond, no. 1', () => {
    const niches = build(preset('alhambra-niches'));
    const low = (name: RegExp) => least(niches, name, ([, y]) => y);
    near(half(niches, /^niches\.neck\/column/), 1.03, 'half the width of the neck');
    near(half(niches, /^niches\.tiers\.0\/sill/), 1.115, 'half its width where the legs stand on it');
    near(low(/^niches\.tiers\.0\/leg/), 0.92, 'feet of the first tier');
    near(low(/^niches\.tiers\.1\/leg/), 1.475, 'feet of the second tier');
    near(low(/^niches\.face\/side/), 1.99, 'feet of the third tier');
    near(low(/^niches\.tiers\.3\/niche/), 1.99, 'feet of the legs that run up through the fourth');
    near(most(niches, /^niches\.face\/side/, ([, y]) => y), 3.09, 'top of the block');
    near(half(niches, /^niches\.face\/side/), 1.58, 'half the width of the block');
    near(half(niches, /^abacus\/torus/), 1.75, 'half the width of the round');
    near(half(niches, /^abacus\/flat-3/), 1.98, 'half the width at the top');
    // The face of the block: where its openings are, and up to where.
    const front = points(part(niches, 'niches.face/side-03')).filter(([, , z]) => z > 1.58);
    const open = (x: number) => Math.min(...front.filter((point) => Math.abs(point[0] - x) < 0.005).map(([, y]) => y));
    near(open(0), 2.47, 'point of the arch in the middle');
    for (const way of [-1, 1]) near(open(0.746 * way), 2.9, 'points of the tall arches');
    // Two legs hang between any two columns, with a small niche between them. That is from the other drawing, for the plate has a single leg there.
    expect(named(niches, /^niches\.neck\/column/)).toHaveLength(8);
    expect(named(niches, /^niches\.tiers\.0\/sill/)).toHaveLength(8);
  });
});
