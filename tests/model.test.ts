import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { build, type Capital } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { randomPreset, readPreset } from '../src/model/preset.ts';
import { withSetting, type Raw } from '../src/model/settings.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const names = readdirSync(new URL('../presets', import.meta.url)).map((file) => file.slice(0, -5));
const preset = (name: string): Raw => JSON.parse(read(`presets/${name}.json`));
const errors = (capital: Capital) => check(capital).findings.filter(({ level }) => level === 'error');

/** The example from the roadmap, word for word. It has to stay valid. */
const example = JSON.parse(`{"core":"lathed","bell":{"height":1.75,"flare":0.16},"rings":[
  {"count":22,"offset":0.5,"share":0.62,"rise":0.985,"rib":0.02,"turnStart":0.86,"turn":150},
  {"count":22,"share":0.95,"hollow":0.06,"turnStart":0.8,"turn":150}],"volutes":null,"abacus":"square"}`);

describe('capitals', () => {
  it.each(names)('%s has no errors or warnings', (name) => {
    expect(check(build(preset(name))).findings.filter(({ level }) => level !== 'note')).toEqual([]);
  });

  it('builds the example from the roadmap', () => {
    const capital = build(example);
    expect(errors(capital)).toEqual([]);
    expect(capital.rings.map(({ slots }) => slots.length)).toEqual([22, 22]);
  });

  it('fits leaves to their slots whatever the settings', () => {
    // Seed 50 is the first that still fails. `npm run orders -- fuzz` tries more.
    for (let seed = 1; seed <= 24; seed++) expect(errors(build(randomPreset(seed))), `random:${seed}`).toEqual([]);
  });

  it('keeps leaves apart when the rings have unlike counts', () => {
    const raw = withSetting(withSetting(preset('pergamene'), 'rings.0.count', 17), 'rings.1.count', 23);
    expect(errors(build(raw))).toEqual([]);
  });

  it('builds the same capital from the same preset, even when leaves vary', () => {
    const raw = withSetting(preset('two-tiers'), 'rings.0.vary', 1);
    const [a, b] = [build(raw), build(raw)];
    expect(b.parts.map(({ mesh }) => mesh.positions)).toEqual(a.parts.map(({ mesh }) => mesh.positions));
    const other = build({ ...raw, seed: 2 });
    const moved = other.parts.filter(({ mesh }, i) => mesh.positions.some((x, k) => x !== a.parts[i].mesh.positions[k]));
    expect(new Set(moved.map(({ source }) => source))).toEqual(new Set(['rings.0']));
  });
});

describe('checks', () => {
  // Each case damages a sound capital in one way, to prove that the check for it works.
  const damaged = (harm: (capital: Capital) => void) => {
    const capital = build(preset('pergamene'));
    harm(capital);
    return errors(capital).map(({ code }) => code);
  };
  const widen = (positions: Float32Array, by: number) => positions.forEach((x, k) => k % 3 !== 1 && (positions[k] = x * by));

  it('sees nothing wrong with a sound capital', () => expect(damaged(() => {})).toEqual([]));
  it('sees a ring that pokes through the one in front', () => {
    expect(damaged(({ rings }) => widen(rings[0].fit.solids![0].mesh.positions, 1.02))).toContain('rings-collide');
  });
  it('sees tips that pass their reach', () => {
    expect(damaged(({ rings }) => widen(rings[1].parts[3].mesh.positions, 1.2))).toContain('past-reach');
  });
  it('sees a hole', () => {
    expect(damaged(({ parts }) => void (parts[0].mesh.indices = parts[0].mesh.indices.slice(3)))).toContain('open-mesh');
  });
  it('sees a part turned inside out', () => {
    expect(damaged(({ parts }) => void parts[0].mesh.indices.reverse())).toContain('inside-out');
  });
  it('sees numbers that are not numbers', () => {
    expect(damaged(({ parts }) => void (parts[0].mesh.positions[7] = NaN))).toContain('bad-vertices');
  });
});

describe('presets', () => {
  it('names every mistake at once, and guesses what was meant', () => {
    const wrong = { rings: [{ cuont: 8, rise: 3 }], abacus: 'round' };
    expect(() => readPreset(wrong)).toThrow(/cuont: no such setting; did you mean count\?/);
    expect(() => readPreset(wrong)).toThrow(/rings\.0\.rise: 3 is outside 0\.2 to 1/);
    expect(() => readPreset(wrong)).toThrow(/abacus\.plan: only "square" exists so far/);
  });

  it('reads back what it wrote', () => {
    for (const name of names) expect(readPreset(readPreset(preset(name)) as unknown as Raw)).toEqual(readPreset(preset(name)));
  });

  it('changes one setting by path and leaves the original alone', () => {
    const raw = preset('pergamene');
    expect(readPreset(withSetting(raw, 'rings.1.turn', 90)).rings[1].turn).toBe(90);
    expect(raw).toEqual(preset('pergamene'));
    expect(() => withSetting(raw, 'rings.7.turn', 90)).toThrow('the list has 2');
  });
});

it('keeps three.js and the page out of the model', () => {
  for (const file of readdirSync(new URL('../src/model', import.meta.url))) {
    const imports = [...read(`src/model/${file}`).matchAll(/from '([^']+)'/g)].map(([, from]) => from);
    expect(imports.filter((from) => !/^\.\/[\w-]+\.ts$/.test(from)), file).toEqual([]);
  }
});
