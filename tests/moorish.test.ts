// Capitals as in the Alhambra: tiers of niches, cubes that are rounded in below, ribbons and straps, and foliage that fills a field.
import { describe, expect, it } from 'vitest';
import { arabesque, within, type Field } from '../src/model/arabesque.ts';
import { build, type Capital } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import type { Flat, Piece } from '../src/model/flat.ts';
import { cubeSettings, boughSettings, foliageSettings, nicheSettings, readPreset, tongueSettings } from '../src/model/preset.ts';
import type { Raw } from '../src/model/settings.ts';
import { lattice } from '../src/model/straps.ts';
import { highest, least, lowest, middle, most, named, part, points, preset } from './measure.ts';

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

describe('niches', () => {
  const slab = { plan: 'square', half: 1.6 };
  const fans = { sides: 8, count: 2, panels: {}, foliage: {} };
  const wall = { sides: 4, count: 3, middle: 0.5, corner: 0.6, rise: 0.7, foils: 2, fold: 1, out: 0, height: 1, panels: {}, foliage: {} };
  const tier = (niche: object): Raw => ({ bell: null, niches: [niche], abacus: slab });

  it.each([['fans', fans], ['an upright wall', wall]])('break at neither end of any slider: %s', (_, niche) => {
    expect(broken(nicheSettings, (changed) => tier({ ...niche, ...changed }))).toEqual([]);
    for (const key of ['panels', 'foliage']) expect(broken(foliageSettings, (changed) => tier({ ...niche, [key]: changed })), key).toEqual([]);
  });

  it('fit any number of sides and arches', () => {
    for (const sides of [3, 4, 6, 12]) for (const count of [1, 2, 3, 6]) for (const corner of [0, 1]) for (const out of [0, 0.3]) {
      expect(errors(tier({ sides, count, corner, out, fold: 1, foils: 1 + (count % 3), columns: sides % 2 })), `${sides} sides, ${count} arches, corner ${corner}, out ${out}`).toEqual([]);
    }
  });

  it('lead from a round neck to a square slab, each tier from the edge of the one below', () => {
    const capital = build({ bell: null, bead: null, niches: [{ ...fans, step: 0.1, out: 0.2, plate: 0 }, { ...wall, step: 0.05, plate: 0 }], abacus: slab });
    const foot = ([x, y, z]: number[]) => (y < 1e-6 ? round([x, y, z]) : 0);
    expect(most(capital, /^niches\.0\/(side|column)/, foot) * Math.cos(Math.PI / 8)).toBeCloseTo(1.1, 2);
    expect(half(capital, /^niches\.0\/side/)).toBeCloseTo(1.3, 2);
    expect(half(capital, /^niches\.1\/side/)).toBeCloseTo(1.35, 2);
    expect(lowest(part(capital, 'niches.1/core'))).toBeCloseTo(highest(part(capital, 'niches.0/core')), 5);
  });

  it('may not be where a cube, a block or volutes are', () => {
    expect(() => readPreset({ niches: [{}], cube: {} })).toThrow(/Leave out one of the two/);
    expect(() => readPreset({ core: 'oblong', niches: [{}] })).toThrow(/no block or volutes/);
    expect(() => readPreset({ cube: {}, volutes: { attach: 'corner' } })).toThrow(/no block or volutes/);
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
});

describe('foliage', () => {
  const look = { size: 0.16, turns: 1.2, thick: 0.8, spray: 0, buds: 1, relief: 0.04 };
  const arch: Flat[] = [[-0.6, 0], [0.6, 0], [0.6, 0.5], ...Array.from({ length: 20 }, (_, i): Flat => [0.6 * Math.cos((Math.PI * (i + 1)) / 21), 0.5 + 0.6 * Math.sin((Math.PI * (i + 1)) / 21)]), [-0.6, 0.5]];
  const field: Field = { inside: within([arch]), low: 0, high: 1.1, half: 0.6, roots: [[0, 0]] };
  const outline = ({ at, rows }: Piece): Flat[] => rows.flatMap((t) => [-1, 0, 1].map((a) => at(a, t)));

  it.each([['curls', 0], ['sprays of three leaves', 3], ['sprays of six', 6]])('fills a field, alike on both sides, and stays in it: %s', (_, spray) => {
    const pieces = arabesque({ ...look, spray }, field);
    const all = pieces.flatMap(outline);
    for (const [x, y] of all) expect(field.inside(x, y)).toBeGreaterThan(-0.02);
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

  it('gets finer as its curls get smaller, and leaves out what would not fit', () => {
    const count = (size: number) => arabesque({ ...look, size }, field).filter(({ name }) => name.startsWith('eye-')).length;
    expect(count(0.08)).toBeGreaterThan(2 * count(0.16));
    expect(arabesque(look, { ...field, inside: () => 0.001 })).toEqual([]);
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
    [0.92, 0.545, 0.534, 1.09].forEach((high, k) => near(tall(niches, new RegExp(`^niches\\.${k}/core`)), high, `height of tier ${k}`));
    near(half(niches, /^niches\.3\/side/), 1.6, 'half the width of the block');
    near(half(niches, /^abacus\/torus/), 1.75, 'half the width of the round');
    near(half(niches, /^abacus\/flat-3/), 1.98, 'half the width at the top');
  });
});
