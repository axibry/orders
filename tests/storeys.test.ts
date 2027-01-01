// Capitals on top of each other, bells that hang or wind, friezes and beads that are cut: what the lost civilizations are built from.
import { describe, expect, it } from 'vitest';
import { build } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import type { Point } from '../src/model/mesh.ts';
import { friezeSettings } from '../src/model/preset.ts';
import type { Raw } from '../src/model/settings.ts';
import { changed, codes, codesOnceMoved, highest, lowest, middle, most, named, part, points, preset } from './measure.ts';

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

  it('may reach out over it if it is no more than a slab', () => {
    const slab = { bell: null, bead: null, abacus: { plan: 'round', half: 1.6 } };
    expect(codes(build({ ...slab, on: drum }))).toEqual([]);
  });
});

describe('a bell', () => {
  it('that hangs is the same, upside down', () => {
    const [up, down] = [ends(cup), ends({ ...cup, hanging: true })];
    expect(down.low[1]).toBeCloseTo(1.2 - up.high[1], 5); // it stands on its lip
    expect(errors({ ...cup, hanging: true })).toEqual([]);
  });

  it('that hangs covers the shaft, even where it draws in above its lip', () => {
    // Once the shaft went up as far as the shoulder, and showed at the waist.
    const capital = build({ hanging: true, bead: null, bell: { height: 0.94, neck: 0.8, taper: 0.05, flare: 0.26, power: 5, bulge: 0.21, belly: 0.3 } });
    const [bell, shaft] = [part(capital, 'bell'), part(capital, 'neck')];
    const beside = points(bell).filter(([x, y, z]) => y < highest(shaft) && Math.hypot(x, z) > 0.1).map(([x, , z]) => Math.hypot(x, z)); // without the middle of its flat end
    expect(Math.min(...beside)).toBeGreaterThan(1);
  });

  it('can have a waist between its belly and its lip, which makes an S of its outline, and its leaves follow', () => {
    const bell = { height: 2, neck: 0.8, taper: 0, flare: 0.28, power: 5, bulge: 0.68, belly: 0.37 };
    const petals = { count: 16, share: 1, rise: 1, reach: 3, base: 1, widest: 0.97, tip: 1, thick: 0.05, turnStart: 0.97, turn: 0 };
    const [without, drawnIn] = [0, 0.2].map((waist) => build({ bell: { ...bell, waist }, bead: null, rings: [petals], abacus: { plan: 'round', half: 1.3 } }));
    const change = [0, 0.2, 0.37, 0.685, 1].map((share) => without.core.bell(share * 2) - drawnIn.core.bell(share * 2));
    [0, 0, 0, 0.2, 0].forEach((expected, i) => expect(change[i], `${i}`).toBeCloseTo(expected, 3)); // foot, belly and lip stay where they are
    expect(drawnIn.core.bell(1.6)).toBeLessThan(drawnIn.core.bell(2)); // so it turns out again at its lip
    expect(codes(drawnIn)).toEqual([]);
  });

  it('can have leaves that reach down from its lip to those that stand on it', () => {
    const both = (rise: number): Raw => ({ bell: { height: 1.2, neck: 0.86, taper: 0, flare: 0, bulge: 0.35 }, rings: [{ count: 8, rise: 0.45, turn: 0 }, { count: 8, rise, turn: 0, hanging: true }] });
    const { low, high } = ends(both(0.45), 'rings.1/leaf-00');
    expect(high[1]).toBeCloseTo(1.2, 2);
    expect(low[1]).toBeCloseTo(0.55 * 1.2, 2);
    expect(errors(both(0.45))).toEqual([]);
    expect(errors(both(0.7))).toEqual(['rings.1.rise rings-collide']);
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

  it('of stepped frets winds its hook clear of itself and of the stairs', () => {
    // No check would see that a closed solid crosses itself, so this counts how many pieces lie on each point of the sheet.
    const cross = ([ax, ay]: number[], [bx, by]: number[], [x, y]: number[]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    for (const stairs of [0, 1, 5, 8]) for (const legs of [2, 4, 7]) for (const thick of [0.3, 0.75]) {
      const [{ pieces: sheet }] = build({ bell: { height: 1 }, friezes: [{ kind: 'frets', stairs, legs, thick }] }).core.sheets;
      const cells = sheet.flatMap(({ at, rows }) => rows.slice(1).map((t, k) => [at(-1, rows[k]), at(1, rows[k]), at(1, t), at(-1, t)]));
      const [xs, ys] = [0, 1].map((q) => cells.flat().map((point) => point[q]));
      const along = (all: number[], t: number) => Math.min(...all) + t * (Math.max(...all) - Math.min(...all));
      const samples = Array.from({ length: 80 * 40 }, (_, i) => [along(xs, ((i % 80) + 0.513) / 80), along(ys, (Math.floor(i / 80) + 0.487) / 40)]);
      const covers = samples.map((point) => cells.filter((cell) => new Set(cell.map((corner, k) => Math.sign(cross(corner, cell[(k + 1) % 4], point)))).size === 1).length);
      const share = (many: number) => covers.filter((n) => n >= many).length / covers.length;
      expect(share(2), `${stairs} stairs, ${legs} legs, ${thick} thick`).toBeLessThan(0.004);
      expect(share(1)).toBeGreaterThan(0.2);
    }
  });

  it('can lie on a band of its own that stands out from the bell', () => {
    const capital = build({ bell: { height: 1, neck: 1, taper: 0, flare: 0 }, friezes: [{ kind: 'pearls', lift: 0.1 }] });
    expect(Math.max(...points(part(capital, 'friezes.0/ground')).map(([x, , z]) => Math.hypot(x, z)))).toBeCloseTo(1.1, 5);
    expect(codes(capital)).toEqual([]);
  });

  it('of pearls that lean is a rope, and does not reach round the corner of a slab', () => {
    const slab = (twist: number): Raw => ({ bell: { height: 1 }, abacus: { plan: 'square', half: 1.4, moldings: [{ type: 'flat', h: 0.3 }], frieze: { kind: 'pearls', count: 48, twist, relief: 0.04 } } });
    const lean = (twist: number) => { const all = points(named(build(slab(twist)), /^abacus\.frieze.*pearl/)[0].mesh).sort((a, b) => a[1] - b[1]); return Math.abs(all.at(-1)![0] - all[0][0]); };
    expect(lean(0)).toBeCloseTo(0, 2);
    expect(lean(1)).toBeGreaterThan(0.1);
    for (const twist of [-2, 1, 2]) {
      expect(most(build(slab(twist)), /^abacus\.frieze/, ([x, , z]) => Math.max(Math.abs(x), Math.abs(z))), `${twist}`).toBeLessThan(1.4 + 0.041);
      expect(errors(slab(twist))).toEqual([]);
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

it('puts reels between the pearls of a bead or of a band', () => {
  const kinds = (raw: Raw, name: RegExp) => named(build({ bell: { height: 1 }, ...raw }), name)
    .map(({ name, mesh }) => ({ reel: /reel/.test(name), at: (azimuth(middle(mesh)) + 360) % 360 })).sort((a, b) => a.at - b.at).map(({ reel }) => (reel ? 'o' : 'O')).join('');
  expect(kinds({ bead: { size: 0.15, cuts: 6, reels: 2 } }, /^bead\/(pearl|reel)/)).toMatch(/^(Ooo|ooO|oOo){6}$/);
  expect(kinds({ friezes: [{ kind: 'pearls', count: 6, reels: 1 }] }, /^friezes\.0\/\d+\/(pearl|reel)/)).toMatch(/^(Oo|oO){6}$/);
});

it('winds the horns of a bull round into those of a ram', () => {
  const capital = build(changed(preset('persian'), { 'creatures.coil': 1.2 }));
  expect(named(capital, /^creatures\/right\/front\/horn\/ridge-/).length).toBeGreaterThan(8);
  expect(named(capital, /^creatures\/right\/front\/ear/)).toHaveLength(0);
  expect(codes(capital)).toEqual([]);
});
