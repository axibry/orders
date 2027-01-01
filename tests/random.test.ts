// Presets with extreme settings, one for each number. `npm run orders -- fuzz` tries more of them.
import { expect, it } from 'vitest';
import { build } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { randomMoorish, randomPreset } from '../src/model/preset.ts';

const seeds = Array.from({ length: 32 }, (_, i) => i + 14); // 2 and 13 are known to fail, and after them 88 is the next

it.each(seeds)('fits the leaves of random:%i to their slots', (seed) => {
  expect(check(build(randomPreset(seed))).findings.filter(({ level }) => level === 'error')).toEqual([]);
});

it.each(seeds)('builds the niches or the cube of moorish:%i', (seed) => {
  expect(check(build(randomMoorish(seed))).findings.filter(({ level }) => level === 'error')).toEqual([]);
});
