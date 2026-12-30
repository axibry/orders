// Volutes, and what they are attached to. Everything is measured on the finished meshes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { build, type Capital } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { cuts, merge, type Mesh, type Part, type Point } from '../src/model/mesh.ts';
import { withSetting, type Raw } from '../src/model/settings.ts';

const preset = (name: string): Raw => JSON.parse(readFileSync(new URL(`../presets/${name}.json`, import.meta.url), 'utf8'));
const [aeolic, ionic, corinthian, pergamene, tower] = ['aeolic', 'ionic', 'corinthian', 'pergamene', 'tower-of-the-winds'].map(preset);

const named = ({ parts }: Capital, name: RegExp) => parts.filter((part) => name.test(part.name));
const part = (capital: Capital, name: string) => capital.parts.find((part) => part.name === name)!.mesh;
const points = ({ positions }: Mesh) => Array.from({ length: positions.length / 3 }, (_, i) => [...positions.subarray(3 * i, 3 * i + 3)] as Point);
const highest = (mesh: Mesh) => Math.max(...points(mesh).map(([, y]) => y));
const lowest = (mesh: Mesh) => Math.min(...points(mesh).map(([, y]) => y));
const middle = (mesh: Mesh) => { const all = points(mesh); return [0, 1, 2].map((q) => all.reduce((sum, point) => sum + point[q], 0) / all.length) as Point; };
const codes = (capital: Capital) => check(capital).findings.map(({ code }) => code);
const changed = (raw: Raw, settings: Record<string, number>) => Object.entries(settings).reduce((raw, [path, value]) => withSetting(raw, path, value), raw);

describe('a volute', () => {
  const capital = build(aeolic);
  const { radius, turns, power, eye: share } = aeolic.volutes as Record<string, number>;
  const eye = middle(part(capital, 'volutes/front/right/eye'));
  /** Where a level line from the eye to the right crosses the raised edge, just above the ground of it: both sides of each turn, from the outside in. */
  const crossed = (() => {
    const edge = part(capital, 'volutes/front/right/edge-1');
    const z = capital.preset.block!.deep + 0.002;
    const ray = { positions: new Float32Array([eye[0], eye[1], z, eye[0] + 9, eye[1], z, eye[0] + 9, eye[1] + 1e-4, z]), indices: new Uint32Array([0, 1, 2]) } as Mesh;
    const found = cuts(ray, edge).map(([x]) => x - eye[0]).sort((a, b) => b - a);
    const sides = found.filter((r, i) => !i || found[i - 1] - r > 1e-3);
    return Array.from({ length: sides.length / 2 }, (_, i) => ({ outer: sides[2 * i], width: sides[2 * i] - sides[2 * i + 1] }));
  })();

  it('winds by the formula of the roadmap, r = eye + (radius - eye) (1 - t)^power', () => {
    const hub = share * radius;
    const at = (t: number) => hub + (radius - hub) * Math.max(0, 1 - t) ** power; // t is 0 at the outer end and 1 at the eye
    const first = 1 - ((crossed[0].outer - hub) / (radius - hub)) ** (1 / power); // how far along the first crossing is
    expect(crossed.length).toBeGreaterThanOrEqual(3);
    expect(crossed[1].outer).toBeCloseTo(at(first + 1 / turns), 2);
    expect(crossed[2].outer).toBeCloseTo(at(first + 2 / turns), 2);
  });

  it('has a raised edge that narrows on the way in, by a spiral of its own', () => {
    expect(crossed[1].width).toBeLessThan(0.85 * crossed[0].width);
    expect(crossed[2].width).toBeLessThan(0.85 * crossed[1].width);
    const shares = crossed.map(({ outer, width }) => width / outer);
    expect(shares[2]).toBeGreaterThan(1.3 * shares[0]); // a scaled copy of the volute would keep its share
  });
});

describe('the three ways to attach volutes', () => {
  it('Aeolic ones stand apart, and the beam lies on the palmette between them', () => {
    const capital = build(aeolic);
    const { bearing, volutes } = check(capital);
    expect(highest(part(capital, 'block/ground'))).toBeCloseTo(bearing.y, 5); // it stands behind the leaves of the palmette
    expect(volutes!.top).toBeLessThan(bearing.y - 0.1);
    const [left, right] = ['left', 'right'].map((side) => points(part(capital, `volutes/front/${side}/channel`)).map(([x]) => x));
    expect(Math.max(...left)).toBeLessThan(0);
    expect(Math.min(...right)).toBeGreaterThan(0);
  });

  it.each<[string, Record<string, number>]>([
    ['begin low and far apart', { 'volutes.turns': 1.25, 'volutes.power': 3.4, 'volutes.gap': 0.3 }],
    ['have a wide edge and a narrow foot', { 'volutes.power': 3.4, 'volutes.edge': 0.2, 'block.half': 0.5 }],
  ])('Aeolic ones do not sag below their foot when they %s', (_, settings) => {
    const capital = build(changed(aeolic, settings));
    expect(lowest(merge(named(capital, /^volutes\/front/).map(({ mesh }) => mesh)))).toBeGreaterThan(lowest(part(capital, 'block')) - 1e-3);
    expect(codes(capital)).toEqual(['foot-widened']);
  });

  it('Ionic ones are the two ends of one band, under a cushion of eggs', () => {
    const capital = build(ionic);
    const [eyes, xs] = [points(part(capital, 'volutes/front/eye')), points(part(capital, 'volutes/front/channel'))].map((all) => all.map(([x]) => x));
    expect(Math.min(...xs)).toBeCloseTo(-Math.max(...xs), 5);
    expect(xs.some((x) => Math.abs(x) < 1e-6)).toBe(true); // it runs across the middle
    expect(new Set(eyes.map(Math.sign))).toEqual(new Set([-1, 1]));
    expect(new Set(named(capital, /^echinus\/egg-\d+/).map(({ name }) => /egg-\d+/.exec(name)![0])).size).toBe(22);
  });

  it('eggs, shells and darts end level with the top of their cushion, however large they are', () => {
    const capital = build({ bell: null, echinus: { height: 0.44, out: 0.3, eggs: 6 }, abacus: 'square' });
    expect(highest(merge(named(capital, /^echinus\//).map(({ mesh }) => mesh)))).toBeCloseTo(highest(part(capital, 'echinus')), 5);
  });

  it('Corinthian ones spring from eight stalks, and two meet under each corner of the abacus', () => {
    const capital = build(corinthian);
    const eyes = named(capital, /^volutes\/stalk-\d\/volute\/eye$/).map(({ mesh }) => middle(mesh));
    const quarter = Math.PI / 2;
    const corners = eyes.map(([x, , z]) => Math.round((Math.atan2(x, z) - quarter / 2) / quarter + 4) % 4);
    expect(corners.sort()).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(named(capital, /^volutes\/stalk-\d\/helix\/eye$/)).toHaveLength(8);
  });
});

describe('the Corinthian capital', () => {
  const capital = build(corinthian);

  it('has two rings of eight leaves, half a step apart', () => {
    /** Angle of the first leaf of a ring, from its foot. */
    const [upper, lower] = capital.rings.map(({ parts, ring }) => {
      expect(new Set(parts.map(({ group }) => group)).size).toBe(8);
      const own = merge(parts.filter(({ group }) => group === parts[0].group).map(({ mesh }) => mesh));
      const [x, , z] = middle(own);
      return Math.atan2(x, z) / ((2 * Math.PI) / ring.count);
    });
    expect(lower - upper).toBeCloseTo(0.5, 3);
  });

  it('has an abacus that curves in between its corners, with a flower on each side', () => {
    const top = points(merge(named(capital, /^abacus\/ovolo-3$/).map(({ mesh }) => mesh)));
    const corner = Math.max(...top.map(([x]) => x));
    const side = Math.max(...top.filter(([, , z]) => Math.abs(z) < 0.02).map(([x]) => x));
    expect(corner - side).toBeGreaterThan(0.3);
    const flowers = named(capital, /^abacus\/flower-\d\/button$/).map(({ mesh }) => middle(mesh));
    expect(flowers).toHaveLength(4);
    for (const [x, , z] of flowers) expect(Math.min(Math.abs(x), Math.abs(z))).toBeLessThan(0.01);
  });
});

describe('choices', () => {
  // Each of these is made of what other presets have. None needs code of its own.
  const mixes: Record<string, Raw> = {
    'Ionic volutes and eggs above the leaves of a Corinthian capital': { ...ionic, bell: corinthian.bell, rings: (corinthian.rings as Raw[]).map((ring) => ({ ...ring, rise: 0.8 * (ring.rise as number) })) },
    'Corinthian volutes above plain leaves, under a square abacus': { ...corinthian, rings: [{ count: 16, offset: 0.5, rise: 0.5, turnStart: 0.6, turn: 150, reach: 2 }, { count: 16, rise: 0.32, turnStart: 0.55, turn: 150, reach: 2 }], abacus: pergamene.abacus },
    'Leaves of the Tower of the Winds under a concave abacus with flowers': { ...tower, abacus: corinthian.abacus },
    'Pergamene leaves under a cushion of eggs': { ...pergamene, echinus: ionic.echinus },
    'A bare block under a square abacus': { core: 'oblong', bell: null },
  };
  it.each(Object.entries(mixes))('%s', (_, raw) => {
    expect(check(build(raw)).findings.filter(({ level }) => level === 'error')).toEqual([]);
  });

  it('make volutes smaller where there is no room for them, and say so', () => {
    const { volutes, findings } = check(build(withSetting(ionic, 'volutes.radius', 1.6)));
    expect(volutes!.radius.built).toBeLessThan(1);
    expect(findings.map(({ code }) => code)).toEqual(['volutes-shrunk']);
    expect(codes(build(withSetting(corinthian, 'abacus.flower.size', 0.5)))).toContain('flower-shrunk');
    expect(codes(build(withSetting(corinthian, 'volutes.helix', 1.2)))).toEqual(['helix-shrunk']);
    expect(codes(build(withSetting(aeolic, 'block.half', 2.5)))).toEqual(['foot-narrowed']);
    expect(codes(build(changed(corinthian, { 'abacus.half': 1.9, 'abacus.curve': 0.6 })))).toEqual(['corners-cut']);
  });
});

describe('checks of volutes', () => {
  /** Move some parts of a sound capital, to prove that the check for it works. */
  const moved = (raw: Raw, which: RegExp, by: Point) => {
    const capital = build(raw);
    for (const { mesh } of named(capital, which) as Part[]) mesh.positions.forEach((x, k) => (mesh.positions[k] = x + by[k % 3]));
    return codes(capital);
  };
  it.each<[string, Raw, RegExp, Point, string]>([
    ['one that runs into the other', aeolic, /^volutes\/front\/right\//, [-0.5, 0, 0], 'volutes-collide'],
    ['some that rise into the abacus', ionic, /^volutes\/(front|back)\//, [0, 0.1, 0], 'through-abacus'],
    ['some that hang into the leaves', preset('aeolic-leaves'), /^volutes\//, [0, -0.3, 0], 'volutes-in-leaves'],
    ['eggs that come out through a volute', ionic, /^echinus\//, [0, 0, 0.4], 'volutes-pierced'],
    ['one that disappears in the bell', corinthian, /^volutes\/stalk-0\/volute\//, [0, 0, -0.5], 'volutes-in-bell'],
    ['one that sticks out from under the abacus', corinthian, /^volutes\/stalk-0\/volute\//, [0.4, 0, 0.4], 'volutes-past-abacus'],
    ['a leaf in the way of the beam', aeolic, /^volutes\/front\/palmette\/leaf-2$/, [0, 0.1, 0], 'above-top'],
  ])('see %s', (_, raw, which, by, code) => {
    expect(codes(build(raw))).not.toContain(code);
    expect(moved(raw, which, by)).toContain(code);
  });
});
