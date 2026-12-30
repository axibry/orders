// Presets with extreme settings, one for each number. `npm run orders -- fuzz` tries more of them.
import { expect, it } from 'vitest';
import { build } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { randomPreset } from '../src/model/preset.ts';

const seeds = Array.from({ length: 24 }, (_, i) => i + 1);

it.each(seeds)('fits the leaves of random:%i to their slots', (seed) => {
  expect(check(build(randomPreset(seed))).findings.filter(({ level }) => level === 'error')).toEqual([]);
});
