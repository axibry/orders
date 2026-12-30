// Peoples who never were. Whatever a number makes up has to stand, and to follow the habits of its people.
import { describe, expect, it } from 'vitest';
import { build, storeysOf } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { findsOf, found, lostCapital, peopleOf, periods } from '../src/model/invent.ts';
import { readPreset, type Preset } from '../src/model/preset.ts';

const upTo = (last: number) => Array.from({ length: last }, (_, i) => i + 1);
/** A preset, and all that it stands on, from the top down. */
const storeys = (preset: Preset | null): Preset[] => (preset ? [preset, ...storeys(preset.on)] : []);

// Together they have had every idea of what a capital is, every leaf and every ornament. `npm run orders -- fuzz lost:1..100` tries more.
it.each([1, 3, 5, 6, 10, 11, 37, 41, 42, 48, 66])('builds nothing that breaks or looks wrong: people %i', (seed) => {
  const wrong = periods.flatMap((period) => check(build(lostCapital(seed, period))).findings.flatMap(({ level, at, code }) => (level === 'note' ? [] : [`${period} ${at} ${code}`])));
  expect(wrong).toEqual([]);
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

  it('builds higher as time goes on', () => {
    const heights = periods.map((period) => build(lostCapital(17, period)).bearing.y);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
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
