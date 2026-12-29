// One capital with sliders. The settings tables decide which sliders there are, so a new setting shows up by itself.
import GUI from 'three/addons/libs/lil-gui.module.min.js';
import { shows } from '../ink/renderer.ts';
import { inkSettings, readInk } from '../ink/settings.ts';
import { abacusSettings, beadSettings, bellSettings, moldingSettings, readPreset, ringSettings } from '../model/preset.ts';
import { Mistake, whole, type Raw, type Table } from '../model/settings.ts';
import { canvas, draw, inspect, pictureOf, presets, probe } from './api.ts';
import { change, parsed, type Recipe } from './recipe.ts';
import { explain, problems } from './words.ts';

const DPI = 600;

export function showEditor(main: HTMLElement, name: string, given: string[]) {
  const changes = new Map(given.map((each) => [each.slice(0, each.indexOf('=')), parsed(each.slice(each.indexOf('=') + 1))]));
  const changed = (recipe: Recipe) => [...changes].reduce((r, [path, value]) => change(r, path, value), recipe);
  // With every default spelled out, each slider has a value to start from.
  const original = { preset: readPreset(presets[name]) as unknown as Raw, ink: readInk() as Raw, view: { show: 'ink', yaw: 0, tilt: 0 } } as const;

  main.className = 'editor';
  document.title = String(presets[name].title ?? name);
  main.innerHTML = `
    <section>
      <header><a href="#">All capitals</a><h1></h1><p></p></header>
      <div class="drawing"></div>
      <pre class="answer">Click the drawing to ask what is there and why it is inked.</pre>
      <pre class="findings"></pre>
      <footer></footer>
    </section>
    <aside></aside>`;
  const part = (selector: string) => main.querySelector<HTMLElement>(selector)!;
  part('h1').textContent = document.title;
  part('header p').textContent = String(presets[name].note ?? '');

  // ---- Drawing ----

  let next = 0;
  let resting = 0;
  const redraw = () => {
    cancelAnimationFrame(next);
    next = requestAnimationFrame(() => {
      if (!main.contains(part('.findings'))) return;
      const recipe = changed(original);
      history.replaceState(null, '', `#${[name, ...[...changes].map(([path, value]) => `${path}=${value}`)].join('&')}`);
      told(() => {
        draw({ ...recipe, view: { ...recipe.view, dpi: DPI } });
        part('.drawing').replaceChildren(canvas());
      });
      // Checking takes longer than drawing, so it waits until the slider rests.
      clearTimeout(resting);
      resting = window.setTimeout(() => told(() => problems(inspect(recipe.preset)).join('\n') || 'Nothing to report.'), 250);
    });
  };
  /** Show the outcome under the drawing. A setting that cannot work is explained there too. */
  const told = (work: () => string | void) => {
    try {
      const words = work();
      if (words) part('.findings').textContent = words;
    } catch (error) {
      if (!(error instanceof Mistake)) throw error;
      part('.findings').textContent = error.message;
    }
  };

  part('.drawing').onclick = ({ target, clientX, clientY }) => {
    if (!(target instanceof HTMLCanvasElement)) return;
    const box = target.getBoundingClientRect();
    const [x, y] = [Math.floor(((clientX - box.left) / box.width) * target.width), Math.floor(((clientY - box.top) / box.height) * target.height)];
    part('.answer').textContent = [`At ${x},${y}:`, ...explain(probe(x, y))].join('\n');
  };

  // ---- Sliders ----

  const gui = new GUI({ container: part('aside'), title: 'Settings' });
  const now = changed(original) as { preset: Raw; ink: Raw; view: Raw };
  const slider = (folder: GUI, holder: Raw, key: string, path: string, ...range: unknown[]) => {
    const start = path.split('.').reduce((at: any, step) => at[step], path.startsWith('ink.') || path.startsWith('view.') ? original : original.preset);
    return folder.add(holder as Record<string, number>, key, ...(range as [number])).onChange((value: unknown) => {
      if (value === start) changes.delete(path);
      else changes.set(path, value);
      redraw();
    });
  };
  const sliders = (folder: GUI, table: Table, holder: unknown, at: string) => {
    for (const [key, [, min, max, help]] of Object.entries(table)) {
      const step = whole.has(key) ? 1 : 10 ** Math.floor(Math.log10((max - min) / 100));
      slider(folder, holder as Raw, key, at + key, min, max, step).domElement.title = help;
    }
  };

  const { bell, bead, rings, abacus } = now.preset as unknown as ReturnType<typeof readPreset>;
  sliders(gui.addFolder('Bell').close(), bellSettings, bell, 'bell.');
  if (bead) sliders(gui.addFolder('Bead').close(), beadSettings, bead, 'bead.');
  rings.forEach((ring, i) => sliders(gui.addFolder(`Ring ${i}`), ringSettings, ring, `rings.${i}.`));
  const block = gui.addFolder('Abacus').close();
  sliders(block, abacusSettings, abacus, 'abacus.');
  abacus.moldings.forEach((molding, i) => sliders(block.addFolder(`Molding ${i} (${molding.type})`), moldingSettings, molding, `abacus.moldings.${i}.`));
  sliders(gui.addFolder('Ink, in mm on paper').close(), inkSettings, now.ink, 'ink.');
  const view = gui.addFolder('View').close();
  slider(view, now.view, 'show', 'view.show', shows);
  slider(view, now.view, 'yaw', 'view.yaw', -180, 180, 1);
  slider(view, now.view, 'tilt', 'view.tilt', -30, 60, 1);

  // ---- Taking it elsewhere ----

  const button = (label: string, act: () => Promise<void>) => {
    const made = document.createElement('button');
    made.textContent = label;
    made.onclick = async () => {
      await act();
      made.textContent = 'Done';
      setTimeout(() => (made.textContent = label), 1200);
    };
    part('footer').append(made);
  };
  button('Copy preset', () => navigator.clipboard.writeText(JSON.stringify(changed({ preset: presets[name] }).preset, null, 2)));
  button('Copy command', () => navigator.clipboard.writeText(['npm run orders -- shot', name, ...[...changes].map(([path, value]) => `--set ${path}=${value}`)].join(' ')));
  button('Save picture', async () => {
    const recipe = changed({ preset: presets[name] });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await pictureOf({ ...recipe, view: { ...recipe.view, dpi: DPI } }));
    link.download = `${name}.png`;
    link.click();
    URL.revokeObjectURL(link.href);
  });
  button('Undo all changes', async () => void (location.hash = name));

  redraw();
}
