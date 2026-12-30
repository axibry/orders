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

// Together they have had every idea of what a capital is, every leaf and every ornament. `npm run orders -- fuzz lost:1..100` tries more.
it.each([3, 5, 10, 14, 19, 22, 29, 35, 93, 96, 102, 139, 155, 157])('starts low, builds towers only if that is its habit, and nothing that breaks or looks wrong: people %i', (seed) => {
  const built = periods.map((period) => build(lostCapital(seed, period)));
  const wrong = built.flatMap((capital, i) => check(capital).findings.flatMap(({ level, at, code }) => (level === 'note' ? [] : [`${periods[i]} ${at} ${code}`])));
  expect(wrong).toEqual([]);
  const [early, high, late] = built.map(({ bearing, neck }) => bearing.y - neck.y); // in neck radii: the Corinthian preset has 2.8
  expect(early).toBeLessThan(high);
  expect(high).toBeLessThan(3.6);
  if (endsWithTowers(seed)) expect(late).toBeGreaterThan(4);
  else expect(late).toBeLessThan(4);
});

describe('a people', () => {
  it('never asks for more than a setting can give', () => {
    for (const seed of upTo(500)) for (const period of periods) expect(() => readPreset(lostCapital(seed, period)), `${seed} ${period}`).not.toThrow();
  });

  it('counts its leaves in one number, or by halves', () => {
    for (const seed of upTo(200)) {
      const counts = periods.flatMap((period) => storeys(readPreset(lostCapital(seed, period))).flatMap(({ rings }) => rings.map(({ count }) => count)));
      const most = Math.max(...counts);
      expect(counts.filter((count) => count !== most && count !== Math.ceil(most / 2)), peopleOf(seed).name).toEqual([]);
    }
  });

  it('begins with the bare idea, and carves more as time goes on', () => {
    const carved = periods.map((period) => upTo(200).map((seed) =>
      storeys(readPreset(lostCapital(seed, period))).reduce((sum, { rings, friezes, bead, echinus, volutes, creatures, abacus }) =>
        sum + rings.length + friezes.length + [bead?.cuts, echinus?.eggs, volutes, creatures, abacus?.flower, abacus?.frieze].filter(Boolean).length, 0)));
    expect(Math.max(...carved[0])).toBe(1);
    const [early, high, late] = carved.map((all) => all.reduce((sum, n) => sum + n) / all.length);
    expect(high).toBeGreaterThan(early + 1.5);
    expect(late).toBeGreaterThan(high + 1.5);
    for (const seed of upTo(200)) for (const { bell, rings } of storeys(readPreset(lostCapital(seed, 'early')))) {
      expect([bell?.wind, ...rings.flatMap(({ lobes, rib, rim }) => [lobes, rib, rim])].filter(Boolean), peopleOf(seed).name).toEqual([]);
    }
  });

  it('ends with towers one time in ten, or nobody would marvel at them', () => {
    const share = upTo(3000).filter(endsWithTowers).length / 3000;
    expect(share).toBeGreaterThan(0.08);
    expect(share).toBeLessThan(0.12);
  });

  it('has a name, and so has everything it built', () => {
    expect(peopleOf(17)).toEqual({ seed: 17, name: 'Haluket', habits: expect.stringMatching(/^To them a capital was a cup of leaves\. They counted in eights, .*\.$/) });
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
