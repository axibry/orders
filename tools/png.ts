// Pictures that know how they were made: a PNG carries its print size and the recipe to draw it again.
import { crc32 } from 'node:zlib';
import type { Recipe } from '../src/app/api.ts';

const KEY = 'orders';
const HEADER_END = 33; // the signature and the header chunk, which has to come first

function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  length.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, sum]);
}

export function stamp(png: Buffer, dpi: number, recipe?: Recipe) {
  const size = Buffer.alloc(9);
  size.writeUInt32BE(Math.round(dpi / 0.0254), 0);
  size.writeUInt32BE(Math.round(dpi / 0.0254), 4);
  size[8] = 1; // dots per meter
  const chunks = [chunk('pHYs', size)];
  if (recipe) {
    const json = JSON.stringify(recipe).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    chunks.push(chunk('tEXt', Buffer.from(`${KEY}\0${json}`, 'latin1')));
  }
  return Buffer.concat([png.subarray(0, HEADER_END), ...chunks, png.subarray(HEADER_END)]);
}

export function recipeIn(png: Buffer): Recipe | undefined {
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    const text = type === 'tEXt' ? png.toString('latin1', at + 8, at + 8 + length) : '';
    if (text.startsWith(`${KEY}\0`)) return JSON.parse(text.slice(KEY.length + 1));
    at += 12 + length;
  }
}
