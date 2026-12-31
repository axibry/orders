// What falls from an abacus: leaves, scrolls and posts. And whether stone would bear it.
import { describe, expect, it } from 'vitest';
import { build } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { fallSettings, readPreset } from '../src/model/preset.ts';
import type { Raw } from '../src/model/settings.ts';
import { changed, codes, codesOnceMoved, highest, lowest, named, part, points, preset } from './measure.ts';

/** A pot, a neck, and a square slab from which something falls. */
const pot: Raw = { bell: { height: 0.8, neck: 0.86, taper: 0, flare: 0, bulge: 0.4, belly: 0.5 } };
const neck: Raw = { bell: null, bead: null, abacus: { plan: 'round', half: 0.72, moldings: [{ type: 'flat', h: 0.4 }] } };
const slab = (half: number, falls: Raw): Raw => ({ bell: null, bead: null, abacus: { plan: 'square', half, moldings: [{ type: 'flat', h: 0.3 }], falls } });
const under = (falls: Raw): Raw => ({ ...slab(1.3, falls), on: { ...neck, on: pot } });
const errors = (raw: Raw) => check(build(raw)).findings.flatMap(({ level, at, code }) => (level === 'error' ? [`${at} ${code}`] : []));
const kinds = Object.keys(fallSettings) as (keyof typeof fallSettings)[];
const drops = { leaves: 0.7, scrolls: 0.8, posts: 0.4 };
const underside = 1.2; // of the slab

describe('what falls from an abacus', () => {
  it.each(kinds)('starts at its underside and ends where it is told: %s', (kind) => {
    const capital = build(under({ kind, drop: drops[kind] }));
    const all = named(capital, /^falls\//).map(({ mesh }) => mesh);
    expect(Math.max(...all.map(highest))).toBeCloseTo(underside, 5);
    expect(Math.min(...all.map(lowest))).toBeCloseTo(underside - drops[kind], 2);
    expect(codes(capital)).toEqual([]);
  });

  it('may be leaves with lobes, one at each corner', () => {
    const leaves = (settings: Raw) => build(under({ kind: 'leaves', drop: 0.7, ...settings }));
    expect(new Set(named(leaves({ lobes: 2 }), /^falls\/leaf/).map(({ name }) => name.split('/')[1])).size).toBe(4);
    expect(codes(leaves({ lobes: 3, leaflets: 4 }))).toEqual([]);
    const [x, , z] = points(part(leaves({}), 'falls/leaf-0')).sort((a, b) => a[1] - b[1])[0]; // its tip
    expect(Math.abs(x)).toBeCloseTo(Math.abs(z), 2);
  });

  it('ends where it is told even if it does not turn, but leans in with the shoulder of a pot', () => {
    const wrong = [0, 2].flatMap((lobes) => [0.5, 0.65, 0.8, 0.9].flatMap((drop) => errors(under({ kind: 'leaves', drop, lobes, turn: 0 })).map((error) => `${lobes} lobes, drop ${drop}: ${error}`)));
    expect(wrong).toEqual([]);
  });

  it('has a wall of stone behind it, so that nothing breaks off', () => {
    for (const kind of ['leaves', 'scrolls'] as const) {
      const [shallow, deep] = [0.15, 0.6].map((deep) => Math.min(...named(build(under({ kind, drop: drops[kind], deep })), /^falls\//).flatMap(({ mesh }) => points(mesh).map(([x, , z]) => Math.hypot(x, z)))));
      expect(shallow - deep, kind).toBeGreaterThan(0.2);
    }
  });

  it('may be scrolls, of which two meet at each corner without a gap', () => {
    const capital = build(under({ kind: 'scrolls', drop: 0.8 }));
    expect(new Set(named(capital, /^falls\/scroll/).map(({ name }) => name.split('/')[1])).size).toBe(8);
    const furthest = (name: RegExp, way: (x: number, z: number) => number) => Math.max(...named(capital, name).flatMap(({ mesh }) => points(mesh).map(([x, , z]) => way(x, z))));
    expect(furthest(/^falls\/scroll-0\//, (x) => x)).toBeCloseTo(furthest(/^falls\/scroll-0\//, (_, z) => z), 0);
    expect(furthest(/^falls\//, (x, z) => Math.max(Math.abs(x), Math.abs(z)))).toBeLessThan(1.3 + 0.08); // the bands stand out a little
  });

  it('needs the corners of a square for scrolls and posts', () => {
    for (const kind of ['scrolls', 'posts']) expect(() => readPreset({ abacus: { plan: 'round', falls: { kind } } }), kind).toThrow('abacus.falls');
    expect(errors({ bell: { height: 1.2, neck: 0.8 }, abacus: { plan: 'round', half: 1.4, moldings: [{ type: 'flat', h: 0.3 }], falls: { kind: 'leaves', drop: 0.6 } } })).toEqual([]);
  });

  it.each(kinds)('breaks at neither end of any slider: %s', (kind) => {
    const stem: Raw = { bell: { height: 3, neck: 0.8, taper: 0, flare: 0 }, bead: null }; // too narrow and too high to be in the way
    const broken = Object.entries(fallSettings[kind]).flatMap(([key, [, least, most]]) =>
      [least, most].flatMap((value) => errors({ ...slab(1.9, { kind, [key]: value }), on: stem }).map((error) => `${key}=${value}: ${error}`)),
    );
    expect(broken).toEqual([]);
  });

  it('may touch what it stands on, but what it falls over may not come through its face', () => {
    for (const kind of ['leaves', 'scrolls'] as const) expect(codesOnceMoved(under({ kind, drop: drops[kind] }), /^on\.on\.bell/, [1, 0, 0]), kind).toContain('falls-collide');
    expect(codes(build(preset('bedsa')))).toEqual([]); // whose posts stand on a plate
  });
});

describe('stone', () => {
  it('breaks where a thin leaf stands free for too long', () => {
    expect(codes(build(preset('crocket')))).not.toContain('too-thin');
    expect(codes(build(changed(preset('crocket'), { 'rings.0.thick': 0.035 })))).toContain('too-thin');
  });

  it('does not break where a thin leaf lies against the abacus', () => {
    const corners = preset('pergamene'); // whose upper leaves are thin and lie flat under it
    expect(codes(build(corners))).not.toContain('too-thin');
    expect(codes(build({ ...corners, abacus: null }))).toContain('too-thin');
  });
});
