// Creatures, and what they carry. Everything is measured on the finished meshes.
import { describe, expect, it } from 'vitest';
import { build } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { lineThrough, type Flat } from '../src/model/flat.ts';
import { fringe } from '../src/model/hair.ts';
import { merge, type Point } from '../src/model/mesh.ts';
import { readPreset } from '../src/model/preset.ts';
import type { Raw } from '../src/model/settings.ts';
import { changed, codes, codesOnceMoved, highest, lowest, middle, named, part, points, preset } from './measure.ts';

const [persian, mixed] = ['persian', 'persian-leaves'].map(preset);

describe('the double bull', () => {
  const capital = build(persian);
  const { bearing, creatures } = check(capital);

  it('is two bulls, of which one is the mirror image of the other', () => {
    const [left, right] = ['left', 'right'].map((side) => named(capital, new RegExp(`^creatures/${side}/`)));
    expect(right.length).toBeGreaterThan(100);
    expect(left.map(({ name }) => name.replace('left', 'right')).sort()).toEqual(right.map(({ name }) => name).sort());
    const box = (name: string, turn: number) => { const all = points(part(capital, name)).map(([x, y, z]) => [turn * x, y, z]); return [0, 1, 2].flatMap((q) => [Math.min(...all.map((p) => p[q])), Math.max(...all.map((p) => p[q]))]); };
    for (const name of ['head', 'collar', 'front/leg', 'front/eye/iris', 'back/horn']) {
      box(`creatures/left/${name}`, -1).forEach((edge, i) => expect(edge, name).toBeCloseTo(box(`creatures/right/${name}`, 1)[i], 5));
    }
  });

  it('carries the beam on its back, between the two heads', () => {
    const bed = points(part(capital, 'creatures/trunk')).filter(([, y]) => Math.abs(y - bearing.y) < 1e-4);
    expect(Math.max(...bed.map(([x]) => x))).toBeGreaterThan(0.95 * (bearing.width / 2));
    expect(Math.max(...bed.map(([, , z]) => z))).toBeGreaterThan(0.95 * (bearing.depth / 2));
    const above = points(merge(named(capital, /^creatures\/right\//).map(({ mesh }) => mesh))).filter(([, y]) => y > bearing.y + 1e-3);
    expect(Math.min(...above.map(([x]) => x))).toBeGreaterThan(bearing.width / 2);
    expect(creatures!.top).toBeGreaterThan(bearing.y + 1);
  });

  it.each([['persian', persian, 0], ['persian-leaves', mixed, 1.9 + 0.3]])('lies on its knees and hooves: %s', (_, raw, foot) => {
    const capital = build(raw);
    for (const name of ['left/front/leg', 'right/front/hoof', 'right/back/leg']) expect(lowest(part(capital, `creatures/${name}`)), name).toBeCloseTo(foot, 5);
    expect(check(capital).creatures!.bottom).toBeCloseTo(foot, 5);
  });

  it('stands on flat soles, or the panel behind them would show below', () => {
    const [sole, panel] = ['hoof', 'belly'].map((name) => points(part(capital, `creatures/${name === 'hoof' ? 'right/' : ''}front/${name}`)).filter(([, y]) => y < 1e-4));
    expect(Math.max(...sole.map(([, , z]) => z))).toBeGreaterThan(Math.max(...panel.map(([, , z]) => z)));
  });

  it('is shaded with lines that run on through its middle without a kink', () => {
    const { positions, rulings, indices } = part(capital, 'creatures/trunk');
    const slopes: number[] = [];
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [...indices.subarray(i, i + 3)].map((v) => [positions[3 * v], positions[3 * v + 1], rulings[3 * v]]);
      const inside = [a, b, c].filter(([x]) => Math.abs(x) < 1e-6).length;
      if (!inside || inside === 3 || a[1] < 0.5 || a[1] > 1.5) continue; // away from the middle, of the lid between the halves, or turned from the viewer
      const [[x0, y0, r0], [x1, y1, r1]] = [b, c].map((point) => point.map((n, q) => n - a[q]));
      slopes.push(Math.abs((r0 * y1 - y0 * r1) / (x0 * r1 - r0 * x1))); // of a line on which the ruling stays the same
    }
    expect(slopes.length).toBeGreaterThan(20);
    expect(Math.max(...slopes)).toBeLessThan(0.004);
  });

  it('fills the place of its block: the height makes it larger, the width moves the two apart, the depth makes it thicker', () => {
    const leg = (settings: Record<string, number>) => points(part(build(changed(persian, settings)), 'creatures/right/front/leg'));
    const as = leg({});
    leg({ 'block.height': 3.34, 'block.half': 1.16, 'block.deep': 1.72 }).forEach((p, i) => p.forEach((x, q) => expect(x).toBeCloseTo(2 * as[i][q], 4)));
    leg({ 'block.half': 0.78 }).forEach((p, i) => p.forEach((x, q) => expect(x).toBeCloseTo(as[i][q] + (q ? 0 : 0.2), 4)));
    leg({ 'block.deep': 1.29 }).forEach((p, i) => p.forEach((x, q) => expect(x).toBeCloseTo(as[i][q] * (q < 2 ? 1 : 1.5), 4)));
  });

  it('has a straight back and belly, however far apart the two are', () => {
    const trunk = points(part(build(changed(persian, { 'block.height': 0.3, 'block.half': 2 })), 'creatures/trunk')).filter(([x]) => Math.abs(x) < 1.8);
    const size = 0.3 / 1.67;
    expect(Math.min(...trunk.map(([, y]) => y))).toBeGreaterThan(0.35 * size);
    expect(Math.max(...trunk.filter(([, , z]) => Math.abs(z) < 0.01).map(([, y]) => y))).toBeCloseTo(0.3, 4);
  });

  it('raises its head, lowers it, reaches out or leaves its horns off', () => {
    const top = (settings: Record<string, number>, name = 'head') => highest(part(build(changed(persian, settings)), `creatures/right/${name}`));
    expect(top({ 'creatures.rise': 1.4 })).toBeGreaterThan(top({}) + 0.4);
    expect(top({ 'creatures.rise': 0.7 })).toBeLessThan(top({}) - 0.3);
    const jaw = (tuck: number) => middle(part(build(changed(persian, { 'creatures.tuck': tuck })), 'creatures/right/jaw'))[0];
    expect(jaw(-20)).toBeGreaterThan(jaw(0) + 0.2);
    expect(named(build(changed(persian, { 'creatures.horns': 0, 'creatures.studs': 0, 'creatures.beard': 0 })), /horn|stud|beard/)).toEqual([]);
  });
});

describe('hair', () => {
  /** Twice the area between the sides of a lock, row by row. Where a lock is folded over, some of it is less than 0. */
  const areas = ({ at, rows }: ReturnType<typeof fringe>[number]) =>
    rows.slice(1).map((t, j) => {
      const [[a, b], [c, d]] = [[at(-1, rows[j]), at(1, rows[j])], [at(-1, t), at(1, t)]];
      return (d[0] - a[0]) * (c[1] - b[1]) - (d[1] - a[1]) * (c[0] - b[0]);
    });

  it('fans out where its locks would run into each other', () => {
    const corner = lineThrough([[0, 0], [0.5, 0.02], [0.9, 0.04], [1, 0], [1.02, -0.4], [1, -1]] as Flat[]); // round the locks, by a right angle
    const locks = fringe('lock', corner, 0, 1, 0.12, () => 0.5);
    expect(locks.length).toBeGreaterThan(8);
    for (const lock of locks) expect(Math.min(...areas(lock)), lock.name).toBeGreaterThan(-1e-6);
  });

  it('has narrow locks if it is short', () => {
    const count = (beard: number) => named(build(changed(persian, { 'creatures.locks': 0.25, 'creatures.beard': beard })), /^creatures\/right\/front\/beard-\d+$/).length;
    expect(count(0.12)).toBeGreaterThan(1.8 * count(0.4));
  });

  // Each of these once had locks that were folded over.
  it.each<[string, Raw]>([
    ['a short beard on a neck that reaches out', { tuck: -22.8, locks: 0.239, mane: 0.216, beard: 0.072 }],
    ['a long mane on a neck that reaches out', { rise: 0.823, tuck: -19.7, locks: 0.131, mane: 0.532, collar: 0.245 }],
    ['a long beard under a low head', { rise: 0.721, tuck: -7.4, locks: 0.08, mane: 0.138, beard: 0.55, collar: 0.334 }],
  ])('stays in order: %s', (_, look) => {
    expect(codes(build({ ...persian, creatures: { kind: 'bull', ...look } }))).toEqual([]);
  });
});

describe('choices', () => {
  it('need no more than one word, and bring their block along', () => {
    const { core, block, creatures } = readPreset({ creatures: 'bull' });
    expect({ core, kind: creatures?.kind }).toEqual({ core: 'oblong', kind: 'bull' });
    expect(block?.height).toBeGreaterThan(0);
  });

  it.each([
    [{ creatures: 'bull', volutes: 'apart' }, 'they stand where the volutes are'],
    [{ core: 'lathed', creatures: 'bull' }, 'they take the place of a block'],
    [{ creatures: 'pegasus' }, 'creatures.kind: expected "bull"'],
    [{ creatures: { kind: 'bull', hornes: 2 } }, 'did you mean horns?'],
  ])('says why %j cannot be built', (raw, why) => expect(() => readPreset(raw)).toThrow(why));

  it.each(['pergamene', 'palm', 'tower-of-the-winds', 'corinthian'])('put bulls above the leaves of any other capital: %s', (name) => {
    const { bell, bead, rings } = preset(name);
    expect(check(build({ ...mixed, bell, bead, rings })).findings.filter(({ level }) => level === 'error')).toEqual([]);
  });

  it('let an abacus lie in the saddle, if that is wide enough', () => {
    const raw = changed({ ...persian, abacus: 'oblong' }, { 'block.half': 1, 'abacus.half': 0.8, 'abacus.deep': 0.8 });
    expect(codes(build(raw))).toEqual([]);
    expect(codes(build(changed(raw, { 'abacus.half': 1.1 })))).toContain('creatures-in-abacus');
  });
});

describe('checks of creatures', () => {
  it.each<[string, RegExp, Point, string]>([
    ['a jaw that runs into the collar', /^creatures\/right\/(head|jaw)$/, [-0.3, 0, 0], 'creature-collides'],
    ['a head that hangs into a leg, not between the two', /^creatures\/right\/(head|jaw)$/, [0, -0.7, 0.3], 'creature-collides'],
    ['a horn in the way of the beam', /^creatures\/right\/front\/horn$/, [-2.6, 0, 0], 'above-top'],
  ])('see %s', (_, which, by, code) => {
    expect(codes(build(persian))).toEqual([]);
    expect(codesOnceMoved(persian, which, by)).toContain(code);
  });
});
