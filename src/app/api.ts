// What the page can do, as plain functions. The page uses them itself, and tools reach them as `window.orders`.
import { createInk, type Probe } from '../ink/renderer.ts';
import { readInk, readView, type Box } from '../ink/settings.ts';
import { layout } from '../model/acanthus.ts';
import { assemble, type Capital } from '../model/assemble.ts';
import { check, type Report } from '../model/check.ts';
import { readPreset } from '../model/preset.ts';
import { Mistake, type Raw } from '../model/settings.ts';
import { stamp } from './png.ts';
import type { Recipe } from './recipe.ts';

/** Every file in presets/, by name. */
export const presets: Record<string, Raw> = Object.fromEntries(
  Object.entries(import.meta.glob<Raw>('../../presets/*.json', { eager: true, import: 'default' })).map(([path, preset]) => [path.slice(path.lastIndexOf('/') + 1, -5), preset]),
);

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
let last: { key: string; capital: Capital; ms: number } | undefined;

/** Build a preset, or take it from last time if nothing changed. */
function capitalFrom(preset: Raw) {
  const key = JSON.stringify(preset);
  if (last?.key !== key) {
    const started = performance.now();
    const capital = assemble(readPreset(preset));
    last = { key, capital, ms: performance.now() - started };
  }
  return last;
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

/** The nested leaves of a capital as they are laid out flat, before they are bent. Each lobe has its colour, each leaflet its number at its tip. */
export function flat(preset: Raw) {
  const scale = 900; // pixels for each neck radius
  const leaves = capitalFrom(preset).capital.rings.filter(({ ring }) => ring.lobes).map(({ index, fit }) => {
    const pieces = layout(fit.shape).sort((a, b) => Number(b.black ?? 0) - Number(a.black ?? 0)); // the floors of the eyes lie below everything
    const outlines = pieces.map(({ rows, at }) => [...rows.map((t) => at(-1, t)), ...rows.map((t) => at(1, t)).reverse()]);
    const [x, y] = [0, 1].map((k) => Math.max(...outlines.flat().map((point) => point[k])));
    return { index, pieces, outlines, width: 2 * x * scale + 80, height: y * scale + 80 };
  });
  if (!leaves.length) throw new Mistake('No ring of this capital has lobes, and only leaves with lobes are laid out flat');
  const sheet = document.createElement('canvas');
  sheet.width = leaves.reduce((sum, { width }) => sum + width, 0);
  sheet.height = Math.max(...leaves.map(({ height }) => height));
  const pen = sheet.getContext('2d')!;
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, sheet.width, sheet.height);
  pen.font = '14px sans-serif';
  pen.textAlign = 'center';
  let left = 0;
  for (const { index, pieces, outlines, width } of leaves) {
    const onSheet = ([x, y]: [number, number]) => [left + width / 2 + x * scale, sheet.height - 40 - y * scale] as const;
    pieces.forEach(({ lobe, black }, i) => {
      const outline = new Path2D();
      for (const point of outlines[i]) outline.lineTo(...onSheet(point));
      outline.closePath();
      pen.fillStyle = black ? '#000' : `hsl(${lobe * 137.5} 55% 75%)`;
      pen.fill(outline);
      pen.stroke(outline);
    });
    pen.fillStyle = '#000';
    pen.fillText(`rings.${index}`, left + width / 2, sheet.height - 12);
    for (const { name, at } of pieces) {
      if (name.includes('leaflet')) pen.fillText(name.slice(name.lastIndexOf('-') + 1), ...onSheet(at(0, 0.96)));
      else if (!name.endsWith('eye')) pen.fillText(name, ...onSheet(at(0, 0.5)));
    }
    left += width;
  }
  return sheet;
}

/** Draw several recipes on one canvas, in rows, each with a caption. All stand on the same line. */
export function montage(items: { recipe: Recipe; caption: string }[], columns: number, paper = '#f6f2e9') {
  const shots = items.map(({ recipe, caption }) => {
    const { width, height, dpi } = draw(recipe);
    return { picture: copyOf(canvas()), width, height, dpi, caption };
  });
  const dpi = Math.max(...shots.map((s) => s.dpi));
  const line = Math.max(16, Math.round(dpi / 14));
  const cell = { width: Math.max(...shots.map((s) => s.width)) + line, height: Math.max(...shots.map((s) => s.height)) + 2 * line };
  const sheet = document.createElement('canvas');
  sheet.width = cell.width * Math.min(columns, shots.length);
  sheet.height = cell.height * Math.ceil(shots.length / columns);
  const pen = sheet.getContext('2d')!;
  pen.fillStyle = paper;
  pen.fillRect(0, 0, sheet.width, sheet.height);
  pen.fillStyle = '#1a1614';
  pen.font = `${line}px Georgia, 'Times New Roman', serif`;
  pen.textAlign = 'center';
  pen.globalCompositeOperation = 'multiply'; // the drawings are ink on white
  shots.forEach(({ picture, width, height, caption }, i) => {
    const [x, y] = [(i % columns) * cell.width, Math.floor(i / columns) * cell.height];
    pen.drawImage(picture, x + Math.round((cell.width - width) / 2), y + cell.height - 2 * line - height);
    pen.fillText(caption, x + cell.width / 2, y + cell.height - 0.75 * line);
  });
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
