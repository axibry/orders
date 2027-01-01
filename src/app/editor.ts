// One capital, drawn as large as the window allows, with sliders. The settings tables decide which sliders there are, so a
// new setting shows up by itself.
import GUI from 'three/addons/libs/lil-gui.module.min.js';
import { DPI, inkSettings, readInk, readView, shows, viewSettings } from '../ink/settings.ts';
import { clamp } from '../model/math.ts';
import { readPreset, tablesIn, type Preset } from '../model/preset.ts';
import { Mistake, whole, type Raw, type Table } from '../model/settings.ts';
import { canvas, draw, frameOf, inspect, pictureOf, presetOf, PRINTER, probe } from './api.ts';
import { change, parsed, type Recipe } from './recipe.ts';
import { explain, problems } from './words.ts';

const CLOSEST = 1 / 60; // how much of the paper a pixel of the page covers when you look as closely as you can, in mm
const CLEAR = 2.6; // pixels of the screen between two shading lines; any closer, they run together into wavy patterns

/** `left` is aborted when the visitor moves on. */
export function showEditor(main: HTMLElement, name: string, given: string[], left: AbortSignal) {
  const own = presetOf(name)!;
  const changes = new Map(given.map((each) => [each.slice(0, each.indexOf('=')), parsed(each.slice(each.indexOf('=') + 1))]));
  const changed = (recipe: Recipe) => [...changes].reduce((r, [path, value]) => change(r, path, value), recipe);
  // With every default spelled out, each slider has a value to start from.
  const original = { preset: readPreset(own) as unknown as Raw, ink: readInk() as Raw, view: readView() as unknown as Raw };

  const [zoom, click] = matchMedia('(pointer: coarse)').matches ? ['Pinch', 'Tap'] : ['Scroll', 'Click'];
  main.className = 'editor';
  document.title = String(own.title ?? name);
  main.innerHTML = `
    <section>
      <header><a class="back"></a><h1></h1><p></p></header>
      <div class="drawing"></div>
      <footer><pre class="findings"></pre></footer>
    </section>
    <aside>
      <div class="settings"></div>
      <pre class="answer">${zoom} to look closer. Drag to move.\n${click} to ask what is there and why it is inked.</pre>
    </aside>`;
  const part = (selector: string) => main.querySelector<HTMLElement>(selector)!;
  part('h1').textContent = document.title;
  part('header p').textContent = String(own.note ?? '');
  const [, people] = /^lost:(\d+)/.exec(name) ?? [];
  Object.assign(part('.back'), people ? { href: `#lost:${people}`, textContent: 'Lost civilizations' } : { href: '#', textContent: 'All capitals' });
  const room = part('.drawing');

  // ---- Drawing ----

  /** What the room shows: the point in its middle, and how much of the drawing one of its pixels covers, in neck radii. */
  let scene = { x: 0, y: 0, perPixel: 1 };
  let next = 0;
  let resting = 0;
  /** Draw now, quickly. Once nothing has changed for a moment, draw it again with care, and check what was built. */
  const redraw = () => {
    cancelAnimationFrame(next);
    clearTimeout(resting);
    next = requestAnimationFrame(() => {
      if (left.aborted) return;
      const recipe = changed(original);
      told(() => fill(recipe, true));
      resting = window.setTimeout(() => {
        if (left.aborted) return;
        const address = [...changes].map(([path, value]) => `${path}=${typeof value === 'object' ? JSON.stringify(value) : value}`);
        history.replaceState(null, '', `#${[name, ...address].join('&')}`);
        told(() => fill(recipe, false));
        told(() => problems(inspect(recipe.preset)).join('\n') || 'Nothing to report.');
      }, 250);
    });
  };
  /** Make the drawing as large as fits, with one of its pixels for each pixel of the screen. */
  const fill = (recipe: Recipe, draft: boolean): void => {
    const { x0, y0, x1, y1 } = frameOf(recipe);
    scene = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, perPixel: Math.max((x1 - x0) / room.clientWidth, (y1 - y0) / room.clientHeight) };
    const { dpi, enlarged } = density(recipe);
    // If its lines are too fine for the screen, draw it as if it were smaller on paper, which makes them bolder.
    const { neck, pitch } = recipe.ink as Record<string, number>;
    const smaller = Math.max((neck * pitch * dpi) / 25.4 / CLEAR, inkSettings.neck[1]);
    if (smaller < 0.95 * neck) return fill({ ...recipe, ink: { ...recipe.ink, neck: smaller } }, draft);
    draw({ ...recipe, view: { ...recipe.view, draft, dpi } });
    canvas().style.width = `${(canvas().width / devicePixelRatio) * enlarged}px`;
    if (canvas().parentElement !== room) room.replaceChildren(canvas());
  };
  /** Dots per inch of the paper as it lies on the screen now, within what can be drawn. Beyond that, the drawing is enlarged. */
  const density = (recipe: Recipe) => {
    const wanted = (25.4 * devicePixelRatio) / (scene.perPixel * mmPerRadius(recipe));
    const dpi = clamp(wanted, ...DPI);
    return { dpi, enlarged: wanted / dpi };
  };
  const mmPerRadius = ({ ink }: Recipe) => Number(ink!.neck) / 2;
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
  new ResizeObserver(redraw).observe(room);

  // ---- Looking closer ----

  /** Show another part of the drawing. Asked for more than there is, show all of it. */
  const look = (x: number, y: number, perPixel: number) => {
    const all = frameOf(change(change(changed(original), 'view.crop', undefined), 'view.at', undefined));
    const [wide, high] = [room.clientWidth, room.clientHeight];
    changes.delete('view.at');
    if (wide * perPixel >= all.x1 - all.x0 && high * perPixel >= all.y1 - all.y0) changes.delete('view.crop');
    else {
      changes.set('view.crop', [x - (wide / 2) * perPixel, y - (high / 2) * perPixel, x + (wide / 2) * perPixel, y + (high / 2) * perPixel].map((v) => Number(v.toFixed(4))));
      scene = { x, y, perPixel };
    }
    redraw();
  };
  /** Come closer by a factor, while the point under the pointer stays where it is. */
  const approach = ({ clientX, clientY }: MouseEvent, factor: number) => {
    const box = room.getBoundingClientRect();
    const [right, up] = [clientX - box.left - box.width / 2, box.top + box.height / 2 - clientY];
    const perPixel = Math.max(scene.perPixel / factor, CLOSEST / mmPerRadius(changed(original)));
    const less = scene.perPixel - perPixel;
    look(scene.x + right * less, scene.y + up * less, perPixel);
  };
  room.onwheel = (event) => {
    event.preventDefault();
    approach(event, Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.002) * (event.deltaMode ? 30 : 1)));
  };

  // One finger or the mouse moves the drawing. A second finger zooms.
  const held = new Map<number, PointerEvent>();
  let clicking = false;
  room.onpointerdown = (event) => {
    room.setPointerCapture(event.pointerId);
    held.set(event.pointerId, event);
    clicking = held.size === 1;
  };
  room.onpointermove = (event) => {
    const before = held.get(event.pointerId);
    if (!before) return;
    const [right, down] = [event.clientX - before.clientX, event.clientY - before.clientY];
    if (clicking && Math.hypot(right, down) < 4) return; // a click with an unsteady hand
    clicking = false;
    held.set(event.pointerId, event);
    const other = [...held.values()].find((each) => each !== event);
    const apart = (from: PointerEvent) => Math.hypot(from.clientX - other!.clientX, from.clientY - other!.clientY);
    if (other) approach(other, apart(event) / Math.max(1, apart(before)));
    else if (changes.has('view.crop')) look(scene.x - right * scene.perPixel, scene.y + down * scene.perPixel, scene.perPixel);
  };
  room.onpointerup = room.onpointercancel = ({ pointerId, type, clientX, clientY }) => {
    held.delete(pointerId);
    if (!clicking || type !== 'pointerup') return;
    const box = canvas().getBoundingClientRect();
    const [x, y] = [Math.floor(((clientX - box.left) / box.width) * canvas().width), Math.floor(((clientY - box.top) / box.height) * canvas().height)];
    if (x >= 0 && y >= 0 && x < canvas().width && y < canvas().height) part('.answer').textContent = [`At ${x},${y}:`, ...explain(probe(x, y))].join('\n');
  };

  // ---- Sliders ----

  const gui = new GUI({ container: part('.settings'), title: 'Settings' });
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

  // If capitals stand on each other, each has a folder of its own, and only that of the one on top is open.
  const tables = tablesIn(now.preset as unknown as Preset);
  const below = (at: string) => at.split('on.').length - 1;
  const most = Math.max(0, ...tables.map(({ at }) => below(at)));
  const storeys = Array.from({ length: most + 1 }, (_, k) => (most ? gui.addFolder(`Storey ${most + 1 - k}${k ? '' : ', on top'}`) : gui));
  for (const storey of storeys.slice(1)) storey.close();
  for (const { title, at, table, values } of tables) {
    const folder = storeys[below(at)].addFolder(title);
    if (!/^(on\.)*(rings|friezes|niches|cube|volutes|creatures|abacus\.falls)/.test(at)) folder.close(); // what gives a capital its character stays open
    sliders(folder, table, values, at);
  }
  sliders(gui.addFolder('Ink, in mm on paper').close(), inkSettings, now.ink, 'ink.');
  const view = gui.addFolder('View').close();
  slider(view, now.view, 'show', 'view.show', shows);
  sliders(view, viewSettings, now.view, 'view.');

  // ---- Taking it elsewhere ----

  const button = (label: string, act: () => Promise<void>) => {
    const made = document.createElement('button');
    made.textContent = label;
    made.onclick = async () => {
      await act();
      made.textContent = 'Done';
      setTimeout(() => (made.textContent = label), 1200);
    };
    part('.findings').before(made);
  };
  const quoted = (value: unknown) => (typeof value === 'object' ? `'${JSON.stringify(value)}'` : value);
  button('Copy preset', () => navigator.clipboard.writeText(JSON.stringify(changed({ preset: own }).preset, null, 2)));
  button('Copy command', () => navigator.clipboard.writeText(['npm run orders -- shot', name, ...[...changes].map(([path, value]) => `--set ${path}=${quoted(value)}`)].join(' ')));
  button('Save picture', async () => {
    const link = document.createElement('a');
    const dpi = Math.max(PRINTER, density(changed(original)).dpi); // a detail is saved as sharp as it is on the screen
    link.href = URL.createObjectURL(await pictureOf(change(changed({ preset: own }), 'view.dpi', dpi)));
    link.download = `${name.replace(':', '-')}.png`;
    link.click();
    URL.revokeObjectURL(link.href);
    redraw();
  });
  button('Undo all changes', async () => void (location.hash = name));
}
