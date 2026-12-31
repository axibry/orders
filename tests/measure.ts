// Ways to measure finished meshes, for the tests.
import { readFileSync } from 'node:fs';
import { build, type Capital } from '../src/model/assemble.ts';
import { check } from '../src/model/check.ts';
import type { Mesh, Point } from '../src/model/mesh.ts';
import { withSetting, type Raw } from '../src/model/settings.ts';

export const preset = (name: string): Raw => JSON.parse(readFileSync(new URL(`../presets/${name}.json`, import.meta.url), 'utf8'));
export const changed = (raw: Raw, settings: Record<string, number>) => Object.entries(settings).reduce((raw, [path, value]) => withSetting(raw, path, value), raw);

export const named = ({ parts }: Capital, name: RegExp) => parts.filter((part) => name.test(part.name));
export const part = (capital: Capital, name: string) => capital.parts.find((part) => part.name === name)!.mesh;
export const points = ({ positions }: Mesh) => Array.from({ length: positions.length / 3 }, (_, i) => [...positions.subarray(3 * i, 3 * i + 3)] as Point);
export const highest = (mesh: Mesh) => Math.max(...points(mesh).map(([, y]) => y));
export const lowest = (mesh: Mesh) => Math.min(...points(mesh).map(([, y]) => y));
/** The least and the greatest of some measure over all points of some parts. */
export const least = (capital: Capital, name: RegExp, of: (point: Point) => number) => named(capital, name).reduce((least, { mesh }) => points(mesh).reduce((least, point) => Math.min(least, of(point)), least), Infinity);
export const most = (capital: Capital, name: RegExp, of: (point: Point) => number) => -least(capital, name, (point) => -of(point));
/** Where the edges of some parts pass through a height. */
export const crossing = (capital: Capital, name: RegExp, y: number) => named(capital, name).flatMap(({ mesh: { positions: p, indices } }) => {
  const found: Point[] = [];
  for (let k = 0; k < indices.length; k++) {
    const [a, b] = [3 * indices[k], 3 * indices[k % 3 === 2 ? k - 2 : k + 1]];
    const t = (y - p[a + 1]) / (p[b + 1] - p[a + 1]);
    if (t >= 0 && t <= 1) found.push([p[a] + t * (p[b] - p[a]), y, p[a + 2] + t * (p[b + 2] - p[a + 2])]);
  }
  return found;
});
export const middle = (mesh: Mesh) => { const all = points(mesh); return [0, 1, 2].map((q) => all.reduce((sum, point) => sum + point[q], 0) / all.length) as Point; };

export const codes = (capital: Capital) => check(capital).findings.map(({ code }) => code);
/** What the checks say once some parts of a sound capital have been moved, to prove that they notice. */
export const codesOnceMoved = (raw: Raw, which: RegExp, by: Point) => {
  const capital = build(raw);
  for (const { mesh } of named(capital, which)) mesh.positions.forEach((x, k) => (mesh.positions[k] = x + by[k % 3]));
  return codes(capital);
};
