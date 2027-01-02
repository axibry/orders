import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { build, storeysOf, type Capital } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import { cuts, lays, merge, type Mesh, type Point } from '../src/model/mesh.ts';
import { readPreset } from '../src/model/preset.ts';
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

  it('keeps leaves apart when the rings have unlike counts', () => {
    const raw = withSetting(withSetting(preset('two-tiers'), 'rings.0.count', 17), 'rings.1.count', 23);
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

it.each(names)('knows on every leaf of %s where strokes begin and end, and that stone did not grow', (name) => {
  const capital = build(preset(name));
  const stone = new Set(storeysOf(capital).flatMap(({ at, capital: { core } }) => core.solids.map(({ name }) => at + name)));
  for (const { name, mesh, leaf } of capital.parts) {
    let [root, tip] = [1, 0]; // how far along its strokes it begins and ends
    for (let k = 1; k < mesh.rulings.length; k += 3) [root, tip] = [Math.min(root, mesh.rulings[k]), Math.max(tip, mesh.rulings[k])];
    expect(root, name).toBe(0);
    if (leaf || tip) expect(tip, name).toBeGreaterThan(0.9); // a rib stops a little before the tip of its leaf
    if (stone.has(name)) expect(tip, name).toBe(0);
  }
});

describe('blunt leaves', () => {
  const pergamene = preset('pergamene');
  const { rings, core } = build(pergamene);
  const main = rings.find(({ index }) => index === 1)!;
  /** Every vertex of the leaf that faces the viewer: radius, height, angle from its middle, and how shading is laid there. */
  const { positions, rulings } = main.parts[0].mesh;
  const points = Array.from({ length: positions.length / 3 }, (_, i) => {
    const [x, y, z] = positions.slice(3 * i);
    return { r: Math.hypot(x, z), y, angle: Math.atan2(x, z), lay: lays[rulings[3 * i + 2]] };
  });
  const heights = (some: typeof points) => some.map(({ y }) => y);

  it('end in a thick face, side by side, right under the abacus', () => {
    const middle = heights(points.filter(({ lay, angle }) => lay === 'end' && Math.abs(angle) < 1e-6));
    expect(Math.max(...middle) - Math.min(...middle)).toBeGreaterThan(0.2);
    const tips = points.filter(({ r }) => r > 1.35);
    expect(Math.max(...tips.map(({ angle }) => angle)) / (Math.PI / main.ring.count)).toBeGreaterThan(0.95);
    expect(core.soffit.y - Math.max(...heights(points))).toBeLessThan(0.04);
  });

  it('have a border of the same width up both sides and round the end', () => {
    const hollow = points.filter(({ lay }) => lay === 'hollow');
    const side = (some: typeof points) => Math.max(...some.filter(({ y }) => Math.abs(y - 0.8) < 0.03).map(({ r, angle }) => r * angle));
    expect(side(points) - side(hollow)).toBeCloseTo(main.ring.rim, 2);
    const { shape } = main.fit;
    const crown = shape.rows.findLast(({ inside }) => inside > 0)!;
    expect((1 - crown.s) * shape.spine.length).toBeCloseTo(main.ring.rim, 2);
  });

  it('may not run through the leaf above them', () => {
    expect(errors(build(withSetting(pergamene, 'rings.1.rise', 0.99))).map(({ code }) => code)).toContain('rings-collide');
  });
});

describe('petals', () => {
  /** The leaf that faces the viewer, on a drum: radius, height, and angle from its middle, and how shading is laid there. */
  const petal = (settings: Raw) => {
    const { mesh: { positions, rulings } } = build({ bell: { height: 1, neck: 1, taper: 0, flare: 0 }, rings: [{ count: 8, rise: 1, reach: 3, turn: 0, turnStart: 0.97, arch: 0, ...settings }] }).parts.find(({ name }) => name === 'rings.0/leaf-00')!;
    return Array.from({ length: positions.length / 3 }, (_, i) => ({ y: positions[3 * i + 1], r: Math.hypot(positions[3 * i], positions[3 * i + 2]), angle: Math.atan2(positions[3 * i], positions[3 * i + 2]), lay: lays[rulings[3 * i + 2]] }));
  };
  const widthAt = (settings: Raw, y: number) => Math.max(...petal(settings).filter((point) => Math.abs(point.y - y) < 0.02).map(({ angle }) => angle));

  it('can be drawn out to a point, with sides that curve in before it', () => {
    const [round, drawn] = [0, 0.8].map((ogee) => [0.6, 0.8, 0.95].map((y) => widthAt({ widest: 0.6, tip: 0.5, ogee }, y)));
    expect(drawn[0]).toBeCloseTo(round[0], 2);
    expect(round[1]).toBeGreaterThan((round[0] + round[2]) / 2);
    expect(drawn[1]).toBeLessThan((drawn[0] + drawn[2]) / 2);
  });

  it.each([1, 2, 3, 4])('can have %i hollows side by side, or as many bulges', (flutes) => {
    for (const hollow of [0.05, -0.05]) {
      const across = petal({ rim: 0.03, flutes, hollow }).filter(({ y, lay }) => lay === 'hollow' && Math.abs(y - 0.5) < 0.02).sort((a, b) => a.angle - b.angle);
      const row = across.filter(({ y }) => y === across[0].y).map(({ r }) => Math.sign(hollow) * r);
      const deepest = row.filter((r, i) => i > 0 && i < row.length - 1 && r < row[i - 1] && r <= row[i + 1]);
      expect(deepest, `hollow ${hollow}`).toHaveLength(flutes);
    }
  });

  it('can end in lips, which round off a blunt end', () => {
    const lip = { blunt: 1, thick: 0.1, turnStart: 0.8, turn: 60 };
    const [square, rounded] = [0, 1].map((round) => petal({ ...lip, round }).filter(({ lay }) => lay === 'end').length);
    expect(square).toBeGreaterThan(0);
    expect(rounded).toBeLessThan(square);
    expect(errors(build({ bell: { height: 1 }, rings: [{ count: 12, ...lip, round: 1 }] }))).toEqual([]);
  });

  it('round the sharp corner at the foot of a pot, or their faces would fold through themselves there', () => {
    const capital = build({ bell: { height: 1, neck: 1, taper: 0.27, flare: 0.5, power: 5, bulge: 0.4, belly: 0.36 }, rings: [{ count: 9, rise: 0.9, thick: 0.06 }, { count: 9, offset: 0.5, rise: 0.5, lobes: 3, thick: 0.09 }] });
    expect(errors(capital)).toEqual([]);
    for (const { index, fit: { shape } } of capital.rings) {
      const heights = shape.rows.filter(({ s }) => s < shape.spine.turnStart).map((row) => shape.at(row, 0, 1)[1]);
      expect(heights.filter((y, i) => i > 0 && y < heights[i - 1] - 1e-3), `rings.${index}`).toEqual([]);
    }
  });

  it('follow a bell that swells and draws in again, all the way to its lip', () => {
    const bell = { height: 1.6, neck: 0.8, taper: 0.1, flare: 0.46, power: 6, bulge: 0.37, belly: 0.33 };
    const capital = build({ bell, rings: [{ count: 16, rise: 0.96, reach: 3, arch: 0.1, thick: 0.05, turnStart: 0.9, turn: 40 }] });
    expect(errors(capital)).toEqual([]);
    const { positions } = capital.parts.find(({ name }) => name === 'rings.0/leaf-00')!.mesh;
    const middle = Array.from({ length: positions.length / 3 }, (_, i) => [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]]).filter(([x, y]) => Math.abs(x) < 1e-4 && y > 0.1 && y < 1.3);
    for (const [, y, z] of middle) expect(Math.abs(z - capital.core.bell(y)), `at ${y}`).toBeLessThan(0.09);
  });
});

describe('nested leaves', () => {
  const tower = preset('tower-of-the-winds');
  /** The parts of the nested leaf that faces the viewer. */
  const leaf = () => build(tower).parts.filter(({ name }) => name.startsWith('rings.1/leaf-00/'));

  it('are lobes made of leaflets, and every part says to which it belongs', () => {
    const parts = leaf();
    expect(new Set(parts.map(({ group }) => group)).size).toBe(1);
    expect(new Set(parts.map(({ lobe }) => lobe)).size).toBe(7); // one on top and three on each side
    expect(parts.filter(({ name }) => /left-0\/leaflet-\d$/.test(name))).toHaveLength(4);
  });

  it('are open between their lobes', () => {
    const parts = leaf();
    const solid = merge(parts.filter(({ name }) => !name.endsWith('/eye')).map(({ mesh }) => mesh));
    for (const side of ['left-0', 'left-1', 'right-0', 'right-1']) {
      // Look from the viewer at the floor of the gap, where it is widest. Nothing of the leaf may stand in the way.
      const { positions } = parts.find(({ name }) => name.endsWith(`${side}/eye`))!.mesh;
      const [x, y, z] = positions.slice(3 * (7 * 9 + 4)); // the eighth row of 17, and the fifth column of 9
      const sight: Point[] = [[x, y, z + 0.001], [x, y, 9], [x, y + 1e-4, 9]];
      expect(cuts({ positions: new Float32Array(sight.flat()), indices: new Uint32Array([0, 1, 2]) } as Mesh, solid), side).toEqual([]);
    }
  });

  it.each([20, 60, 120])('end at the height they are given when the tip turns %i degrees', (turn) => {
    const thick = withSetting(tower, 'rings.1.thick', 0.1);
    expect(errors(build(withSetting(thick, 'rings.1.turn', turn)))).toEqual([]);
  });
});

describe('checks', () => {
  // Each case damages a sound capital in one way, to prove that the check for it works.
  const damaged = (harm: (capital: Capital) => void, name = 'pergamene') => {
    const capital = build(preset(name));
    harm(capital);
    return errors(capital).map(({ code }) => code);
  };
  const widen = (positions: Float32Array, by: number) => positions.forEach((x, k) => k % 3 !== 1 && (positions[k] = x * by));

  it('sees nothing wrong with a sound capital', () => expect(damaged(() => {})).toEqual([]));
  it('sees a ring that pokes through the one in front', () => {
    expect(damaged(({ rings }) => widen(rings[0].fit.grown!.solids[0].mesh.positions, 1.02), 'three-tiers')).toContain('rings-collide');
  });
  it('sees a ring that pokes through a nested leaf in front', () => {
    expect(damaged(({ rings }) => widen(rings[0].fit.grown!.solids[0].mesh.positions, 1.15), 'tower-of-the-winds')).toContain('rings-collide');
  });
  it('sees tips that pass their reach', () => {
    expect(damaged(({ rings }) => widen(rings[1].parts[3].mesh.positions, 1.2))).toContain('past-reach');
  });
  it('sees a hole', () => {
    expect(damaged(({ parts }) => void (parts[0].mesh.indices = parts[0].mesh.indices.slice(3)))).toContain('open-mesh');
  });
  it('sees a part turned inside out', () => {
    expect(damaged(({ parts }) => void parts[0].mesh.indices.reverse())).toContain('inside-out');
    expect(damaged(({ parts }) => void parts.find(({ name }) => name.endsWith('leaflet-2'))!.mesh.indices.reverse(), 'tower-of-the-winds')).toContain('inside-out');
  });
  it('sees numbers that are not numbers', () => {
    expect(damaged(({ parts }) => void (parts[0].mesh.positions[7] = NaN))).toContain('bad-vertices');
  });
});

describe('presets', () => {
  it('names every mistake at once, and guesses what was meant', () => {
    const wrong = { rings: [{ cuont: 8, rise: 3 }], abacus: 'star' };
    expect(() => readPreset(wrong)).toThrow(/cuont: no such setting; did you mean count\?/);
    expect(() => readPreset(wrong)).toThrow(/rings\.0\.rise: 3 is outside 0\.2 to 1/);
    expect(() => readPreset(wrong)).toThrow(/abacus\.plan: expected "square" or "oblong" or "concave" or "round" or "many"/);
  });

  it.each([
    [{ core: 'lathed', volutes: 'apart' }, 'when they are apart, they need a block'],
    [{ core: 'lathed', volutes: 'joined' }, 'when they are joined, they need a block'],
    [{ core: 'oblong', volutes: 'stalks' }, 'stalks need a bell to grow on'],
    [{ core: 'lathed', block: {} }, 'only a capital with "core": "oblong" has one'],
    [{ core: 'oblong', bell: null, rings: [{}] }, 'leaves need a bell to grow on'],
  ])('says why %j cannot be built', (raw, why) => expect(() => readPreset(raw)).toThrow(why));

  it('needs no more than one word for a part', () => {
    const { core, block, volutes, abacus } = readPreset({ volutes: 'joined', abacus: 'oblong' });
    expect({ core, attach: volutes?.attach, plan: abacus?.plan }).toEqual({ core: 'oblong', attach: 'joined', plan: 'oblong' });
    expect(block?.height).toBeGreaterThan(0);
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
