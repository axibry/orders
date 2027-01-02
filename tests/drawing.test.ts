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
      const recipe = { preset: presets.pergamene, ink: { neck: 36 } };
      const { frame, width } = draw({ ...recipe, view: { dpi: 200 } });
      const first = pixels();
      // The shaft is 2 neck radii wide and 36 mm on paper. Look for both of its sides in the last row.
      const lastRow = ({ width, height, data }: { width: number; height: number; data: Uint8ClampedArray }) => Array.from({ length: width }, (_, x) => data[((height - 1) * width + x) * 4] < 128);
      const last = lastRow(first);
      const middle = probe(Math.round((-frame.x0 / (frame.x1 - frame.x0)) * width), Math.round(first.height * 0.5));
      draw({ ...recipe, view: { dpi: 200 } });
      const second = pixels();
      draw({ ...recipe, view: { dpi: 300 } });
      const finer = pixels();
      draw({ ...recipe, view: { dpi: 100, tilt: 10 } });
      const cutOff = lastRow(pixels()).includes(true); // seen from above, the shaft ends in a round foot
      return { cutOff, shaft: last.lastIndexOf(true) - last.indexOf(true), part: middle.part?.name, same: first.data.every((v, i) => v === second.data[i]), ink: ink(first), finerInk: ink(finer) };
    }),
  );
  const neck = (36 / 25.4) * 200;
  expect(seen.shaft).toBeGreaterThan(neck - 1);
  expect(seen.shaft).toBeLessThan(neck + 5); // the outline straddles the edge
  expect(seen.cutOff).toBe(false);
  expect(seen.part).toBe('rings.1/leaf-00');
  expect(seen.same).toBe(true);
  expect(seen.ink).toBeGreaterThan(0.1);
  expect(seen.ink).toBeLessThan(0.4);
  expect(Math.abs(seen.finerInk - seen.ink)).toBeLessThan(0.02);
});

it('draws a large page in tiles that fit together', async () => {
  const seen = await withPage((page) =>
    page.evaluate(() => {
      const { draw, canvas, presets } = window.orders;
      const recipe = { preset: presets.pergamene };
      const pixels = (x: number, y: number, width: number, height: number) => {
        const copy = Object.assign(document.createElement('canvas'), { width, height });
        const pen = copy.getContext('2d')!;
        pen.drawImage(canvas(), x, y, width, height, 0, 0, width, height);
        return pen.getImageData(0, 0, width, height).data;
      };
      const { frame, width, height } = draw({ ...recipe, view: { dpi: 200 } });
      // A detail is one tile. Take it from the middle, where the tiles of the whole page meet, and at a step of 64 pixels, as tiles are.
      const unit = 25.4 / 200 / 30; // neck radii for each pixel: the neck is 60 mm across
      const [size, left, below] = [256, 64 * Math.round(width / 128) - 128, 64 * Math.round(height / 128) - 128];
      const part = pixels(left, height - below - size, size, size);
      const [x0, y0] = [frame.x0 + left * unit, frame.y0 + below * unit];
      const detail = draw({ ...recipe, view: { dpi: 200, crop: [x0, y0, x0 + size * unit, y0 + size * unit] } });
      const alone = pixels(0, 0, size, size);
      return { width, detail: [detail.width, detail.height], differ: part.filter((v, i) => Math.abs(v - alone[i]) > 40).length / part.length, ink: part.filter((v) => v < 128).length / part.length };
    }),
  );
  expect(seen.detail).toEqual([256, 256]);
  expect(seen.ink).toBeGreaterThan(0.05);
  expect(seen.differ).toBeLessThan(0.001);
});

it('leaves as much white in the deepest shadow as engravers did', async () => {
  const seen = await withPage((page) =>
    page.evaluate(() => {
      const { draw, canvas, presets } = window.orders;
      const [dpi, size] = [250, 16]; // an area is 1.6 mm wide, nearly four lines
      const views = {
        crocket: { crop: [-0.7, 1.1, 0.7, 1.5] }, pergamene: { crop: [0, 0.9, 1.1, 1.3] }, // under the curls
        'tower-of-the-winds': { crop: [-1, 1, 1, 1.9] }, // between the tall leaves, under the abacus
        'alhambra-niches': { crop: [0.9, 3.25, 1.7, 3.95], yaw: 45, tilt: -50 }, // from below, a hollow that turns level toward its upper edge
      };
      return Object.fromEntries(
        Object.entries(views).map(([name, view]) => {
          const { width, height } = draw({ preset: presets[name], view: { dpi, ...view, show: 'hatching' } });
          const copy = Object.assign(document.createElement('canvas'), { width, height });
          const pen = copy.getContext('2d')!;
          pen.drawImage(canvas(), 0, 0);
          const { data } = pen.getImageData(0, 0, width, height);
          let darkest = 0;
          for (let y = 0; y + size <= height; y += size / 2) {
            for (let x = 0; x + size <= width; x += size / 2) {
              let ink = 0;
              for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) ink += 255 - data[4 * ((y + j) * width + x + i)];
              darkest = Math.max(darkest, ink / size ** 2 / 255);
            }
          }
          return [name, darkest];
        }),
      );
    }),
  );
  for (const [name, darkest] of Object.entries(seen)) {
    expect(darkest, name).toBeGreaterThan(0.42); // on the plates measured for SOURCES.md, two or three sets of lines cover 0.44 to 0.60 of it
    expect(darkest, name).toBeLessThan(0.62);
  }
});

it('tones what lies behind with level lines, even in the light, and leaves the ornament in front of it white', async () => {
  const seen = await withPage((page) =>
    page.evaluate(() => {
      const { draw, canvas, presets, probe } = window.orders;
      const { width, height } = draw({ preset: presets['alhambra-lions'], view: { dpi: 200, crop: [-1, 2.3, 1, 3.3], show: 'hatching' } });
      const copy = Object.assign(document.createElement('canvas'), { width, height });
      const pen = copy.getContext('2d')!;
      pen.drawImage(canvas(), 0, 0);
      const { data } = pen.getImageData(0, 0, width, height);
      const found: Record<'behind' | 'front', number[]> = { behind: [], front: [] };
      for (let y = 5; y < height; y += 11) for (let x = 5; x < width; x += 13) {
        const { part, inShadow } = probe(x, y);
        if (part && !inShadow) found[part.ground ? 'behind' : 'front'].push(1 - data[4 * (y * width + x) + 1] / 255);
      }
      return Object.fromEntries(Object.entries(found).map(([name, ink]) => [name, { points: ink.length, ink: ink.reduce((sum, each) => sum + each, 0) / ink.length }]));
    }),
  );
  for (const { points } of Object.values(seen)) expect(points).toBeGreaterThan(200);
  expect(seen.behind.ink).toBeGreaterThan(0.13);
  expect(seen.behind.ink).toBeLessThan(0.3);
  expect(seen.front.ink).toBeLessThan(0.6 * seen.behind.ink);
});

it('spaces the shading lines on a body like those on everything else', async () => {
  const seen = await withPage((page) =>
    page.evaluate(() => {
      const { draw, canvas, presets } = window.orders;
      const areas = { shank: [1.76, 0.03, 1.86, 0.2], belly: [0.2, 0.5, 0.3, 0.8] }; // where the leg and the trunk of a bull are narrow and in shadow
      return Object.fromEntries(
        Object.entries(areas).map(([name, crop]) => {
          const { width, height, dpi } = draw({ preset: presets.persian, view: { dpi: 600, crop, show: 'hatching' } });
          const copy = Object.assign(document.createElement('canvas'), { width, height });
          const pen = copy.getContext('2d')!;
          pen.drawImage(canvas(), 0, 0);
          const { data } = pen.getImageData(0, 0, width, height);
          const dark = (x: number, y: number) => data[4 * (y * width + x) + 1] < 128;
          // Go down the picture in several places. How far is it from where one line begins to where the next one does?
          const gaps = Array.from({ length: Math.floor(width / 4) }, (_, i) => {
            const begin = Array.from({ length: height - 1 }, (_, y) => y).filter((y) => !dark(4 * i, y) && dark(4 * i, y + 1));
            return begin.slice(1).map((y, k) => ((y - begin[k]) / dpi) * 25.4);
          }).flat();
          return [name, gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)]]; // in mm
        }),
      );
    }),
  );
  for (const [name, gap] of Object.entries(seen)) expect(Math.abs(gap - 0.42), name).toBeLessThan(0.08); // the default pitch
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
