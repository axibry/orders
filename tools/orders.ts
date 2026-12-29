// The command line: build, draw, measure and question capitals without opening a browser window.
// Run `npm run orders` for the list of commands.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Page } from 'playwright';
import type { Drawing, Recipe } from '../src/app/api.ts';
import type { Probe } from '../src/ink/renderer.ts';
import { inkSettings } from '../src/ink/settings.ts';
import { build } from '../src/model/assemble.ts';
import { check, type Report } from '../src/model/check.ts';
import { abacusSettings, beadSettings, bellSettings, moldingSettings, randomPreset, ringSettings } from '../src/model/preset.ts';
import { Mistake, withSetting, type Raw, type Table } from '../src/model/settings.ts';
import { recipeIn, stamp } from './png.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const SHOWS = ['ink', 'lines', 'hatching', 'tone', 'shadow', 'parts', 'groups', 'normals', 'depth', 'why'] as const;

const { values: options, positionals } = parseArgs({
  args: isMainThread ? process.argv.slice(2) : [],
  allowPositionals: true,
  options: {
    set: { type: 'string', multiple: true, default: [] },
    show: { type: 'string' },
    at: { type: 'string' },
    crop: { type: 'string' },
    yaw: { type: 'string' },
    tilt: { type: 'string' },
    dpi: { type: 'string' },
    columns: { type: 'string' },
    out: { type: 'string', short: 'o' },
    json: { type: 'boolean', default: false },
  },
});

interface Command {
  use: string;
  help: string;
  run(args: string[]): Promise<unknown> | unknown;
}

const commands: Record<string, Command> = {
  list: {
    use: '',
    help: 'every preset, and whether it holds together',
    run() {
      const rows = presetNames().map((name) => {
        const { title, parts, triangles, findings } = check(build(load(name).preset));
        const count = (level: string) => findings.filter((f) => f.level === level).length;
        return { name, title, parts, triangles, errors: count('error'), warnings: count('warning'), notes: count('note') };
      });
      if (rows.some((r) => r.errors)) process.exitCode = 1;
      return print(rows, () => columns(rows));
    },
  },

  settings: {
    use: '',
    help: 'every setting: its path, default, range, and what it does',
    run() {
      const tables: [string, Table][] = [['bell.', bellSettings], ['bead.', beadSettings], ['rings.0.', ringSettings], ['abacus.', abacusSettings], ['abacus.moldings.0.', moldingSettings], ['ink.', inkSettings]];
      const rows = tables.flatMap(([at, table]) => Object.entries(table).map(([key, [def, min, max, help]]) => ({ path: at + key, default: def, min, max, help })));
      return print(rows, () => columns(rows));
    },
  },

  inspect: {
    use: '<preset>',
    help: 'what was asked for, what was built, and what is wrong; needs no browser',
    run([name]) {
      const report = check(build(load(name).preset));
      flag(report);
      return print(report, () => describe(report));
    },
  },

  shot: {
    use: '<preset>',
    help: 'one drawing',
    async run([name]) {
      const recipe = load(name);
      const { drawing, png, report } = await withPage((page) => draw(page, recipe));
      const file = save(stamp(png, drawing.dpi, recipe), nameFor(name, [recipe.view?.at?.replaceAll('/', '-'), recipe.view?.show ?? 'ink'].filter(Boolean).join('-')));
      flag(report);
      return print({ file, ...drawing, report }, () => [`${file}  ${drawing.width} x ${drawing.height} at ${Math.round(drawing.dpi)} dpi`, ...problems(report)].join('\n'));
    },
  },

  views: {
    use: '<preset>',
    help: 'one drawing in every view: ink, lines, hatching, tone, shadow, parts, normals, depth, and why each line is there',
    async run([name]) {
      const recipe = load(name);
      return montage(SHOWS.map((show) => ({ caption: show, recipe: { ...recipe, view: { dpi: 150, ...recipe.view, show } } })), 4, nameFor(name, 'views'));
    },
  },

  sweep: {
    use: '<preset> <path> <from..to or a,b,c>',
    help: 'the same preset with one setting at several values, side by side',
    async run([name, path, range]) {
      if (!path || !range) fail('sweep needs a preset, a path and values, such as: sweep pergamene rings.1.turnStart 0.6..0.9');
      const [from, to] = range.split('..').map(Number);
      const values = range.includes('..') ? Array.from({ length: 6 }, (_, i) => Number((from + ((to - from) * i) / 5).toFixed(4))) : range.split(',').map(parsed);
      const recipe = load(name);
      const items = values.map((value) => ({ caption: `${path} ${value}`, recipe: change({ ...recipe, view: { dpi: 200, ...recipe.view } }, path, value) }));
      return montage(items, 3, nameFor(name, path));
    },
  },

  sheet: {
    use: '[presets]',
    help: 'a contact sheet of some presets, or all',
    async run(names) {
      const items = (names.length ? names : presetNames()).map((name) => {
        const recipe = load(name);
        return { recipe, caption: String(recipe.preset.title ?? name) };
      });
      return montage(items, 3, 'sheet');
    },
  },

  probe: {
    use: '<preset or picture> <x,y> ...',
    help: 'what is at a pixel: which part, made by which setting, how dark, and why there is ink',
    async run([name, ...points]) {
      if (!points.length) fail('probe needs at least one pixel, such as: probe out/pergamene-ink.png 412,233');
      const at = points.map((p) => p.split(',').map(Number) as [number, number]);
      const recipe = load(name);
      const found = await withPage((page) =>
        page.evaluate(([recipe, at]) => {
          window.orders.draw(recipe);
          // The meshes stay behind: only names travel back.
          const slim = <T extends { mesh: unknown }>(part?: T) => part && { ...part, mesh: undefined };
          return at.map(([x, y]) => {
            const probe = window.orders.probe(x, y);
            return { x, y, ...probe, part: slim(probe.part), line: probe.line && { ...probe.line, part: slim(probe.line.part) } };
          });
        }, [recipe, at] as const),
      );
      return print(found, () => found.map((f) => explain(f as unknown as Probe & { x: number; y: number })).join('\n\n'));
    },
  },

  diff: {
    use: '<preset or picture> [preset or picture]',
    help: 'what changed: between two drawings, before and after --set, or between a saved picture and how the code draws it now',
    async run([first, second]) {
      const a = load(first, false);
      const b = second ? load(second) : load(first);
      const saved = first.endsWith('.png') ? readFileSync(first).toString('base64') : undefined;
      const { png, changed } = await withPage((page) =>
        page.evaluate(async ([a, b, saved]) => {
          const { draw, canvas, compare } = window.orders;
          const before = document.createElement('canvas');
          let source: HTMLImageElement | HTMLCanvasElement;
          if (saved) {
            source = new Image();
            source.src = `data:image/png;base64,${saved}`;
            await source.decode();
          } else {
            draw(a);
            source = canvas();
          }
          [before.width, before.height] = [source.width, source.height];
          before.getContext('2d')!.drawImage(source, 0, 0);
          draw(b);
          const { picture, changed } = compare(before, canvas());
          return { png: picture.toDataURL(), changed };
        }, [a, b, saved] as const),
      );
      const file = save(decode(png), nameFor(first, 'diff'));
      return print({ file, changed }, () => `${(changed * 100).toFixed(2)}% of the picture changed (red: ink that went, blue: ink that came)\n${file}`);
    },
  },

  fuzz: {
    use: '[count] [first seed]',
    help: 'build random presets and look for broken ones; then use random:<seed> as a preset name',
    async run([count = '100', first = '1']) {
      const seeds = Array.from({ length: Number(count) }, (_, i) => Number(first) + i);
      const jobs = Math.min(availableParallelism(), 8);
      const shares = Array.from({ length: jobs }, (_, j) => seeds.filter((_, i) => i % jobs === j));
      const broken = (await Promise.all(shares.map(tryAll))).flat().sort((a, b) => a.seed - b.seed);
      if (broken.length) process.exitCode = 1;
      return print({ tried: seeds.length, broken }, () => [`${broken.length} of ${seeds.length} random presets have errors`, ...broken.map(({ seed, errors }) => `random:${seed}  ${errors.join('; ')}`)].join('\n'));
    },
  },
};

// ---- Presets and recipes ------------------------------------------------------------------------------------------

const presetNames = () => readdirSync(`${root}presets`).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();

/** A name in presets/, a path to a JSON file, a picture saved by these tools, or random:<seed>. Options are laid on top. */
function load(name: string | undefined, changed = true): Recipe {
  if (!name) fail(`Which preset? There are ${presetNames().join(', ')}`);
  let recipe: Recipe;
  if (name.endsWith('.png')) {
    recipe = recipeIn(readFileSync(name)) ?? fail(`${name} has no recipe in it, so it was not made by \`shot\``);
  } else if (name.startsWith('random:')) recipe = { preset: randomPreset(Number(name.slice(7))) };
  else {
    const file = name.endsWith('.json') ? name : presetNames().includes(name) ? `${root}presets/${name}.json` : fail(`There is no preset called ${name}. There are ${presetNames().join(', ')}`);
    try {
      recipe = { preset: JSON.parse(readFileSync(file, 'utf8')) };
    } catch (error) {
      fail(`${file}: ${(error as Error).message}`);
    }
  }
  if (!changed) return recipe;
  for (const each of options.set) {
    const [, path, value] = /^([^=]+)=(.*)$/.exec(each) ?? fail(`--set needs path=value, not ${each}`);
    recipe = change(recipe, path, parsed(value));
  }
  const number = (text?: string) => (text === undefined ? undefined : Number(text));
  if (options.show && !SHOWS.includes(options.show as never)) fail(`There is no view called ${options.show}. There are ${SHOWS.join(', ')}`);
  const [x0, y0, x1, y1] = options.crop?.split(',').map(Number) ?? [];
  const view = { show: options.show, at: options.at, yaw: number(options.yaw), tilt: number(options.tilt), dpi: number(options.dpi), crop: options.crop && { x0, y0, x1, y1 } };
  return { ...recipe, view: { ...recipe.view, ...Object.fromEntries(Object.entries(view).filter(([, v]) => v !== undefined)) } };
}

/** Change a setting by path. Paths that start with `ink.` are about how it is drawn, the rest about what is built. */
const change = (recipe: Recipe, path: string, value: unknown): Recipe =>
  path.startsWith('ink.') ? { ...recipe, ink: withSetting(recipe.ink ?? {}, path.slice(4), value) } : { ...recipe, preset: withSetting(recipe.preset, path, value) };

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

// ---- Drawing ------------------------------------------------------------------------------------------------------

/** The browser is only loaded by the commands that need it. */
async function withPage<T>(use: (page: Page) => Promise<T>) {
  return (await import('./page.ts')).withPage(use);
}

async function draw(page: Page, recipe: Recipe): Promise<{ drawing: Drawing; png: Buffer; report: Report }> {
  const { drawing, url, report } = await page.evaluate((recipe) => {
    const drawing = window.orders.draw(recipe);
    return { drawing, url: window.orders.canvas().toDataURL(), report: window.orders.inspect(recipe.preset) };
  }, recipe);
  return { drawing, png: decode(url), report };
}

async function montage(items: { caption: string; recipe: Recipe }[], across: number, name: string) {
  const { url, dpi, width, height } = await withPage((page) =>
    page.evaluate(([items, across]) => {
      const { sheet, dpi } = window.orders.montage(items, across);
      return { url: sheet.toDataURL(), dpi, width: sheet.width, height: sheet.height };
    }, [items, Number(options.columns ?? across)] as const),
  );
  const file = save(stamp(decode(url), dpi), name);
  return print({ file, width, height, dpi }, () => `${file}  ${width} x ${height} at ${Math.round(dpi)} dpi`);
}

const decode = (url: string) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
const nameFor = (name: string, what: string) => `${basename(name).replace(/\.(png|json)$/, '').replace(':', '-')}-${what}`;

function save(png: Buffer, name: string) {
  const file = resolve(options.out ?? `${root}out/${name}.png`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, png);
  return file;
}

// ---- Words --------------------------------------------------------------------------------------------------------

function print<T>(result: T, words: () => string) {
  console.log(options.json ? JSON.stringify(result, null, 2) : words());
}

const flag = (report: Report) => {
  if (report.findings.some((f) => f.level === 'error')) process.exitCode = 1;
};

const problems = (report: Report) => report.findings.map((f) => `${f.level}  ${f.at}  ${f.message}  [${f.code}]`);

function describe(report: Report) {
  const f = (x: number) => x.toFixed(3);
  const rings = report.rings.map((r) => ({
    ring: r.ring,
    leaves: r.leaves,
    'top asked': f(r.top.asked),
    'top built': f(r.top.built),
    'turn asked': f(r.turnStart.asked),
    'turn built': f(r.turnStart.built),
    'furthest out': f(r.furthest),
    'room left': f(-r.overReach),
    'moved out': f(r.nested),
  }));
  return [
    `${report.title}: ${report.parts} parts, ${report.triangles} triangles`,
    `sits on a neck ${f(report.neck.diameter)} across at height ${f(report.neck.y)}; carries a beam on a flat top ${f(report.bearing.width)} across at ${f(report.bearing.y)}`,
    columns(rings),
    ...(report.findings.length ? problems(report) : ['nothing to report']),
  ].join('\n');
}

function explain({ x, y, part, position, normal, tone, inShadow, recess, line }: Probe & { x: number; y: number }) {
  const list = (v?: number[]) => v?.map((n) => n.toFixed(3)).join(', ');
  return [
    `${x},${y}`,
    part ? `  part    ${part.name}, made by ${part.source}` : '  part    none: bare paper',
    ...(part ? [`  place   ${list(position)}`, `  faces   ${list(normal)}`, `  tone    ${(tone * 100).toFixed(0)}%${inShadow ? ', in shadow' : ', lit'}${recess > 0.05 ? `, recess ${recess.toFixed(2)}` : ''}`] : []),
    line ? `  line    ${line.kind} of ${line.part.name}, ${line.mm.toFixed(2)} mm wide` : '  line    none',
  ].join('\n');
}

function columns(rows: Record<string, string | number>[]) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const lines = [keys, ...rows.map((r) => keys.map((k) => String(r[k])))];
  const widths = keys.map((_, i) => Math.max(...lines.map((l) => l[i].length)));
  const numeric = keys.map((k) => rows.every((r) => !Number.isNaN(Number(r[k]))));
  return lines.map((l) => l.map((cell, i) => (numeric[i] ? cell.padStart(widths[i]) : cell.padEnd(widths[i]))).join('  ').trimEnd()).join('\n');
}

function fail(message: string): never {
  throw new Mistake(message);
}

// ---- Random presets, on every core ----------------------------------------------------------------------------------

type Broken = { seed: number; errors: string[] };

const tryAll = (seeds: number[]) =>
  new Promise<Broken[]>((done, failed) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: seeds, execArgv: ['--disable-warning=ExperimentalWarning'] });
    worker.on('message', done);
    worker.on('error', failed);
  });

function tryRandom(seed: number): Broken {
  try {
    const { findings } = check(build(randomPreset(seed) as Raw));
    return { seed, errors: findings.filter((f) => f.level === 'error').map((f) => `${f.at} ${f.message}`) };
  } catch (error) {
    return { seed, errors: [String(error)] };
  }
}

// ---- Start --------------------------------------------------------------------------------------------------------

if (!isMainThread) parentPort!.postMessage((workerData as number[]).map(tryRandom).filter((b) => b.errors.length));
else {
  const [name, ...args] = positionals;
  const command = commands[name];
  if (!command) {
    if (name) console.log(`There is no command called ${name}.\n`);
    console.log(`npm run orders -- <command> [options]\n
${Object.entries(commands).map(([name, { use, help }]) => `  ${`${name} ${use}`.padEnd(46)}${help}`).join('\n')}\n
A preset is a name in presets/, a JSON file, a picture made by \`shot\`, or random:<seed>.\n
  --set path=value   change a setting, as often as you like; \`settings\` lists the paths
  --show view        ${SHOWS.join(', ')}
  --at part          look closely at one part, such as rings.1/leaf-03
  --crop x0,y0,x1,y1 look closely at an area, in neck radii: x from the axis, y from the foot of the bell
  --yaw, --tilt      turn the capital, or look from above, in degrees
  --dpi, --columns, --out file, --json`);
    process.exitCode = name ? 1 : 0;
  } else {
    try {
      await command.run(args);
    } catch (error) {
      // A mistake in the request is told in plain words, wherever it was found. Anything else is a bug and keeps its trace.
      const fromPage = /^page\.evaluate: Mistake: ([^]*?)\n    at /.exec(String((error as Error).message));
      console.error(error instanceof Mistake ? error.message : (fromPage?.[1] ?? error));
      process.exitCode = 1;
    }
  }
}
