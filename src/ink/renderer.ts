// The ink renderer. The only place that knows about three.js and the graphics card.
// It draws the capital to textures (what is where), finds the lines and tones in them, and puts the ink on a plate:
// the drawing at high resolution. The page is that plate scaled down, so a drawing does not change with its size.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { storeysOf, type Capital } from '../model/assemble.ts';
import { mix } from '../model/math.ts';
import type { Part, Point } from '../model/mesh.ts';
import { Mistake } from '../model/settings.ts';
import { guideAlong, KNOTS, upright } from './guides.ts';
import { shows, type Box, type InkSettings, type View } from './settings.ts';
import common from './shaders/common.glsl?raw';
import evenOut from './shaders/even.glsl?raw';
import findLines from './shaders/find.glsl?raw';
import putInk from './shaders/ink.glsl?raw';
import near from './shaders/near.glsl?raw';
import print from './shaders/print.glsl?raw';
import solid from './shaders/solid.vert.glsl?raw';
import spreadLines from './shaders/spread.glsl?raw';
import surface from './shaders/surface.glsl?raw';
import findTone from './shaders/tone.glsl?raw';
import weighLines from './shaders/weigh.glsl?raw';

/** Kinds of line, as numbered in common.glsl. */
export const lineKinds = ['none', 'crease', 'seam', 'lobe', 'fold', 'edge', 'outline'] as const;

/** What is at one point of the drawing. */
export interface Probe {
  /** Undefined on bare paper. */
  part?: Part;
  position?: [number, number, number];
  normal?: [number, number, number];
  tone: number;
  inShadow: boolean;
  recess: number;
  line?: { kind: (typeof lineKinds)[number]; mm: number; part: Part };
}

const PLATE_DPI = 650; // at least
const FINE = 1600; // Up to this dpi the plate is at least twice as fine as the page, so that lines have smooth edges. Beyond, pixels are too small to see.
const AROUND = 3; // Shading looks so many mm around for how much of a thing lies in shadow.
const TILE = 2560; // The plate is drawn in tiles of at most so many pixels each way. In one piece it could take a gigabyte.
const MARGIN = 2.5; // mm
const INK = new THREE.Vector3(0.1, 0.085, 0.075);
const { atan2, ceil, floor, hypot, log2, max, min, PI, round } = Math;
const { degToRad } = THREE.MathUtils;

type Uniforms = Record<string, unknown>;

export function createInk() {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
  if (!context?.getExtension('EXT_color_buffer_float')) throw new Mistake('This browser cannot draw the capitals: they need WebGL 2 with floating point textures');
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0, 0);
  renderer.autoClear = false;
  const largest = renderer.capabilities.maxTextureSize;

  // One set of values, shared by all shaders. Each takes what it declares.
  const uniforms: Record<string, THREE.IUniform> = {};
  const set = (values: Uniforms) => {
    for (const [name, value] of Object.entries(values)) (uniforms[name] ??= { value: null }).value = value;
  };
  const shader = (name: string, fragmentShader: string, vertexShader = 'void main() { gl_Position = vec4(position.xy, 0., 1.); }') =>
    new THREE.ShaderMaterial({ name, glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, blending: THREE.NoBlending, side: THREE.DoubleSide });
  const pass = (name: string, source: string) => {
    const quad = new FullScreenQuad(shader(name, common + source));
    return (target: THREE.WebGLRenderTarget | null) => {
      renderer.setRenderTarget(target);
      quad.render(renderer);
    };
  };

  const target = (type: THREE.TextureDataType, o: THREE.RenderTargetOptions = {}, size = 1) =>
    new THREE.WebGLRenderTarget(size, size, { type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, ...o });
  const seen = target(THREE.FloatType, { count: 2, depthBuffer: true });
  seen.textures[1].type = THREE.HalfFloatType;
  const [fromLight, fromViewer] = [min(4096, largest), 1024].map((size) => target(THREE.FloatType, { format: THREE.RedFormat, depthBuffer: true }, size));
  let seeds = target(THREE.HalfFloatType);
  let spare = target(THREE.HalfFloatType);
  const tone = target(THREE.HalfFloatType, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
  const plate = target(THREE.UnsignedByteType);

  const passes = {
    surface: shader('surface', surface, `#define RULED\n${solid}`),
    near: shader('near', near, solid),
    find: pass('find', findLines),
    weigh: pass('weigh', weighLines),
    even: pass('even', evenOut),
    spread: pass('spread', spreadLines),
    tone: pass('tone', findTone),
    ink: pass('ink', putInk),
    print: pass('print', print),
  };

  const mesh = new THREE.Mesh(new THREE.BufferGeometry());
  mesh.frustumCulled = false;
  const capitalTo = (material: THREE.Material, into: THREE.WebGLRenderTarget, camera: THREE.Camera) => {
    mesh.material = material;
    renderer.setRenderTarget(into);
    renderer.clear();
    renderer.render(mesh, camera);
  };
  let parts = new THREE.DataTexture();
  let guides = new THREE.DataTexture();
  const viewer = new THREE.OrthographicCamera();
  const light = new THREE.OrthographicCamera();
  let placed: { capital: Capital; yaw: number; tilt: number; bounds: THREE.Box3 } | undefined;
  let drawn: { capital: Capital; page: Size; tile: Size; ratio: number; rim: number; unitsPerPixel: number; frame: Box; stride: number; column: number; row: number } | undefined;

  /** Take the capital up, and turn it as the view asks. Returns its bounds as the viewer sees it. */
  function place(capital: Capital, { yaw, tilt }: View) {
    if (placed?.capital === capital && placed.yaw === yaw && placed.tilt === tilt) return placed.bounds;
    if (placed?.capital !== capital) {
      mesh.geometry.dispose();
      mesh.geometry = oneGeometry(capital.parts);
      parts.dispose();
      parts = tableOf(capital);
    }
    // Seen straight on, the viewer's x and y are the capital's own, and z counts from the axis toward the viewer.
    viewer.rotation.set(degToRad(-tilt), degToRad(-yaw), 0, 'YXZ');
    viewer.updateMatrixWorld();
    guides.dispose();
    guides = guidesFor(capital, viewer);
    placed = { capital, yaw, tilt, bounds: boundsOf(capital.parts, viewer) };
    return placed.bounds;
  }

  /** What a view shows: the area or the parts it asks for, or the whole capital. */
  function frameOf(capital: Capital, settings: InkSettings, view: View, bounds = place(capital, view)): Box {
    const margin = MARGIN / (settings.neck / 2);
    if (view.at) {
      const parts = capital.parts.filter(({ name }) => name.startsWith(view.at!));
      if (!parts.length) throw new Mistake(`No part is called ${view.at}. Try one of: ${[...new Set(capital.parts.map(({ name }) => name.replace(/-\d+.*$/, '-00')))].join(', ')}`);
      return boxAround(boundsOf(parts, viewer), margin);
    }
    const all = boxAround(bounds, margin);
    return view.crop ?? (view.tilt ? all : { ...all, y0: bounds.min.y + 0.02 }); // seen from the front, the shaft runs off the page; from above or below, its foot is round
  }

  /** Draw a capital on the canvas. Returns which part of the page it shows, and at what resolution. */
  function draw(capital: Capital, settings: InkSettings, view: View) {
    const bounds = place(capital, view);
    const mmPerUnit = settings.neck / 2;
    const { x0, y0, x1, y1 } = frameOf(capital, settings, view, bounds);
    const dpi = view.dpi ?? (view.at || view.crop ? min(2400, (900 / max(x1 - x0, y1 - y0) / mmPerUnit) * 25.4) : 300);
    const pixelsPerUnit = (dpi / 25.4) * mmPerUnit;
    const page = { width: max(1, round((x1 - x0) * pixelsPerUnit)), height: max(1, round((y1 - y0) * pixelsPerUnit)) };
    if (max(page.width, page.height) > largest) throw new Mistake(`The page would be ${page.width} by ${page.height} pixels, and this graphics card stops at ${largest}. Lower the dpi or crop.`);
    const ratio = view.draft ? 1 : max(dpi > FINE ? 1 : 2, ceil(PLATE_DPI / dpi));
    const unitsPerPixel = 1 / (pixelsPerUnit * ratio);
    const pixelsPerMm = 1 / (unitsPerPixel * mmPerUnit);

    // Shading lines look for contours as far away as they are wide themselves, and leave some white.
    const widest = 0.5 * max(settings.outline, settings.edge) * (1 + 1.1 * settings.weight) + settings.white + settings.pitch;
    // Tiles overlap as far as a line can depend on what is around it. They start at multiples of the largest square over which tone is
    // averaged, so that it comes out the same in each, and no seam shows. A seam now and then is still better than tiles that are all rim.
    const rim = min(TILE / 4, 64 * ceil((max(widest + 1.5, 10 * settings.pitch) * pixelsPerMm + 12) / 64));
    const step = max(64, 2 ** ceil(log2(AROUND * pixelsPerMm)) / (ratio & -ratio)); // in pixels of the page, each of which covers `ratio` of the plate
    const most = step * max(1, floor((TILE - 2 * rim) / (step * ratio)));
    const share = (length: number) => step * ceil(length / ceil(length / most) / step);
    const tile = { width: share(page.width), height: share(page.height) };
    for (const each of [seen, seeds, spare, tone, plate]) each.setSize(tile.width * ratio + 2 * rim, tile.height * ratio + 2 * rim);

    // The light stays with the viewer. It comes over the left shoulder.
    const toLight = new THREE.Vector3().setFromSphericalCoords(1, degToRad(90 - settings.lightHeight), degToRad(-settings.lightSide));
    const reach = bounds.getSize(new THREE.Vector3()).length() / 2 + 0.1;
    Object.assign(light, { left: -reach, right: reach, bottom: -reach, top: reach, near: -reach, far: reach });
    light.updateProjectionMatrix();
    bounds.getCenter(light.position);
    light.position.applyMatrix4(viewer.matrixWorld);
    light.lookAt(light.position.clone().sub(toLight.clone().transformDirection(viewer.matrixWorld)));
    light.updateMatrixWorld();

    const whole = boxAround(bounds, 0.2);
    set({
      ...settings,
      around: AROUND,
      unitsPerPixel,
      pixelsPerMm,
      mmPerUnit,
      far: reach,
      whole: new THREE.Vector4(whole.x0, whole.y0, whole.x1 - whole.x0, whole.y1 - whole.y0),
      coreGroups: storeysOf(capital).reduce((sum, { capital: { core } }) => sum + core.solids.length, 0),
      toLight,
      aside: new THREE.Vector3(1, 0, 0).transformDirection(viewer.matrixWorldInverse),
      ahead: new THREE.Vector3(0, 0, 1).transformDirection(viewer.matrixWorldInverse),
      toLightView: light.matrixWorldInverse.clone().multiply(viewer.matrixWorld),
      lightProjection: light.projectionMatrix,
      show: shows.indexOf(view.show),
      ratio,
      rim,
      inked: shows.indexOf(view.show) < 3,
      ink: INK,
      tPlace: seen.textures[0],
      tFace: seen.textures[1],
      tParts: parts,
      tGuides: guides,
      tShadow: fromLight.texture,
      tNear: fromViewer.texture,
      tTone: tone.texture,
      tPlate: plate.texture,
    });
    capitalTo(passes.near, fromLight, light);
    aim(viewer, whole);
    capitalTo(passes.near, fromViewer, viewer);

    renderer.setSize(page.width, page.height, false);
    const frame = { x0, y0, x1: x0 + page.width / pixelsPerUnit, y1: y0 + page.height / pixelsPerUnit };
    const stride = 2 ** floor(log2(widest * pixelsPerMm + 2));
    drawn = { capital, page, tile, ratio, rim, unitsPerPixel, frame, stride, column: 0, row: 0 };
    for (let row = 0; row * tile.height < page.height; row++) for (let column = 0; column * tile.width < page.width; column++) drawTile(column, row);
    return { frame, dpi };
  }

  /** Draw one tile of the plate and print it. Tiles count from the lower left corner. What lies under it stays in the textures for `probe`. */
  function drawTile(column: number, row: number) {
    const { tile, ratio, rim, unitsPerPixel, frame, stride: first } = Object.assign(drawn!, { column, row });
    const corner = [column * tile.width, row * tile.height];
    const [x0, y0] = [frame.x0 + (corner[0] * ratio - rim) * unitsPerPixel, frame.y0 + (corner[1] * ratio - rim) * unitsPerPixel];
    aim(viewer, { x0, y0, x1: x0 + seen.width * unitsPerPixel, y1: y0 + seen.height * unitsPerPixel });
    capitalTo(passes.surface, seen, viewer);
    set({ origin: new THREE.Vector2(x0, y0), corner: new THREE.Vector2(...corner), tLines: spare.texture });
    passes.find(spare);
    passes.weigh(seeds);
    const again = (pass: (into: THREE.WebGLRenderTarget) => void) => {
      set({ tSeeds: seeds.texture });
      pass(spare);
      [seeds, spare] = [spare, seeds];
    };
    again(passes.even);
    for (let stride = first; stride >= 1; stride /= 2) {
      set({ stride });
      again(passes.spread);
    }
    set({ tSeeds: seeds.texture });
    passes.tone(tone);
    passes.ink(plate);
    renderer.setViewport(corner[0], corner[1], tile.width, tile.height);
    passes.print(null);
  }

  /** What is at a pixel of the last drawing, counted from its upper left corner? */
  function probe(x: number, y: number): Probe {
    if (!drawn) throw new Mistake('Nothing has been drawn yet');
    const { capital, page, tile, ratio, rim, unitsPerPixel, frame } = drawn;
    if (x < 0 || y < 0 || x >= page.width || y >= page.height) throw new Mistake(`${x},${y} is outside the drawing, which is ${page.width} by ${page.height}`);
    const up = page.height - 1 - y;
    const [column, row] = [floor(x / tile.width), floor(up / tile.height)];
    if (column !== drawn.column || row !== drawn.row) drawTile(column, row);

    const read = (from: THREE.WebGLRenderTarget, px: number, py: number, index = 0) => {
      const wide = from.textures[index].type === THREE.FloatType;
      const buffer = wide ? new Float32Array(4) : new Uint16Array(4);
      renderer.readRenderTargetPixels(from, px, py, 1, 1, buffer, undefined, index);
      return Array.from(buffer, (v) => (wide ? v : THREE.DataUtils.fromHalfFloat(v)));
    };
    const partAt = (px: number, py: number) => capital.parts[read(seen, px, py)[3] - 1] as Part | undefined;

    const [px, py] = [rim + floor((x - column * tile.width + 0.5) * ratio), rim + floor((up - row * tile.height + 0.5) * ratio)];
    const [, , vz] = read(seen, px, py);
    const [vx, vy] = [frame.x0 + (x + 0.5) * ratio * unitsPerPixel, frame.y0 + (up + 0.5) * ratio * unitsPerPixel];
    const [nx, ny, nz] = read(seen, px, py, 1);
    const [dark, inShadow, recess] = read(tone, px, py);
    const [dx, dy, half, code] = read(seeds, px, py);
    const kind = floor(code);
    const part = partAt(px, py);
    return {
      part,
      position: part && new THREE.Vector3(vx, vy, vz).applyMatrix4(viewer.matrixWorld).toArray(),
      normal: part && new THREE.Vector3(nx, ny, nz).transformDirection(viewer.matrixWorld).toArray(),
      tone: dark,
      inShadow: inShadow > 0.5,
      recess,
      line: kind && hypot(dx, dy) <= half + 0.5 ? { kind: lineKinds[kind], mm: (2 * half) / (uniforms.pixelsPerMm.value as number), part: partAt(px + dx, py + dy)! } : undefined,
    };
  }

  return { canvas, draw, probe, frameOf: (capital: Capital, settings: InkSettings, view: View) => frameOf(capital, settings, view) };
}

interface Size {
  width: number;
  height: number;
}

/** Point a camera at an area of the drawing. */
function aim(viewer: THREE.OrthographicCamera, { x0, y0, x1, y1 }: Box) {
  Object.assign(viewer, { left: x0, right: x1, bottom: y0, top: y1, near: -10, far: 10 });
  viewer.updateProjectionMatrix();
}

/** All parts in one geometry, each vertex labelled with its part and group. */
function oneGeometry(parts: Part[]) {
  const vertices = parts.reduce((n, { mesh }) => n + mesh.positions.length / 3, 0);
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const part = new Float32Array(vertices);
  const group = new Float32Array(vertices);
  const ruling = new Float32Array(vertices * 3);
  const index = new Uint32Array(parts.reduce((n, { mesh }) => n + mesh.indices.length, 0));
  let [v, k] = [0, 0];
  for (const { id, group: own, mesh } of parts) {
    position.set(mesh.positions, v * 3);
    normal.set(mesh.normals, v * 3);
    ruling.set(mesh.rulings, v * 3);
    for (const i of mesh.indices) index[k++] = i + v;
    const end = v + mesh.positions.length / 3;
    part.fill(id, v, end);
    group.fill(own, v, end);
    v = end;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('part', new THREE.BufferAttribute(part, 1));
  geometry.setAttribute('group', new THREE.BufferAttribute(group, 1));
  geometry.setAttribute('ruling', new THREE.BufferAttribute(ruling, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return geometry;
}

/** What the shaders need to know about each part, by number. */
function tableOf(capital: Capital) {
  const { parts } = capital;
  const width = 512;
  const table = new Float32Array(width * ceil(parts.length / width) * 4);
  const leaves = leavesOf(parts);
  // What lies behind gets a tone even in the light. So does what is smooth, or it would look as if it were cut out of paper.
  for (const { id, lobe, ground, smooth, leaf } of parts) table.set([lobe, ground ? 1 : smooth || leaf ? 0.7 : 0, leaf ? 1 + 2 * leaves.indexOf(leaf) : 0], (id - 1) * 4);
  // Rings run from back to front. Each of their leaves faces one way as a whole.
  for (const { capital: { rings } } of storeysOf(capital)) rings.forEach((ring, i) => {
    const own = ring.parts.map(({ id }) => parts[id - 1]), ways = new Map([...new Set(own.map(({ group }) => group))].map((group) => [group, facing(own.filter((part) => part.group === group))]));
    for (const { id, group } of own) {
      const at = (id - 1) * 4;
      table[at + 1] = mix(table[at + 1], 1, 1 - (i + 1) / rings.length);
      table[at + 3] = ways.get(group)!;
    }
  });
  return textureOf(table, width);
}

/** Which way a leaf faces as a whole: the azimuth of its middle, above 0. */
function facing(parts: Part[]) {
  let [x, z] = [0, 0];
  for (const { mesh: { positions } } of parts) for (let i = 0; i < positions.length; i += 3) [x, z] = [x + positions[i], z + positions[i + 2]];
  const way = atan2(x, z);
  return way > 0 ? way : way + 2 * PI;
}

/** The guides that shading lines run beside: first the upright one, then two for each leaf, for its face and its back. */
function guidesFor({ parts }: Capital, viewer: THREE.Camera) {
  const point = new THREE.Vector3();
  const seen = (p: Point) => point.fromArray(p).transformDirection(viewer.matrixWorldInverse).multiplyScalar(hypot(...p)).toArray() as Point;
  const along = leavesOf(parts).flatMap(({ azimuth, middles }) => [guideAlong(middles.face, azimuth, 1, seen), guideAlong(middles.back, azimuth, -1, seen)]);
  const guides = [upright(), ...along];
  const table = new Float32Array(guides.length * KNOTS * 4);
  guides.forEach((guide, i) => table.set(guide, i * KNOTS * 4));
  return textureOf(table, KNOTS);
}

const leavesOf = (parts: Part[]) => [...new Set(parts.flatMap(({ leaf }) => leaf ?? []))];

function textureOf(table: Float32Array, width: number) {
  const texture = new THREE.DataTexture(table, width, table.length / width / 4, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

/** The box around some parts, along the viewer's own axes. */
function boundsOf(parts: Part[], viewer: THREE.Camera) {
  const box = new THREE.Box3();
  const point = new THREE.Vector3();
  for (const { mesh } of parts) for (let i = 0; i < mesh.positions.length; i += 3) box.expandByPoint(point.fromArray(mesh.positions, i).applyMatrix4(viewer.matrixWorldInverse));
  return box;
}

const boxAround = ({ min, max }: THREE.Box3, margin: number): Box => ({ x0: min.x - margin, y0: min.y - margin, x1: max.x + margin, y1: max.y + margin });
