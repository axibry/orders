// Peoples who never were. Whatever a number makes up has to stand, and to follow the habits of its people.
import { describe, expect, it } from 'vitest';
import { build, storeysOf } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { findsOf, found, lostCapital, peopleOf, periods } from '../src/model/invent.ts';
import { readPreset, type Preset } from '../src/model/preset.ts';

const upTo = (last: number) => Array.from({ length: last }, (_, i) => i + 1);
/** A preset, and all that it stands on, from the top down. */
const storeys = (preset: Preset | null): Preset[] => (preset ? [preset, ...storeys(preset.on)] : []);
const endsWithTowers = (seed: number) => peopleOf(seed).habits.endsWith('they built towers.');
/** What it counts in. */
const numberOf = (seed: number) => 4 + ['fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'elevens', 'twelves', 'thirteens'].findIndex((word) => peopleOf(seed).habits.includes(`counted in ${word},`));
const endsPlainly = (seed: number) => peopleOf(seed).habits.includes('they gave up');

// Together they have had every idea of what a capital is, every leaf, arch and ornament, and everything that falls from a slab or grows on a casket. `npm run orders -- fuzz lost:1..100` tries more.
it.each([16, 22, 24, 26, 29, 30, 31, 32, 54, 96, 98, 114, 125, 225, 263, 275, 324, 396, 530, 1449])('starts low, builds towers only if that is its habit, and nothing that breaks or looks wrong: people %i', (seed) => {
  const built = periods.map((period) => build(lostCapital(seed, period)));
  const wrong = built.flatMap((capital, i) => check(capital).findings.flatMap(({ level, at, code }) => (level === 'note' ? [] : [`${periods[i]} ${at} ${code}`])));
  expect(wrong).toEqual([]);
  const [early, high, late] = built.map(({ bearing, neck }) => bearing.y - neck.y); // in neck radii: the Corinthian preset has 2.8
  expect(early).toBeLessThan(high);
  expect(high).toBeLessThan(3.6);
  if (endsWithTowers(seed)) expect(late).toBeGreaterThan(4);
  else expect(late).toBeLessThan(4);
});

// One for each idea of what a capital is, and for each thing that may be left of their carving: narrow leaves, their ornament, or nothing.
it.each([4, 18, 28, 35, 42, 48, 50, 88, 95, 102, 106, 107, 110, 111, 142, 151, 174, 185, 193, 195, 202, 212, 249, 271, 274, 328, 355, 357, 390, 429, 456, 466, 473, 484, 502, 526, 682, 715, 773, 862, 866, 925, 1478, 3057, 3112])('ends lower and plainer than it was at its height, if it gave up ornament: people %i', (seed) => {
  const [high, late] = (['high', 'late'] as const).map((period) => build(lostCapital(seed, period)));
  expect(check(late).findings.filter(({ level }) => level !== 'note')).toEqual([]);
  expect(late.bearing.y - late.neck.y).toBeLessThan(high.bearing.y - high.neck.y);

  const left = storeys(readPreset(lostCapital(seed, 'late')));
  expect(left.flatMap(({ rings, bead, echinus, abacus }) => [bead?.cuts, echinus?.eggs, abacus?.flower, abacus?.frieze, ...rings.flatMap(({ lobes, rib, rim }) => [lobes, rib, rim])]).filter(Boolean)).toEqual([]);
  expect(left.flatMap(({ friezes }) => friezes).length).toBe(/but their/.test(peopleOf(seed).habits) ? 1 : 0);
  expect(left.flatMap(({ niches, cube }) => [cube?.tongues, cube?.boughs, cube?.foliage, niches?.neck, niches?.face, ...(niches?.tiers ?? []).flatMap(({ foliage, rim }) => [foliage, rim])]).filter(Boolean)).toEqual([]);
  expect(left.flatMap(({ rings }) => rings).filter(({ count }) => count % numberOf(seed))).toEqual([]);
});

describe('a people', () => {
  it('never asks for more than a setting can give', () => {
    for (const seed of upTo(500)) for (const period of periods) expect(() => readPreset(lostCapital(seed, period)), `${seed} ${period}`).not.toThrow();
  });

  it('counts its leaves in one number, or by halves and quarters', () => {
    for (const seed of upTo(200)) {
      const counts = periods.slice(0, endsPlainly(seed) ? 2 : 3).flatMap((period) => storeys(readPreset(lostCapital(seed, period))).flatMap(({ rings }) => rings.map(({ count }) => count)));
      const most = Math.max(...counts);
      expect(counts.filter((count) => ![1, 2, 4].some((part) => count === Math.ceil(most / part))), peopleOf(seed).name).toEqual([]);
    }
  });

  it('has as many arches all round as it counts, or some times as many', () => {
    const builders = upTo(400).filter((seed) => peopleOf(seed).habits.includes('arch upon arch'));
    expect(builders.length).toBeGreaterThan(20);
    for (const seed of builders) for (const period of periods) for (const { niches } of storeys(readPreset(lostCapital(seed, period)))) {
      if (niches?.plan === 'rings') expect((niches.sides * niches.count) % numberOf(seed), `${seed} ${period}`).toBe(0);
    }
  });

  it('begins with the bare idea, and carves more as time goes on', () => {
    const carved = periods.map((period) => upTo(200).map((seed) =>
      storeys(readPreset(lostCapital(seed, period))).reduce((sum, { rings, friezes, bead, echinus, niches, cube, volutes, creatures, abacus }) =>
        sum + rings.length + friezes.length + [bead?.cuts, echinus?.eggs, volutes, creatures, abacus?.flower, abacus?.frieze, cube?.tongues, cube?.boughs, cube?.foliage, niches?.face, ...[niches?.neck, ...(niches?.tiers ?? [])].map((part) => part?.foliage)].filter(Boolean).length, 0)));
    expect(Math.max(...carved[0])).toBe(1);
    const [early, high, late] = carved.map((all) => all.reduce((sum, n) => sum + n) / all.length);
    expect(high).toBeGreaterThan(early + 1.5);
    expect(late).toBeGreaterThan(high + 1.5);
    for (const seed of upTo(200)) for (const { bell, rings } of storeys(readPreset(lostCapital(seed, 'early')))) {
      expect([bell?.wind, ...rings.flatMap(({ lobes, rib, rim }) => [lobes, rib, rim])].filter(Boolean), peopleOf(seed).name).toEqual([]);
    }
  });

  it.each([['with towers', endsWithTowers], ['plainly', endsPlainly]])('ends %s one time in ten, or nobody would marvel at it', (_, ends) => {
    const share = upTo(3000).filter(ends).length / 3000;
    expect(share).toBeGreaterThan(0.08);
    expect(share).toBeLessThan(0.12);
  });

  it('has a name, and so has everything it built', () => {
    expect(peopleOf(17)).toEqual({ seed: 17, name: 'Haluket', habits: expect.stringMatching(/^To them a capital was a bell that hangs from a cord\. They counted in eights, .*\.$/) });
    expect(findsOf(17).map(({ name }) => name)).toEqual(['lost:17-early', 'lost:17-high', 'lost:17-late']);
    expect(found('lost:17-late')).toEqual(lostCapital(17, 'late'));
    for (const name of ['lost:17', 'lost:17-lately', 'lost:-early', 'corinthian', 'constructor']) expect(found(name), name).toBeUndefined();
  });
});

it('keeps what they built apart from what it stands on', () => {
  const late = build(lostCapital(17, 'late'));
  const parts = storeysOf(late).map(({ capital }) => capital.bench.length);
  expect(parts.length).toBeGreaterThan(1);
  expect(parts.reduce((sum, n) => sum + n)).toBe(late.parts.length);
});
