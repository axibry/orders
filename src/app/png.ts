// Pictures that know how they were made: a PNG carries its print size and the recipe to draw it again.
import type { Recipe } from './recipe.ts';

const KEY = 'orders\0';
const HEADER_END = 33; // the signature and the header chunk, which has to come first

const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const characters = (data: Uint8Array) => Array.from(data, (b) => String.fromCharCode(b)).join('');

function join(...pieces: Uint8Array[]) {
  const all = new Uint8Array(pieces.reduce((n, p) => n + p.length, 0));
  pieces.reduce((at, piece) => (all.set(piece, at), at + piece.length), 0);
  return all;
}

const number = (value: number) => Uint8Array.of(value >>> 24, value >>> 16, value >>> 8, value);

function chunk(type: string, data: Uint8Array) {
  const body = join(bytes(type), data);
  return join(number(data.length), body, number(checksum(body)));
}

function checksum(data: Uint8Array) {
  let crc = -1;
  for (const byte of data) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc;
}

export function stamp(png: Uint8Array, dpi: number, recipe?: Recipe) {
  const perMeter = number(Math.round(dpi / 0.0254));
  const chunks = [chunk('pHYs', join(perMeter, perMeter, Uint8Array.of(1)))];
  if (recipe) {
    const json = JSON.stringify(recipe).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    chunks.push(chunk('tEXt', bytes(KEY + json)));
  }
  return join(png.subarray(0, HEADER_END), ...chunks, png.subarray(HEADER_END));
}

export function recipeIn(png: Uint8Array): Recipe | undefined {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at);
    const data = png.subarray(at + 8, at + 8 + length);
    if (characters(png.subarray(at + 4, at + 8)) === 'tEXt' && characters(data.subarray(0, KEY.length)) === KEY) return JSON.parse(characters(data.subarray(KEY.length)));
    at += 12 + length;
  }
}
