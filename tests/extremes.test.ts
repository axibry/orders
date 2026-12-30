// Sliders stretch a capital. Wherever they end, it may look odd, but it must not break.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { build } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { readPreset, tablesIn } from '../src/model/preset.ts';
import { withSetting, type Raw } from '../src/model/settings.ts';

const preset = (name: string): Raw => JSON.parse(readFileSync(new URL(`../presets/${name}.json`, import.meta.url), 'utf8'));
const errors = (raw: Raw) => check(build(raw)).findings.flatMap(({ level, code }) => (level === 'error' ? [code] : []));

describe('nothing breaks', () => {
  // Leaves have tests of their own.
  it.each(['aeolic', 'ionic', 'corinthian'])('at either end of any slider: %s', (name) => {
    const raw: Raw = { ...preset(name), rings: [] };
    const broken = tablesIn(readPreset(raw)).flatMap(({ at, table }) =>
      Object.entries(table).flatMap(([key, [, least, most]]) =>
        [least, most].flatMap((value) => errors(withSetting(raw, at + key, value)).map((code) => `${at}${key}=${value}: ${code}`)),
      ),
    );
    expect(broken).toEqual([]);
  });

  it('however far the sides of an abacus curve in', () => {
    const bare: Raw = { bell: {}, abacus: preset('corinthian').abacus };
    const broken = [0.9, 1.2, 1.54, 2.2].flatMap((half) =>
      [0.05, 0.2, 0.35, 0.6].flatMap((curve) =>
        [0, 0.02, 0.5].flatMap((cut) => {
          const raw = Object.entries({ half, curve, cut }).reduce((raw, [key, value]) => withSetting(raw, `abacus.${key}`, value), bare);
          return errors(raw).map((code) => `half ${half}, curve ${curve}, cut ${cut}: ${code}`);
        }),
      ),
    );
    expect(broken).toEqual([]);
  });
});
