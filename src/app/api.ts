// What the page can do, as plain functions. The page uses them itself, and tools reach them as `window.orders`.
import { createInk, type Probe } from '../ink/renderer.ts';
import { readInk, readView, type Box } from '../ink/settings.ts';
import { layout } from '../model/acanthus.ts';
import { assemble, storeysOf, type Capital } from '../model/assemble.ts';
import { check, type Report } from '../model/check.ts';
import type { Piece } from '../model/flat.ts';
import { found } from '../model/invent.ts';
import { readPreset } from '../model/preset.ts';
import { Mistake, type Raw } from '../model/settings.ts';
import type { Fit } from '../model/shape.ts';
import { stamp } from './png.ts';
import type { Recipe } from './recipe.ts';

/** Every file in presets/, by name. */
export const presets: Record<string, Raw> = Object.fromEntries(
  Object.entries(import.meta.glob<Raw>('../../presets/*.json', { eager: true, import: 'default' })).map(([path, preset]) => [path.slice(path.lastIndexOf('/') + 1, -5), preset]),
);

/** The preset of a name: that of a file, or `lost:<number>-<period>` for a capital of a lost civilization. */
export const presetOf = (name: string): Raw | undefined => (Object.hasOwn(presets, name) ? presets[name] : found(name));

/** Dots per inch for pictures that go to a printer. */
export const PRINTER = 600;

export interface Drawing {
  width: number;
  height: number;
  dpi: number;
  /** The part of the page that is shown, in neck radii. */
  frame: Box;
  ms: { build: number; draw: number };
}

let ink: ReturnType<typeof createInk> | undefined;
/** The last few capitals, newest first. A people built three, and a row of drawings needs to know the width of all before the first is drawn. */
const recent: { key: string; capital: Capital; ms: number }[] = [];
const KEPT = 3;

/** Build a preset, or take it from before if nothing changed. */
function capitalFrom(preset: Raw) {
  const key = JSON.stringify(preset);
  const known = recent.findIndex((each) => each.key === key);
  if (known >= 0) recent.unshift(...recent.splice(known, 1));
  else {
    const started = performance.now();
    const capital = assemble(readPreset(preset));
    recent.unshift({ key, capital, ms: performance.now() - started });
    recent.splice(KEPT);
  }
  return recent[0];
}

/** Draw a recipe on `canvas()`. It stays there, ready for `probe`, until the next drawing. */
export function draw(recipe: Recipe): Drawing {
  const { capital, ms } = capitalFrom(recipe.preset);
  const [settings, view] = [readInk(recipe.ink), readView(recipe.view)];
  ink ??= createInk();
  const started = performance.now();
  const { frame, dpi } = ink.draw(capital, settings, view);
  return { width: ink.canvas.width, height: ink.canvas.height, dpi, frame, ms: { build: ms, draw: performance.now() - started } };
}

export const canvas = () => ink!.canvas;

/** The part of the page a recipe shows, in neck radii, without drawing it. */
export const frameOf = (recipe: Recipe): Box => (ink ??= createInk()).frameOf(capitalFrom(recipe.preset).capital, readInk(recipe.ink), readView(recipe.view));

/** Draw a recipe and return it as a PNG that carries its print size and the recipe itself. */
export async function pictureOf(recipe: Recipe): Promise<Blob> {
  const { dpi } = draw(recipe);
  const png = await new Promise<Blob>((done) => canvas().toBlob((blob) => done(blob!)));
  return new Blob([stamp(new Uint8Array(await png.arrayBuffer()), dpi, recipe) as BlobPart], { type: 'image/png' });
}

/** What is at a pixel of the last drawing, counted from its upper left corner, and why is there ink? */
export const probe = (x: number, y: number): Probe => ink!.probe(x, y);

/** Is anything wrong with this preset, and what did the solver change? */
export const inspect = (preset: Raw): Report => check(capitalFrom(preset).capital);

/**
 * What is laid out flat, before it is bent into place: leaves with lobes, the volute at the right of the front with the leaves beside
 * it, the scroll that falls at the left of the front, and the right one of two bulls. Each lobe has its colour, each leaflet its number
 * at its tip. Of other things in a row, such as locks of hair, the first has its name and the others only their number.
 */
export function flat(preset: Raw) {
  type Shown = Piece & { lobe: number; sunk?: boolean };
  const sheets = storeysOf(capitalFrom(preset).capital).reverse().flatMap(({ at, capital: { preset, rings, falls, core } }) => {
    const flattened = (title: string, { shape }: Fit) => ({ title: at + title, pieces: layout(shape).sort((a, b) => Number(b.sunk ?? 0) - Number(a.sunk ?? 0)) }); // the floors of the eyes lie below everything
    const own: { title: string; pieces: Shown[] }[] = rings.filter(({ ring }) => ring.lobes).map(({ index, fit }) => flattened(`rings.${index}`, fit));
    if (falls?.leaf?.fit.shape.look.lobes) own.push(flattened('abacus.falls', falls.leaf.fit));
    for (const [title, volute] of [['volutes', core.volute], ['abacus.falls', falls?.volute]] as const) if (volute) own.push({ title: at + title, pieces: [volute.channel, ...volute.edges.flat(), ...(volute.leaves ?? [])].map((piece, lobe) => ({ ...piece, lobe })) });
    core.friezes.forEach((sheet, i) => own.push({ title: `${at}${i < preset.friezes.length ? `friezes.${i}` : 'abacus.frieze'}`, pieces: sheet as Shown[] }));
    if (core.creature) own.push({ title: `${at}creatures`, pieces: core.creature.map((piece, lobe) => ({ ...piece, lobe })) });
    return own;
  });
  if (!sheets.length) throw new Mistake('This capital has no leaves with lobes, no volutes and no creatures, and nothing else is laid out flat');
  const drawn = sheets.map((sheet) => {
    const outlines = sheet.pieces.map(({ rows, at }) => [...rows.map((t) => at(-1, t)), ...rows.map((t) => at(1, t)).reverse()]);
    const [xs, ys] = [0, 1].map((k) => outlines.flat().map((point) => point[k]));
    return { ...sheet, outlines, x0: Math.min(...xs), y0: Math.min(...ys), wide: Math.max(...xs) - Math.min(...xs), high: Math.max(...ys) - Math.min(...ys) };
  });
  const scale = Math.min(900, 1600 / Math.max(...drawn.flatMap(({ wide, high }) => [wide, high]))); // pixels for each neck radius
  const sheet = document.createElement('canvas');
  sheet.width = drawn.reduce((sum, { wide }) => sum + wide * scale + 80, 0);
  sheet.height = Math.max(...drawn.map(({ high }) => high)) * scale + 80;
  const pen = sheet.getContext('2d')!;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, sheet.width, sheet.height);
  pen.font = '14px sans-serif';
  pen.textAlign = 'center';
  let left = 0;
  for (const { title, pieces, outlines, x0, y0, wide } of drawn) {
    const onSheet = ([x, y]: [number, number]) => [left + 40 + (x - x0) * scale, sheet.height - 40 - (y - y0) * scale] as const;
    pieces.forEach(({ lobe, sunk }, i) => {
      const outline = new Path2D();
      for (const point of outlines[i]) outline.lineTo(...onSheet(point));
      outline.closePath();
      pen.fillStyle = sunk ? '#000' : `hsl(${lobe * 137.5} 55% 75%)`;
      pen.fill(outline);
      pen.stroke(outline);
    });
    pen.fillStyle = '#000';
    pen.fillText(title, left + 40 + (wide * scale) / 2, sheet.height - 12);
    const begun = new Set<string>();
    for (const { name, at } of pieces) {
      const [, row, number] = /^(.*?)-([\d-]+)$/.exec(name) ?? [];
      if (row?.endsWith('leaflet')) pen.fillText(number, ...onSheet(at(0, 0.96)));
      else if (!name.endsWith('eye')) pen.fillText(begun.has(row) ? number : name, ...onSheet(at(0, 0.5)));
      if (row) begun.add(row);
    }
    left += wide * scale + 80;
  }
  return sheet;
}

/** Draw several recipes on one canvas, in rows, each with a caption. All in a row stand on the same line, and take as much of it as they need. */
export function montage(items: { recipe: Recipe; caption: string }[], columns: number, paper = '#f6f2e9') {
  const drawn = items.map(({ recipe, caption }) => {
    const { width, height, dpi } = draw(recipe);
    return { picture: copyOf(canvas()), width, height, dpi, caption };
  });
  const dpi = Math.max(...drawn.map((s) => s.dpi));
  const line = Math.max(16, Math.round(dpi / 14));
  const font = `${line}px Georgia, 'Times New Roman', serif`;
  const sheet = document.createElement('canvas');
  const pen = sheet.getContext('2d')!;
  pen.font = font;
  // A caption can be wider than its picture.
  const shots = drawn.map((shot) => ({ ...shot, room: Math.max(shot.width, Math.ceil(pen.measureText(shot.caption).width)) }));
  const rows = Array.from({ length: Math.ceil(shots.length / columns) }, (_, j) => {
    const shown = shots.slice(j * columns, (j + 1) * columns);
    return { shown, width: shown.reduce((sum, { room }) => sum + room + line, 0), height: Math.max(...shown.map(({ height }) => height)) + 2 * line };
  });
  sheet.width = Math.max(...rows.map(({ width }) => width));
  sheet.height = rows.reduce((sum, { height }) => sum + height, 0);
  pen.fillStyle = paper;
  pen.fillRect(0, 0, sheet.width, sheet.height);
  pen.fillStyle = '#1a1614';
  pen.font = font; // which a canvas forgets when its size changes
  pen.textAlign = 'center';
  pen.globalCompositeOperation = 'multiply'; // the drawings are ink on white
  let foot = 0;
  for (const { shown, width: taken, height: high } of rows) {
    foot += high;
    let x = Math.round((sheet.width - taken + line) / 2);
    for (const { picture, width, height, caption, room } of shown) {
      pen.drawImage(picture, x + Math.round((room - width) / 2), foot - 2 * line - height);
      pen.fillText(caption, x + room / 2, foot - 0.75 * line);
      x += room + line;
    }
  }
  return { sheet, dpi };
}

/** Show what changed between two pictures of the same size: ink that went in red, ink that came in blue. */
export function compare(before: CanvasImageSource & { width: number; height: number }, after: HTMLCanvasElement) {
  if (before.width !== after.width || before.height !== after.height) throw new Mistake(`Cannot compare: one picture is ${before.width} by ${before.height}, the other ${after.width} by ${after.height}`);
  const out = copyOf(after);
  const pen = out.getContext('2d')!;
  const [a, b] = [copyOf(before), after].map((c) => copyOf(c).getContext('2d')!.getImageData(0, 0, out.width, out.height).data);
  const image = pen.createImageData(out.width, out.height);
  let changed = 0;
  for (let i = 0; i < a.length; i += 4) {
    const difference = b[i + 1] - a[i + 1];
    const light = 255 - (255 - b[i + 1]) * 0.35;
    const moved = Math.abs(difference) > 40;
    if (moved) changed++;
    image.data.set(!moved ? [light, light, light, 255] : difference > 0 ? [215, 40, 30, 255] : [30, 70, 215, 255], i);
  }
  pen.putImageData(image, 0, 0);
  return { picture: out, changed: changed / (a.length / 4) };
}

function copyOf(source: CanvasImageSource & { width: number; height: number }) {
  const copy = document.createElement('canvas');
  copy.width = source.width;
  copy.height = source.height;
  copy.getContext('2d')!.drawImage(source, 0, 0);
  return copy;
}
