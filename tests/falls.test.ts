// What falls from an abacus: leaves, scrolls and posts. And whether stone would bear it.
import { describe, expect, it } from 'vitest';
import { build } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { fallSettings, readPreset } from '../src/model/preset.ts';
import type { Point } from '../src/model/mesh.ts';
import type { Raw } from '../src/model/settings.ts';
import { changed, codes, codesOnceMoved, crossing, highest, least, lowest, middle, most, named, part, points, preset } from './measure.ts';

/** A pot, a neck, and a square slab from which something falls. */
const pot: Raw = { bell: { height: 0.8, neck: 0.86, taper: 0, flare: 0, bulge: 0.4, belly: 0.5 } };
const neck: Raw = { bell: null, bead: null, abacus: { plan: 'round', half: 0.72, moldings: [{ type: 'flat', h: 0.4 }] } };
const slab = (half: number, falls: Raw): Raw => ({ bell: null, bead: null, abacus: { plan: 'square', half, moldings: [{ type: 'flat', h: 0.3 }], falls } });
const under = (falls: Raw): Raw => ({ ...slab(1.3, falls), on: { ...neck, on: pot } });
const errors = (raw: Raw) => check(build(raw)).findings.flatMap(({ level, at, code }) => (level === 'error' ? [`${at} ${code}`] : []));
const kinds = Object.keys(fallSettings) as (keyof typeof fallSettings)[];
const drops = { leaves: 0.7, scrolls: 0.8, posts: 0.4 };
const underside = 1.2; // of the slab
const fromAxis = ([x, , z]: Point) => Math.hypot(x, z);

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
      const [shallow, deep] = [0.15, 0.6].map((deep) => least(build(under({ kind, drop: drops[kind], deep })), /^falls\//, fromAxis));
      expect(shallow - deep, kind).toBeGreaterThan(0.2);
    }
  });

  describe('leaves that curl in along the corners', () => {
    const [rise, drop] = [0.4, 0.8];
    const capital = build(under({ kind: 'scrolls', drop, rise, inset: 0.05 }));
    const [face, spring] = [1.3 - 0.05, underside - rise];
    const heights = (from: number, to: number) => Array.from({ length: 12 }, (_, i) => from + ((i + 0.5) / 12) * (to - from));

    it('spring from the neck, two on each side', () => {
      expect(new Set(named(capital, /^falls\/scroll/).map(({ name }) => name.split('/')[1])).size).toBe(8);
      for (const [i, { mesh }] of named(capital, /^falls\/scroll-\d\/channel/).entries()) {
        const [root] = points(mesh).sort((a, b) => fromAxis(a) - fromAxis(b));
        expect(fromAxis(root), `scroll ${i}`).toBeLessThan(0.72); // the radius of the neck
      }
      expect(most(capital, /^falls\//, ([x, , z]) => Math.max(Math.abs(x), Math.abs(z)))).toBeLessThan(1.3 + 0.06); // what is carved stands out a little
    });

    it('make each corner solid all the way down, and leave the middle open', () => {
      // Once they fell in the middle and curled out toward the corner, which left a gap beside each of them.
      const eye = middle(part(capital, 'falls/scroll-0/eye'));
      for (const y of heights(eye[1], underside)) expect(Math.max(...crossing(capital, /^falls\//, y).map(([x, , z]) => Math.min(x, z))), `corner at ${y}`).toBeGreaterThan(face - 0.05);
      for (const y of heights(underside - drop, spring - 0.15)) expect(Math.min(...crossing(capital, /^falls\//, y).filter(([, , z]) => z > 1).map(([x]) => Math.abs(x))), `middle at ${y}`).toBeGreaterThan(0.3);
    });

    it('come down on the outside, and curl in from there', () => {
      const [x, y] = middle(part(capital, 'falls/scroll-0/eye'));
      const band = crossing(capital, /^falls\/scroll-0\/(channel|edge)/, (y + spring) / 2).filter(([, , z]) => z > 1).map(([x]) => x); // between the neck and the eye
      expect((Math.min(...band) + Math.max(...band)) / 2).toBeGreaterThan(x + 0.05);
    });

    it('can go without lobes, and without the spray between them', () => {
      const carved = (settings: Raw) => named(build(under({ kind: 'scrolls', drop, rise, ...settings })), /^falls\/(scroll-0\/lobe|side-0\/leaflet)/).map(({ name }) => name.split('/')[2].split('-')[0]);
      expect(carved({ lobes: 5, leaflets: 3 }).sort().join(' ')).toBe('leaflet leaflet leaflet lobe lobe lobe lobe lobe');
      expect(carved({ lobes: 0, leaflets: 0 })).toEqual([]);
    });

    it('fit slabs and necks of any width', () => {
      const wrong = [1.3, 1.6, 2].flatMap((half) => [0.7, 1].flatMap((neck) => [[0.2, 2.2], [1.2, 2.5]].flatMap(([rise, drop]) => {
        const stem: Raw = { bell: null, bead: null, abacus: { plan: 'round', half: neck, moldings: Array.from({ length: 5 }, () => ({ type: 'flat', h: 0.6 })) } };
        return errors({ ...slab(half, { kind: 'scrolls', rise, drop }), on: stem }).map((error) => `slab ${half}, neck ${neck}, rise ${rise}, drop ${drop}: ${error}`);
      })));
      expect(wrong).toEqual([]);
    });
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
