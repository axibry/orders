// Capitals on top of each other, bells that hang or wind, friezes and beads that are cut: what the lost civilizations are built from.
import { describe, expect, it } from 'vitest';
import { build } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import type { Point } from '../src/model/mesh.ts';
import { friezeSettings } from '../src/model/preset.ts';
import type { Raw } from '../src/model/settings.ts';
import { changed, codes, codesOnceMoved, highest, lowest, named, part, points, preset } from './measure.ts';

const errors = (raw: Raw) => check(build(raw)).findings.flatMap(({ level, at, code }) => (level === 'error' ? [`${at} ${code}`] : []));
const drum: Raw = { bell: { height: 0.5, neck: 1, taper: 0, flare: 0 }, bead: null };
const cup: Raw = { bell: { height: 1.2 }, rings: [{ count: 8, rise: 0.95 }] };
/** How far round the axis a point lies, in degrees. */
const azimuth = ([x, , z]: Point) => (Math.atan2(x, z) * 180) / Math.PI;
/** The highest and the lowest point of the middle of the first leaf. */
const ends = (raw: Raw, name = 'rings.0/leaf-00') => { const all = points(part(build(raw), name)).sort((a, b) => a[1] - b[1]); return { low: all[0], high: all.at(-1)! }; };

describe('a capital on another', () => {
  const capital = build({ ...cup, size: 0.8, on: drum });

  it('stands on its flat top, as large as it is told', () => {
    expect(capital.on!.bearing.y).toBeCloseTo(0.5, 6);
    const bell = part(capital, 'bell');
    const alone = part(build(cup), 'bell');
    expect(highest(bell) - lowest(bell)).toBeCloseTo(0.8 * (highest(alone) - lowest(alone)), 5);
    expect(capital.bearing.y).toBeGreaterThan(highest(bell));
    expect(lowest(part(capital, 'bead'))).toBeGreaterThan(0.5 - 1e-6);
    expect(errors({ ...cup, size: 0.8, on: drum })).toEqual([]);
  });

  it('has parts whose names say on what they are', () => {
    expect(named(capital, /^on\.bell$/)).toHaveLength(1);
    expect(named(capital, /^on\.rings/)).toHaveLength(0);
    expect(named(capital, /^rings\.0\/leaf/)).toHaveLength(8);
  });

  it('may not run into it, or be too wide for it', () => {
    expect(codesOnceMoved({ ...cup, on: { ...cup, abacus: 'round' } }, /^rings/, [0, -0.6, 0])).toContain('storeys-collide');
    expect(codes(build({ ...cup, size: 1.4, on: drum }))).toContain('overhang');
  });
});

describe('a bell', () => {
  it('that hangs is the same, upside down', () => {
    const [up, down] = [ends(cup), ends({ ...cup, hanging: true })];
    expect(down.low[1]).toBeCloseTo(1.2 - up.high[1], 5); // it stands on its lip
    expect(errors({ ...cup, hanging: true })).toEqual([]);
  });

  it('that winds takes its leaves along, but not its abacus', () => {
    const wound = { ...cup, bell: { height: 1.2, wind: 40 } };
    expect(azimuth(ends(wound).low)).toBeCloseTo(azimuth(ends(cup).low), 0);
    expect(azimuth(ends(wound).high) - azimuth(ends(cup).high)).toBeCloseTo(40 * 0.95, 0);
    expect(part(build(wound), 'abacus/flat-1').positions).toEqual(part(build(cup), 'abacus/flat-1').positions);
    expect(errors(wound)).toEqual([]);
  });

  it('cannot wind where stalks go up to the corners of the abacus, and says so', () => {
    expect(codes(build(changed(preset('corinthian'), { 'bell.wind': 30 })))).toContain('not-wound');
  });
});

describe('a frieze', () => {
  it.each(Object.keys(friezeSettings) as (keyof typeof friezeSettings)[])('of %s breaks at neither end of any slider', (kind) => {
    const broken = Object.entries(friezeSettings[kind]).flatMap(([key, [, least, most]]) =>
      [least, most].flatMap((value) => {
        const edges = key === 'from' || key === 'to' ? { from: 0, to: 1, border: 0 } : {}; // so that something is left between them
        return errors({ bell: { height: 1 }, friezes: [{ kind, ...edges, [key]: value }] }).map((error) => `${key}=${value}: ${error}`);
      }),
    );
    expect(broken).toEqual([]);
  });

  it('of stepped lozenges goes up in stairs, and never back down', () => {
    // Once they crossed over themselves at both ends. A closed solid can do that, so no check saw it.
    for (const stairs of [1, 2, 3, 6]) {
      const [lozenge] = named(build({ bell: { height: 1 }, friezes: [{ kind: 'lozenges', stairs, steps: 1 }] }), /^friezes\.0\/00\//);
      const rim = points(lozenge.mesh).filter((point) => azimuth(point) > 1).sort((a, b) => a[1] - b[1]);
      const middle = (rim[0][1] + rim.at(-1)![1]) / 2;
      const widths = rim.filter(([, y]) => y < middle).map(azimuth);
      expect(Math.max(...widths.slice(0, 4)), `${stairs} stairs`).toBeLessThan(Math.max(...widths.slice(-4)));
    }
  });

  it('may not run through leaves', () => {
    expect(codes(build({ ...cup, friezes: [{ kind: 'scales' }] }))).toContain('frieze-collides');
  });

  it('goes round a slab as well', () => {
    for (const plan of ['square', 'round', 'many']) expect(errors({ bell: { height: 1 }, abacus: { plan, half: 1.4, moldings: [{ type: 'flat', h: 0.3 }], frieze: { kind: 'scrolls' } } }), plan).toEqual([]);
  });
});

it('cuts beads into pearls, or into the strands of a rope', () => {
  const pearls = (bead: Raw) => named(build({ bell: { height: 1 }, bead }), /pearl/);
  expect(pearls({ size: 0.15, count: 2 })).toHaveLength(0);
  expect(pearls({ size: 0.15, count: 2, cuts: 30 })).toHaveLength(60);
  const across = ({ mesh }: { mesh: Parameters<typeof points>[0] }) => { const all = points(mesh).map(azimuth); return Math.max(...all) - Math.min(...all); };
  const [round, twisted] = [0, 1.2].map((twist) => across(pearls({ size: 0.15, cuts: 30, twist })[0]));
  expect(twisted).toBeGreaterThan(1.3 * round);
});

it('winds the horns of a bull round into those of a ram', () => {
  const capital = build(changed(preset('persian'), { 'creatures.coil': 1.2 }));
  expect(named(capital, /^creatures\/right\/front\/horn\/ridge-/).length).toBeGreaterThan(8);
  expect(named(capital, /^creatures\/right\/front\/ear/)).toHaveLength(0);
  expect(codes(capital)).toEqual([]);
});
