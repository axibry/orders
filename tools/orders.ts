// The command line: build, draw, measure and question capitals without opening a browser window.
// Run `npm run orders` for the list of commands.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Page } from 'playwright';
import type { Drawing } from '../src/app/api.ts';
import { recipeIn, stamp } from '../src/app/png.ts';
import { change, parsed, type Recipe } from '../src/app/recipe.ts';
import { explain, problems } from '../src/app/words.ts';
import type { Probe } from '../src/ink/renderer.ts';
import { inkSettings, readInk, readView, shows, SMALL, viewSettings } from '../src/ink/settings.ts';
import { build } from '../src/model/assemble.ts';
import { check, type Report } from '../src/model/check.ts';
import { found, findsOf, peopleOf } from '../src/model/invent.ts';
import { allTables, randomMoorish, randomPreset, readPreset, tablesIn } from '../src/model/preset.ts';
import { Mistake, whole } from '../src/model/settings.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const { options, positionals } = readOptions(isMainThread ? process.argv.slice(2) : []);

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
      const tables = [...allTables, { at: 'ink.', table: inkSettings, kind: '' }, { at: 'view.', table: viewSettings, kind: '' }];
      const rows = tables.flatMap(({ at, table, kind = '' }) => Object.entries(table).map(([key, [def, min, max, help]]) => ({ path: at + key, kind, default: def, min, max, help })));
      return print(rows, () => columns(rows));
    },
  },

  preset: {
    use: '<preset>',
    help: 'the preset itself, with every --set; put it in a file in presets/ to keep a capital that was made up',
    run: ([name]) => console.log(JSON.stringify(load(name).preset, null, 2)),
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
      const { at, show } = readView(recipe.view);
      const { drawing, png, report } = await withPage((page) => draw(page, recipe));
      const file = save(stamp(png, drawing.dpi, recipe), nameFor(name, [at?.replaceAll('/', '-'), show].filter(Boolean).join('-')));
      flag(report);
      return print({ file, ...drawing, report }, () => [`${file}  ${drawing.width} x ${drawing.height} at ${Math.round(drawing.dpi)} dpi`, ...problems(report)].join('\n'));
    },
  },

  views: {
    use: '<preset>',
    help: 'one drawing in every view that --show can give, side by side',
    async run([name]) {
      const recipe = load(name);
      const draft = (show: string) => !['ink', 'lines', 'hatching', 'why', 'rulings'].includes(show); // only lines need care
      return montage(shows.map((show) => ({ caption: show, recipe: { ...recipe, view: { dpi: 150, draft: draft(show), ...recipe.view, show } } })), 4, nameFor(name, 'views'));
    },
  },

  sweep: {
    use: '<preset> <path> <from..to or a,b,c>',
    help: 'the same preset with one setting at several values, side by side, and what is wrong at each',
    async run([name, path, range]) {
      if (!path || !range) fail('sweep needs a preset, a path and values, such as: sweep pergamene rings.1.turnStart 0.6..0.9');
      const recipe = load(name);
      const items = valuesOf(path, range).map((value) => ({ caption: `${path} ${value}`, recipe: verified(change({ ...recipe, view: { dpi: 200, ...recipe.view } }, path, value)) }));
      return montage(items, 3, nameFor(name, path), remarksOn(items));
    },
  },

  extremes: {
    use: '<preset> [path]',
    help: 'every setting, or those under a path such as volutes, at both ends of its slider, and what is wrong there',
    async run([name, under = '']) {
      const recipe = load(name);
      const settings = tablesIn(readPreset(recipe.preset)).flatMap(({ at, table }) => Object.entries(table).map(([key, [, min, max]]) => ({ path: at + key, ends: [min, max] })));
      const refused: string[] = [];
      const items = settings.filter(({ path }) => path.startsWith(under)).flatMap(({ path, ends }) =>
        ends.flatMap((value): Item[] => {
          const caption = `${path} ${value}`;
          try {
            return [{ caption, recipe: verified(change({ ...recipe, view: { dpi: 120, ...recipe.view } }, path, value)) }];
          } catch (error) {
            if (!(error instanceof Mistake)) throw error;
            refused.push(`${caption}: cannot be built. ${error.message}`);
            return [];
          }
        }),
      );
      if (!items.length) fail(refused[0] ?? `${name} has no settings under ${under}`);
      return montage(items, 6, nameFor(name, 'extremes'), [...refused, ...remarksOn(items)]);
    },
  },

  sheet: {
    use: '[presets]',
    help: 'a contact sheet of some presets, or all; lost:17 stands for all capitals of that people, lost:1..4 for those of four',
    async run(names) {
      const items = (names.length ? names.flatMap(expanded) : presetNames()).map((name) => {
        const recipe = load(name);
        return { recipe, caption: String(recipe.preset.title ?? name) };
      });
      return montage(items, 3, 'sheet');
    },
  },

  peoples: {
    use: '[from..to]',
    help: 'lost civilizations, and their habits; then use lost:<number>-early, -high or -late as a preset name',
    run([range = '1..12']) {
      const rows = seedsIn(range).map(peopleOf);
      return print(rows, () => rows.map(({ seed, name, habits }) => `lost:${seed}  ${name}. ${habits}`).join('\n'));
    },
  },

  flat: {
    use: '<preset>',
    help: 'leaves with lobes, volutes and creatures, as they are laid out before they are put in place',
    async run([name]) {
      const recipe = load(name);
      const url = await withPage((page) => page.evaluate((preset) => window.orders.flat(preset).toDataURL(), recipe.preset));
      const file = save(decode(url), nameFor(name, 'flat'));
      return print({ file }, () => file);
    },
  },

  probe: {
    use: '<preset or picture> <x,y> ...',
    help: 'what is at a pixel: which part, made by which setting, how dark, and why there is ink',
    async run([name, ...points]) {
      if (!points.length) fail('probe needs at least one pixel, such as: probe out/pergamene-ink.png 412,233');
      const at = points.map((point) => (/^\d+,\d+$/.test(point) ? point.split(',').map(Number) : fail(`${point} is not a pixel. Write x,y, counted from the upper left corner, such as 412,233`)));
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
      return print(found, () => found.map((f) => [`${f.x},${f.y}`, ...explain(f as unknown as Probe)].join('\n  ')).join('\n\n'));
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
    use: '[count or presets] [first seed]',
    help: 'build random presets and look for broken ones; then use random:<seed> as a preset name. Or say which, such as moorish:1..300',
    async run([what = '100', first = '1']) {
      const names = /^\d+$/.test(what) ? Array.from({ length: number(what) }, (_, i) => `random:${number(first) + i}`) : expanded(what);
      const jobs = Math.min(availableParallelism(), 8);
      const shares = Array.from({ length: jobs }, (_, j) => names.filter((_, i) => i % jobs === j));
      const broken = (await Promise.all(shares.map(tryAll))).flat().sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
      if (broken.length) process.exitCode = 1;
      return print({ tried: names.length, broken }, () => [`${broken.length} of ${names.length} have errors`, ...broken.map(({ name, errors }) => `${name}  ${errors.join('; ')}`)].join('\n'));
    },
  },
};

// ---- Presets and recipes ------------------------------------------------------------------------------------------

const presetNames = () => readdirSync(`${root}presets`).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();

/** Makes a random preset from a number: any, or one with niches or a carved cube. */
const randoms: Record<string, typeof randomPreset> = { random: randomPreset, moorish: randomMoorish };

/** The preset of a name that is not a file: random:<seed>, moorish:<seed>, or a capital of a lost civilization. */
function made(name: string) {
  const [, kind, seed] = /^(random|moorish):(\d+)$/.exec(name) ?? [];
  return kind ? randoms[kind](number(seed)) : found(name);
}

/** Numbers: one, or from one to another. */
function seedsIn(range: string) {
  const [, from, to = from] = /^(\d+)(?:\.\.(\d+))?$/.exec(range) ?? fail(`Expected a number or a range such as 1..12, not ${range}`);
  return Array.from({ length: Math.max(0, number(to) - number(from) + 1) }, (_, i) => number(from) + i);
}

/** The names of single capitals that a name stands for: three for a people, such as lost:17, and more for a range of them, or of random ones. */
function expanded(name: string) {
  const [, kind, range] = /^(lost|random|moorish):([\d.]+)$/.exec(name) ?? [];
  if (!kind) return [name];
  return seedsIn(range).flatMap((seed) => (kind === 'lost' ? findsOf(seed).map(({ name }) => name) : [`${kind}:${seed}`]));
}

/** A name in presets/, a path to a JSON file, a picture saved by these tools, random:<seed>, moorish:<seed>, or a capital of a people, such as lost:17-late. Options are laid on top. */
function load(name: string | undefined, changed = true): Recipe {
  if (!name) fail(`Which preset? There are ${presetNames().join(', ')}`);
  let recipe: Recipe;
  if (name.endsWith('.png')) {
    recipe = recipeIn(readFileSync(name)) ?? fail(`${name} has no recipe in it, so it was not made by \`shot\``);
  } else if (/^(random|moorish|lost):/.test(name)) recipe = { preset: made(name) ?? fail(`${name} is no single capital. Write random:<seed>, or a people and a period, such as ${findsOf(17).map(({ name }) => name).join(', ')}`) };
  else {
    const file = name.endsWith('.json') ? name : presetNames().includes(name) ? `${root}presets/${name}.json` : fail(`There is no preset called ${name}. There are ${presetNames().join(', ')}`);
    try {
      recipe = { preset: JSON.parse(readFileSync(file, 'utf8')) };
    } catch (error) {
      fail(`${file}: ${(error as Error).message}`);
    }
  }
  if (changed) {
    for (const each of options.set) {
      const [, path, value] = /^([^=]+)=([^]*)$/.exec(each) ?? fail(`--set needs path=value, not ${each}`);
      recipe = change(recipe, path, parsed(value));
    }
    const { show, at, yaw, tilt, dpi, crop } = options;
    for (const [key, text] of Object.entries({ show, at, yaw, tilt, dpi })) if (text !== undefined) recipe = change(recipe, `view.${key}`, parsed(text));
    if (crop) recipe = change(recipe, 'view.crop', crop.split(',').map(Number));
  }
  return verified(recipe);
}

/** Complain about mistakes now, not after a browser has started. */
function verified(recipe: Recipe) {
  readPreset(recipe.preset);
  readInk(recipe.ink);
  readView(recipe.view);
  return recipe;
}

/** The values to sweep over: a list, or six steps from one number to another. */
function valuesOf(path: string, range: string) {
  if (!range.includes('..')) return range.split(',').map(parsed);
  const [from, to] = range.split('..').map(number);
  const steps = Array.from({ length: 6 }, (_, i) => from + ((to - from) * i) / 5);
  return [...new Set(steps.map((x) => (whole.has(path.split('.').at(-1)!) ? Math.round(x) : Number(x.toFixed(4)))))];
}

const number = (text: string) => (text.trim() && Number.isFinite(Number(text)) ? Number(text) : fail(`Expected a number, not ${text || 'nothing'}`));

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

interface Item {
  caption: string;
  recipe: Recipe;
}

/** What is wrong with each of several capitals. */
const remarksOn = (items: Item[]) =>
  items.flatMap(({ caption, recipe }) => {
    const report = check(build(recipe.preset));
    flag(report);
    return problems(report).map((problem) => `${caption}: ${problem}`);
  });

/** Draw several capitals on one sheet. */
async function montage(large: Item[], across: number, name: string, remarks?: string[]) {
  const items = large.map(({ caption, recipe }) => ({ caption, recipe: { ...recipe, ink: { neck: SMALL, ...recipe.ink } } }));
  const { url, dpi, width, height } = await withPage((page) =>
    page.evaluate(([items, across]) => {
      const { sheet, dpi } = window.orders.montage(items, across);
      return { url: sheet.toDataURL(), dpi, width: sheet.width, height: sheet.height };
    }, [items, options.columns ? number(options.columns) : across] as const),
  );
  const file = save(stamp(decode(url), dpi), name);
  return print({ file, width, height, dpi, remarks }, () => [`${file}  ${width} x ${height} at ${Math.round(dpi)} dpi`, ...(remarks ?? [])].join('\n'));
}

const decode = (url: string) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
const nameFor = (name: string, what: string) => `${basename(name).replace(/\.(png|json)$/, '').replace(':', '-')}-${what}`;

function save(png: Uint8Array, name: string) {
  const file = resolve(options.out ?? `${root}out/${name}.png`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, png);
  return file;
}

// ---- The command line ---------------------------------------------------------------------------------------------

/** parseArgs takes whatever starts with a minus for an option, so negative numbers pass through it in disguise. */
function readOptions(args: string[]) {
  const MINUS = '\uE000';
  const undisguised = <T>(x: T): T => JSON.parse(JSON.stringify(x).replaceAll(MINUS, '-'));
  try {
    const { values, positionals } = parseArgs({
      args: args.map((arg) => arg.replace(/^-(?=[\d.])/, MINUS)),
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
    return { options: undisguised(values), positionals: undisguised(positionals) };
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}

// ---- Words --------------------------------------------------------------------------------------------------------

function print<T>(result: T, words: () => string) {
  console.log(options.json ? JSON.stringify(result, null, 2) : words());
}

const flag = (report: Report) => {
  if (report.findings.some((f) => f.level === 'error')) process.exitCode = 1;
};

function describe(report: Report) {
  const f = (x: number) => x.toFixed(3);
  const storeys = [report, ...report.below].map(({ rings, volutes, creatures, falls }, i) => ({ at: 'on.'.repeat(i), rings, volutes, creatures, falls }));
  const rings = storeys.flatMap(({ at, rings }) => rings.map((r) => ({
    ring: at + r.ring,
    leaves: r.leaves,
    'top asked': f(r.top.asked),
    'top built': f(r.top.built),
    'turn asked': f(r.turnStart.asked),
    'turn built': f(r.turnStart.built),
    'furthest out': f(r.furthest),
    'room left': f(-r.overReach),
    'moved out': f(r.nested),
  })));
  return [
    `${report.title}: ${report.parts} parts, ${report.triangles} triangles`,
    `sits on a neck ${f(report.neck.diameter)} across at height ${f(report.neck.y)}; carries a beam on a flat top ${f(report.bearing.width)} by ${f(report.bearing.depth)} at ${f(report.bearing.y)}`,
    columns(rings),
    ...storeys.flatMap(({ at, volutes }) => (volutes ? [columns([{ [`${at}volutes`]: volutes.attach, 'radius asked': f(volutes.radius.asked), 'radius built': f(volutes.radius.built), top: f(volutes.top), bottom: f(volutes.bottom), 'furthest out': f(volutes.furthest) }])] : [])),
    ...storeys.flatMap(({ at, creatures }) => (creatures ? [columns([{ [`${at}creatures`]: creatures.kind, top: f(creatures.top), bottom: f(creatures.bottom), 'furthest out': f(creatures.furthest) }])] : [])),
    ...storeys.flatMap(({ at, falls }) => (falls ? [columns([{ [`${at}abacus.falls`]: falls.kind, 'bottom asked': f(falls.bottom.asked), 'bottom built': f(falls.bottom.built), 'furthest out': f(falls.furthest) }])] : [])),
    ...(report.findings.length ? problems(report) : ['nothing to report']),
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

// ---- Many presets, on every core ------------------------------------------------------------------------------------

type Broken = { name: string; errors: string[] };

const tryAll = (names: string[]) =>
  new Promise<Broken[]>((done, failed) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: names, execArgv: ['--disable-warning=ExperimentalWarning'] });
    worker.on('message', done);
    worker.on('error', failed);
  });

function tryOut(name: string): Broken {
  try {
    const { findings } = check(build(load(name, false).preset));
    const found = findings.filter(({ level }) => level === 'error');
    const kindOf = ({ code, at }: (typeof found)[number]) => `${code} ${at}`;
    const errors = [...new Set(found.map(kindOf))].map((kind) => {
      const [{ at, message }, ...more] = found.filter((each) => kindOf(each) === kind);
      return `${at} ${message}${more.length ? ` (and ${more.length} more like it)` : ''}`; // every leaf of a ring can have the same flaw
    });
    return { name, errors };
  } catch (error) {
    return { name, errors: [String(error)] };
  }
}

// ---- Start --------------------------------------------------------------------------------------------------------

if (!isMainThread) parentPort!.postMessage((workerData as string[]).map(tryOut).filter((b) => b.errors.length));
else {
  const [name, ...args] = positionals;
  const command = commands[name];
  if (!command) {
    if (name) console.log(`There is no command called ${name}.\n`);
    console.log(`npm run orders -- <command> [options]\n
${Object.entries(commands).map(([name, { use, help }]) => `  ${`${name} ${use}`.padEnd(46)}${help}`).join('\n')}\n
A preset is a name in presets/, a JSON file, a picture made by \`shot\`, random:<seed>, moorish:<seed> (with niches or a
carved cube), or lost:<number>-early, -high or -late.\n
  --set path=value   change a setting, as often as you like; \`settings\` lists the paths
  --show view        ${shows.join(', ')}
                     (why: outlines black, edges blue, folds red, lobes purple, seams green, creases orange;
                     rulings: how shading lines run, as if there were as many everywhere)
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
