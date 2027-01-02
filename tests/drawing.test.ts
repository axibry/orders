// Draws in a headless browser, through the same door as the command line.
import { crc32 } from 'node:zlib';
import { expect, it } from 'vitest';
import { recipeIn, stamp } from '../src/app/png.ts';
import { withPage } from '../tools/page.ts';

declare global {
  interface Window {
    /** How much of each pixel of the last drawing is ink, from 0 to 1, row by row. */
    inked: () => { width: number; height: number; ink: number[] };
  }
}

/** Run something in the page, where `inked` reads the last drawing. */
const inPage = <T>(use: () => T) =>
  withPage(async (page) => {
    await page.evaluate(() => {
      window.inked = () => {
        const { width, height } = window.orders.canvas();
        const copy = Object.assign(document.createElement('canvas'), { width, height });
        const pen = copy.getContext('2d')!;
        pen.drawImage(window.orders.canvas(), 0, 0);
        const { data } = pen.getImageData(0, 0, width, height);
        return { width, height, ink: Array.from({ length: width * height }, (_, i) => 1 - data[4 * i + 1] / 255) };
      };
    });
    return page.evaluate(use);
  });

it('draws at print size, the same each time, and whatever the resolution', async () => {
  const seen = await inPage(() => {
    const { draw, presets, probe } = window.orders;
    const { inked } = window;
    const mean = (ink: number[]) => ink.reduce((sum, each) => sum + each, 0) / ink.length;
    const recipe = { preset: presets.pergamene, ink: { neck: 36 } };
    const { frame, width } = draw({ ...recipe, view: { dpi: 200 } });
    const first = inked();
    // The shaft is 2 neck radii wide and 36 mm on paper. Look for both of its sides in the last row.
    const lastRow = ({ width, ink }: { width: number; ink: number[] }) => ink.slice(-width).map((each) => each > 0.5);
    const last = lastRow(first);
    const middle = probe(Math.round((-frame.x0 / (frame.x1 - frame.x0)) * width), Math.round(first.height * 0.5));
    draw({ ...recipe, view: { dpi: 200 } });
    const second = inked();
    draw({ ...recipe, view: { dpi: 300 } });
    const finer = inked();
    draw({ ...recipe, view: { dpi: 100, tilt: 10 } });
    const cutOff = lastRow(inked()).includes(true); // seen from above, the shaft ends in a round foot
    return { cutOff, shaft: last.lastIndexOf(true) - last.indexOf(true), part: middle.part?.name, same: first.ink.every((each, i) => each === second.ink[i]), ink: mean(first.ink), finerInk: mean(finer.ink) };
  });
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
  const seen = await inPage(() => {
    const { draw, presets } = window.orders;
    const recipe = { preset: presets.pergamene };
    const { frame, width, height } = draw({ ...recipe, view: { dpi: 200 } });
    const page = window.inked().ink;
    // A detail is one tile. Take it from the middle, where the tiles of the whole page meet, and at a step of 64 pixels, as tiles are.
    const unit = 25.4 / 200 / 30; // neck radii for each pixel: the neck is 60 mm across
    const [size, left, below] = [256, 64 * Math.round(width / 128) - 128, 64 * Math.round(height / 128) - 128];
    const part = Array.from({ length: size ** 2 }, (_, i) => page[(height - below - size + Math.floor(i / size)) * width + left + (i % size)]);
    const [x0, y0] = [frame.x0 + left * unit, frame.y0 + below * unit];
    const detail = draw({ ...recipe, view: { dpi: 200, crop: [x0, y0, x0 + size * unit, y0 + size * unit] } });
    const alone = window.inked().ink;
    return { detail: [detail.width, detail.height], differ: part.filter((each, i) => Math.abs(each - alone[i]) > 0.16).length / part.length, ink: part.filter((each) => each > 0.5).length / part.length };
  });
  expect(seen.detail).toEqual([256, 256]);
  expect(seen.ink).toBeGreaterThan(0.05);
  expect(seen.differ).toBeLessThan(0.001);
});

it('lets the deepest shadows get nearly black, but leaves slivers of paper in them', async () => {
  const seen = await inPage(() => {
    const { draw, presets } = window.orders;
    const [dpi, size] = [250, 16]; // an area is 1.6 mm wide, nearly four lines
    const views = {
      crocket: { crop: [-0.7, 1.1, 0.7, 1.5] }, pergamene: { crop: [0, 0.9, 1.1, 1.3] }, // under the curls
      'tower-of-the-winds': { crop: [-1, 1, 1, 1.9] }, // between the tall leaves, under the abacus
      'alhambra-niches': { crop: [0.9, 3.25, 1.7, 3.95], yaw: 45, tilt: -50 }, // from below, a hollow that turns level toward its upper edge
    };
    return Object.fromEntries(
      Object.entries(views).map(([name, view]) => {
        draw({ preset: presets[name], view: { dpi, ...view, show: 'hatching' } });
        const { width, height, ink } = window.inked();
        let darkest = 0;
        for (let y = 0; y + size <= height; y += size / 2) {
          for (let x = 0; x + size <= width; x += size / 2) {
            let sum = 0;
            for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) sum += ink[(y + j) * width + x + i];
            darkest = Math.max(darkest, sum / size ** 2);
          }
        }
        return [name, darkest];
      }),
    );
  });
  for (const [name, darkest] of Object.entries(seen)) {
    expect(darkest, name).toBeGreaterThan(0.8); // on the plates measured for SOURCES.md, lines cover 0.71 to 0.89 of it
    expect(darkest, name).toBeLessThan(0.96);
  }
});

it('draws light and shadow with the same lines', async () => {
  const seen = await inPage(() => {
    const { draw, presets, probe } = window.orders;
    type Seen = NonNullable<ReturnType<typeof probe>['part']>;
    const size = 20;
    const mean = (of: number[]) => of.reduce((sum, each) => sum + each, 0) / of.length;
    const spread = (of: number[]) => Math.sqrt(mean(of.map((each) => (each - mean(of)) ** 2)));
    // Look through square windows that lie on one surface, wholly in the light or wholly in shadow. How much does ink change along the lines, for
    // each bit that it changes across them?
    const changes = (name: string, crop: number[], on: (part: Seen) => boolean, level: boolean) => {
      draw({ preset: presets[name], view: { dpi: 300, crop, show: 'hatching' } });
      const { width, height, ink } = window.inked();
      const found: Record<'lit' | 'dark', number[]> = { lit: [], dark: [] };
      for (let y = 2; y + size < height; y += size) for (let x = 2; x + size < width; x += size) {
        const points = [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => probe(x + i * size, y + j * size));
        const tones = points.flatMap(({ part, tone }) => (part && on(part) ? [tone] : []));
        const kind = Math.min(...tones) > 0.75 ? 'dark' : Math.max(...tones) < 0.5 ? 'lit' : undefined;
        if (tones.length < points.length || !kind) continue;
        const each = Array.from({ length: size }, (_, i) => i);
        const rows = spread(each.map((j) => mean(each.map((i) => ink[(y + j) * width + x + i]))));
        const columns = spread(each.map((i) => mean(each.map((j) => ink[(y + j) * width + x + i]))));
        found[kind].push(level ? columns / rows : rows / columns);
      }
      return Object.entries(found).map(([kind, all]) => ({ where: `${name}, ${kind}`, windows: all.length, change: all.sort((a, b) => a - b)[Math.floor(all.length / 2)] }));
    };
    return [
      ...changes('corinthian', [-0.75, 0.9, 0.75, 2.1], ({ ground }) => !!ground, true), // the wall behind the leaves
      ...changes('crocket', [-0.3, -0.66, 0.98, -0.42], ({ name }) => name === 'neck', false), // the shaft
    ];
  });
  expect(seen).toHaveLength(4);
  for (const { where, windows, change } of seen) {
    expect(windows, where).toBeGreaterThan(3);
    expect(change, where).toBeLessThan(0.2); // about 1 where other lines took over at the edge of a shadow, as they once did
  }
});

it('tones what lies behind, even in the light, and keeps the ornament in front of it much lighter', async () => {
  const seen = await inPage(() => {
    const { draw, presets, probe } = window.orders;
    draw({ preset: presets['alhambra-lions'], view: { dpi: 200, crop: [-1, 2.3, 1, 3.3], show: 'hatching' } });
    const { width, height, ink } = window.inked();
    const found: Record<'behind' | 'front', number[]> = { behind: [], front: [] };
    for (let y = 5; y < height; y += 11) for (let x = 5; x < width; x += 13) {
      const { part, inShadow } = probe(x, y);
      if (part && !inShadow) found[part.ground ? 'behind' : 'front'].push(ink[y * width + x]);
    }
    return Object.fromEntries(Object.entries(found).map(([name, ink]) => [name, { points: ink.length, ink: ink.reduce((sum, each) => sum + each, 0) / ink.length }]));
  });
  for (const { points } of Object.values(seen)) expect(points).toBeGreaterThan(200);
  expect(seen.behind.ink).toBeGreaterThan(0.25);
  expect(seen.behind.ink).toBeLessThan(0.45);
  expect(seen.front.ink).toBeLessThan(0.6 * seen.behind.ink);
});

it('never lets the lines of the ground run on over the ornament in front of it', async () => {
  const seen = await inPage(() => {
    const { draw, presets, probe } = window.orders;
    draw({ preset: presets.corinthian, view: { dpi: 300, crop: [-0.85, 0.7, 0.85, 2.1], show: 'hatching' } });
    const { width, height, ink } = window.inked();
    // Where the ground ends and a leaf or a stalk begins, compare an upright strip, four lines long, on either side.
    const strip = (x: number, y: number) => {
      const values = Array.from({ length: 21 }, (_, i) => ink[(y + i - 10) * width + x]);
      const mean = values.reduce((sum, each) => sum + each, 0) / values.length, off = values.map((each) => each - mean);
      return { mean, off, size: Math.hypot(...off) };
    };
    const alike: number[] = [];
    for (let y = 14; y < height - 14; y += 24) {
      for (let x = 8; x < width - 24; x += 16) {
        const [left, right] = [probe(x, y).part, probe(x + 16, y).part];
        if (!left || !right || !left.ground === !right.ground) continue;
        const [a, b] = [strip(x, y), strip(x + 16, y)];
        if (Math.min(a.mean, b.mean) > 0.12) alike.push(a.off.reduce((sum, each, i) => sum + each * b.off[i], 0) / (a.size * b.size + 1e-9));
      }
    }
    return { places: alike.length, alike: alike.reduce((sum, each) => sum + each, 0) / alike.length };
  });
  expect(seen.places).toBeGreaterThan(50);
  expect(seen.alike).toBeLessThan(0.15); // 1 if they ran on everywhere. It was 0.41 when a level tint lay over leaves and ground alike
});

it('cuts lines that are as uneven as those on the plates', async () => {
  const seen = await inPage(() => {
    const { draw, presets } = window.orders;
    const bare = { ...presets.crocket, rings: [] };
    const dpi = 600, mm = dpi / 25.4, pitch = 0.42 * mm;
    draw({ preset: bare, view: { dpi, crop: [-0.5, 0.5, 0.1, 0.9], show: 'hatching' } }); // the bell in the light, ruled with level lines only
    const { width, height, ink } = window.inked();
    const mean = (of: number[]) => of.reduce((sum, each) => sum + each, 0) / of.length;
    const spread = (of: number[]) => Math.sqrt(mean(of.map((each) => (each - mean(of)) ** 2)));
    const rows = Array.from({ length: height }, (_, y) => mean(ink.slice(y * width, (y + 1) * width)));
    const half = Math.floor(pitch / 2);
    const lines = rows.flatMap((each, y) => (y >= half && y < height - half && each > 0.3 && each === Math.max(...rows.slice(y - half, y + half + 1)) ? [y] : []));
    const widths = lines.map((y) => Array.from({ length: width }, (_, x) => Array.from({ length: 2 * half + 1 }, (_, j) => ink[(y + j - half) * width + x]).reduce((sum, each) => sum + each, 0) / mm));
    return { lines: lines.length, width: mean(widths.map(mean)), along: mean(widths.map(spread)), between: spread(widths.map(mean)) };
  });
  expect(seen.lines).toBeGreaterThan(20);
  // In mm. On the plates measured for SOURCES.md, a line gets broader and finer by 0.015 to 0.028 along its course, whether it is a fine or a broad one,
  // and lines differ from each other by about a tenth.
  expect(seen.along).toBeGreaterThan(0.01);
  expect(seen.along).toBeLessThan(0.028);
  expect(seen.between / seen.width).toBeGreaterThan(0.05);
  expect(seen.between / seen.width).toBeLessThan(0.2);
});

it('spaces the shading lines on a body like those on everything else', async () => {
  const seen = await inPage(() => {
    const { draw, presets } = window.orders;
    const areas = { shank: [1.76, 0.03, 1.86, 0.2], belly: [0.2, 0.5, 0.3, 0.8] }; // where the leg and the trunk of a bull are narrow and in shadow
    return Object.fromEntries(
      Object.entries(areas).map(([name, crop]) => {
        const { dpi } = draw({ preset: presets.persian, view: { dpi: 600, crop, show: 'hatching' } });
        const { width, height, ink } = window.inked();
        const dark = (x: number, y: number) => ink[y * width + x] > 0.5;
        // Go down the picture in several places. How far is it from where one line begins to where the next one does?
        const gaps = Array.from({ length: Math.floor(width / 4) }, (_, i) => {
          const begin = Array.from({ length: height - 1 }, (_, y) => y).filter((y) => !dark(4 * i, y) && dark(4 * i, y + 1));
          return begin.slice(1).map((y, k) => ((y - begin[k]) / dpi) * 25.4);
        }).flat();
        return [name, gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)]]; // in mm
      }),
    );
  });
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
