// Draws in a headless browser, through the same door as the command line.
import { crc32 } from 'node:zlib';
import { expect, it } from 'vitest';
import { recipeIn, stamp } from '../src/app/png.ts';
import { withPage } from '../tools/page.ts';

it('draws at print size, the same each time, and whatever the resolution', async () => {
  const seen = await withPage((page) =>
    page.evaluate(() => {
      const { draw, canvas, presets, probe } = window.orders;
      const pixels = () => {
        const { width, height } = canvas();
        const copy = Object.assign(document.createElement('canvas'), { width, height });
        const pen = copy.getContext('2d')!;
        pen.drawImage(canvas(), 0, 0);
        return { width, height, data: pen.getImageData(0, 0, width, height).data };
      };
      const ink = ({ data }: { data: Uint8ClampedArray }) => data.reduce((sum, v, i) => sum + (i % 4 === 1 ? 255 - v : 0), 0) / (data.length / 4) / 255;
      const recipe = { preset: presets.pergamene };
      const { frame, width } = draw({ ...recipe, view: { dpi: 200 } });
      const first = pixels();
      // The shaft is 2 neck radii wide and 36 mm on paper. Look for both of its sides in the last row.
      const last = Array.from({ length: first.width }, (_, x) => first.data[((first.height - 1) * first.width + x) * 4] < 128);
      const middle = probe(Math.round((-frame.x0 / (frame.x1 - frame.x0)) * width), Math.round(first.height * 0.5));
      draw({ ...recipe, view: { dpi: 200 } });
      const second = pixels();
      draw({ ...recipe, view: { dpi: 300 } });
      const finer = pixels();
      return { shaft: last.lastIndexOf(true) - last.indexOf(true), part: middle.part?.name, same: first.data.every((v, i) => v === second.data[i]), ink: ink(first), finerInk: ink(finer) };
    }),
  );
  const neck = (36 / 25.4) * 200;
  expect(seen.shaft).toBeGreaterThan(neck - 1);
  expect(seen.shaft).toBeLessThan(neck + 5); // the outline straddles the edge
  expect(seen.part).toBe('rings.1/leaf-00');
  expect(seen.same).toBe(true);
  expect(seen.ink).toBeGreaterThan(0.1);
  expect(seen.ink).toBeLessThan(0.4);
  expect(Math.abs(seen.finerInk - seen.ink)).toBeLessThan(0.02);
});

it('writes the recipe into a picture as valid PNG chunks', () => {
  const recipe = { preset: { title: 'Palmette Ä 葉', rings: [{ count: 3 }] } };
  const blank = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const png = Buffer.from(stamp(blank, 300, recipe));
  expect(recipeIn(png)).toEqual(recipe);
  expect(recipeIn(blank)).toBeUndefined();
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) {
    const end = at + 8 + png.readUInt32BE(at);
    expect(png.readUInt32BE(end), png.toString('latin1', at + 4, at + 8)).toBe(crc32(png.subarray(at + 4, end)));
  }
});
