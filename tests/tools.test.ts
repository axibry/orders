// The command line, run as a person or an agent would run it.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { recipeIn } from '../src/app/png.ts';

const root = new URL('..', import.meta.url).pathname;
const folder = mkdtempSync(join(tmpdir(), 'orders-'));
afterAll(() => rmSync(folder, { recursive: true }));

const orders = (...args: string[]) => {
  try {
    return { code: 0, said: execFileSync('node', ['--disable-warning=ExperimentalWarning', 'tools/orders.ts', ...args], { cwd: root, encoding: 'utf8', stdio: 'pipe' }) };
  } catch (error) {
    const { status, stdout, stderr } = error as { status: number; stdout: string; stderr: string };
    return { code: status, said: stdout + stderr };
  }
};

it('saves pictures that can be drawn again and questioned', () => {
  const file = join(folder, 'shot.png');
  expect(orders('shot', 'two-tiers', '--set', 'rings.1.turn=120', '--set', 'ink.neck=36', '--dpi', '100', '-o', file).code).toBe(0);
  expect(recipeIn(readFileSync(file))).toMatchObject({ preset: { title: 'Two tiers' }, view: { dpi: 100 } });
  expect(orders('probe', file, '112,100').said).toMatch(/part {4}rings\.1\/leaf-00/);
});

it('answers in JSON', () => {
  const { rings, findings } = JSON.parse(orders('inspect', 'pergamene', '--json').said);
  expect(rings).toHaveLength(2);
  expect(findings).toEqual([]);
});

it('says how large volutes are and what carries the beam', () => {
  const { code, said } = orders('inspect', 'aeolic');
  expect(code).toBe(0);
  expect(said).toMatch(/carries a beam on a flat top [\d.]+ by [\d.]+ at 3\.070/);
  expect(said).toMatch(/apart +1\.650 +1\.650/);
});

it('says how far down things fall from an abacus, and shows one of them flat', () => {
  const file = join(folder, 'falls.png');
  expect(orders('inspect', 'orissa').said).toMatch(/abacus\.falls +bottom asked +bottom built +furthest out\nscrolls +(-1\.\d+) +\1 +1\.9\d+\nnothing to report/);
  expect(orders('flat', 'orissa', '-o', file).code).toBe(0);
  expect(readFileSync(file).readUInt32BE(16)).toBeGreaterThan(200);
});

it('knows its way round a bull', () => {
  const file = join(folder, 'eye.png');
  expect(orders('inspect', 'persian').said).toMatch(/carries a beam on a flat top 1\.160 by [\d.]+ at 1\.670\n.*\n?creatures +top +bottom +furthest out\nbull +[\d.]+ +0\.000/);
  expect(orders('flat', 'persian', '-o', file).code).toBe(0);
  expect(orders('shot', 'persian', '--at', 'creatures/right/front/eye/iris', '--dpi', '150', '-o', file).code).toBe(0);
  const { width, height } = { width: readFileSync(file).readUInt32BE(16), height: readFileSync(file).readUInt32BE(20) };
  expect(orders('probe', file, `${Math.round(width / 2)},${Math.round(height / 2)}`).said).toMatch(/part {4}creatures\/right\/front\/eye\/iris/);
});

it('shows what sliders do at both ends, and says what is wrong there', () => {
  const { code, said } = orders('extremes', 'aeolic', 'block.half', '--dpi', '40', '-o', join(folder, 'extremes.png'));
  expect(code).toBe(0);
  expect(said).toMatch(/extremes\.png {2}\d+ x \d+/);
  expect(said).toMatch(/block\.half 2\.5: note {2}block\.half .*\[foot-narrowed\]/);
});

it('introduces lost civilizations, and knows what they built by name', () => {
  expect(orders('peoples', '17..18').said).toMatch(/^lost:17 {2}Haluket\. To them .*\nlost:18 {2}Dorida\. To them .*\n$/);
  const kept = JSON.parse(orders('preset', 'lost:17-late', '--set', 'on.rings.0.turn=90').said);
  expect(kept).toMatchObject({ title: 'Haluket, late', seed: 17, echinus: { eggs: 16 }, on: { hanging: true, rings: [{ count: 16, turn: 90 }, { count: 16 }] } });
  expect(orders('fuzz', 'lost:17').said).toBe('0 of 3 have errors\n');
  expect(orders('sheet', 'lost:17', '--dpi', '30', '-o', join(folder, 'finds.png')).code).toBe(0);
});

it('takes negative numbers for values, not for options', () => {
  const { code, said } = orders('inspect', 'pergamene', '--yaw', '-30', '--set', 'rings.1.hollow=-0.02', '--json');
  expect({ code, rings: JSON.parse(said).rings.length }).toEqual({ code: 0, rings: 2 });
});

it.each([
  [['inspect', 'pergamene', '--set', 'rings.0.turnstart=0.5'], 'did you mean turnStart?'],
  [['inspect', 'pergamon'], 'There is no preset called pergamon. There are aeolic, '],
  [['inspect', 'lost:17'], 'lost:17 is no single capital. Write random:<seed>, or a people and a period, such as lost:17-early, '],
  [['shot', 'pergamene', '--show', 'colour'], 'There are ink, lines'],
  [['shot', 'pergamene', '--yaw', 'left'], 'view.yaw: expected a number'],
  [['shot', 'pergamene', '--jaw', '30'], "Unknown option '--jaw'"],
  [['flat', 'pergamene'], 'no leaves with lobes, no volutes and no creatures'],
])('explains %j without a stack trace', (args, hint) => {
  const { code, said } = orders(...args);
  expect({ code, said }).toEqual({ code: 1, said: expect.stringContaining(hint) });
  expect(said).not.toContain('    at ');
});
