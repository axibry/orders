// The ink renderer. The only place that knows about three.js and the graphics card.
// It draws the capital to textures (what is where), finds the lines and tones in them, and puts the ink on a plate:
// the drawing at about 900 dots per inch. The page is that plate scaled down, so a drawing does not change with its size.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { Capital } from '../model/assemble.ts';
import type { Part } from '../model/mesh.ts';
import { Mistake } from '../model/settings.ts';
import { shows, type Box, type InkSettings, type View } from './settings.ts';
import common from './shaders/common.glsl?raw';
import findLines from './shaders/find.glsl?raw';
import putInk from './shaders/ink.glsl?raw';
import print from './shaders/print.glsl?raw';
import shadow from './shaders/shadow.glsl?raw';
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

const PLATE_DPI = 900; // at least, and at least twice the page
const MARGIN = 2.5; // mm
const INK = new THREE.Vector3(0.1, 0.085, 0.075);

type Uniforms = Record<string, unknown>;

export function createInk() {
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0, 0);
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

  const target = (type: THREE.TextureDataType, o: THREE.RenderTargetOptions = {}) =>
    new THREE.WebGLRenderTarget(1, 1, { type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, ...o });
  const seen = target(THREE.FloatType, { count: 2, depthBuffer: true });
  seen.textures[1].type = THREE.HalfFloatType;
  const fromLight = target(THREE.FloatType, { format: THREE.RedFormat, depthBuffer: true });
  const found = target(THREE.HalfFloatType);
  let seeds = target(THREE.HalfFloatType);
  let spare = target(THREE.HalfFloatType);
  const tone = target(THREE.HalfFloatType, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
  const plate = target(THREE.UnsignedByteType);
  const shadowSize = Math.min(4096, largest);
  fromLight.setSize(shadowSize, shadowSize);

  const passes = {
    surface: shader('surface', surface, solid),
    shadow: shader('shadow', shadow, solid),
    find: pass('find', findLines),
    weigh: pass('weigh', weighLines),
    spread: pass('spread', spreadLines),
    tone: pass('tone', findTone),
    ink: pass('ink', putInk),
    print: pass('print', print),
  };

  const mesh = new THREE.Mesh(new THREE.BufferGeometry());
  let parts = new THREE.DataTexture();
  mesh.frustumCulled = false;
  const viewer = new THREE.OrthographicCamera();
  const light = new THREE.OrthographicCamera();
  let drawn: { capital: Capital; frame: Box; plateScale: number; page: { width: number; height: number } } | undefined;

  /** Draw a capital on the canvas. Returns which part of the page it shows, and at what resolution. */
  function draw(capital: Capital, settings: InkSettings, view: View) {
    if (drawn?.capital !== capital) {
      mesh.geometry.dispose();
      mesh.geometry = oneGeometry(capital.parts);
      parts.dispose();
      parts = tableOf(capital);
    }
    // Seen straight on, the viewer's x and y are the capital's own, and z counts from the axis toward the viewer.
    viewer.rotation.set(THREE.MathUtils.degToRad(-view.tilt), THREE.MathUtils.degToRad(-view.yaw), 0, 'YXZ');
    viewer.updateMatrixWorld();

    const mmPerUnit = settings.neck / 2;
    const margin = MARGIN / mmPerUnit;
    const bounds = boundsOf(capital.parts, viewer);
    let { x0, y0, x1, y1 } = view.crop ?? boxAround(bounds, margin);
    if (view.at) {
      const parts = capital.parts.filter(({ name }) => name.startsWith(view.at!));
      if (!parts.length) throw new Mistake(`No part is called ${view.at}. Try one of: ${[...new Set(capital.parts.map(({ name }) => name.replace(/-\d+.*$/, '-00')))].join(', ')}`);
      ({ x0, y0, x1, y1 } = boxAround(boundsOf(parts, viewer), margin));
    } else if (!view.crop) y0 = bounds.min.y + 0.02; // the shaft runs off the page
    const dpi = view.dpi ?? (view.at || view.crop ? Math.min(2400, (900 / Math.max(x1 - x0, y1 - y0) / mmPerUnit) * 25.4) : 300);
    const pixelsPerUnit = (dpi / 25.4) * mmPerUnit;
    const page = { width: Math.max(1, Math.round((x1 - x0) * pixelsPerUnit)), height: Math.max(1, Math.round((y1 - y0) * pixelsPerUnit)) };
    if (Math.max(page.width, page.height) > largest) throw new Mistake(`The page would be ${page.width} by ${page.height} pixels, and this graphics card stops at ${largest}. Lower the dpi or crop.`);
    const ratio = Math.max(1, Math.min(Math.max(2, Math.round(PLATE_DPI / dpi)), Math.floor(largest / Math.max(page.width, page.height))));
    const size = [page.width * ratio, page.height * ratio] as const;
    const unitsPerPixel = 1 / (pixelsPerUnit * ratio);
    const frame = { x0, y0, x1: x0 + size[0] * unitsPerPixel, y1: y0 + size[1] * unitsPerPixel };
    for (const each of [seen, found, seeds, spare, tone, plate]) each.setSize(...size);

    // The light stays with the viewer. It comes over the left shoulder.
    const toLight = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - settings.lightHeight), THREE.MathUtils.degToRad(-settings.lightSide));
    const reach = bounds.getSize(new THREE.Vector3()).length() / 2 + 0.1;
    Object.assign(viewer, { left: frame.x0, right: frame.x1, bottom: frame.y0, top: frame.y1, near: -10, far: 10 });
    viewer.updateProjectionMatrix();
    Object.assign(light, { left: -reach, right: reach, bottom: -reach, top: reach, near: -reach, far: reach });
    light.updateProjectionMatrix();
    bounds.getCenter(light.position);
    light.position.applyMatrix4(viewer.matrixWorld);
    light.lookAt(light.position.clone().sub(toLight.clone().transformDirection(viewer.matrixWorld)));
    light.updateMatrixWorld();

    set({
      ...settings,
      unitsPerPixel,
      pixelsPerMm: 1 / (unitsPerPixel * mmPerUnit),
      mmPerUnit,
      origin: new THREE.Vector2(frame.x0, frame.y0),
      far: reach,
      coreGroups: capital.core.solids.length,
      toLight,
      toLightView: light.matrixWorldInverse.clone().multiply(viewer.matrixWorld),
      lightProjection: light.projectionMatrix,
      show: shows.indexOf(view.show),
      ratio,
      inked: shows.indexOf(view.show) < 3,
      ink: INK,
      tPlace: seen.textures[0],
      tFace: seen.textures[1],
      tParts: parts,
      tShadow: fromLight.texture,
      tLines: found.texture,
      tTone: tone.texture,
      tPlate: plate.texture,
      tSeeds: null,
      stride: 1,
    });

    const capitalTo = (material: THREE.Material, into: THREE.WebGLRenderTarget, camera: THREE.Camera) => {
      mesh.material = material;
      renderer.setRenderTarget(into);
      renderer.clear();
      renderer.render(mesh, camera);
    };
    capitalTo(passes.surface, seen, viewer);
    capitalTo(passes.shadow, fromLight, light);
    passes.find(found);
    passes.weigh(seeds);
    // Shading lines look for contours as far away as they are wide themselves, and leave some white.
    const widest = (0.5 * Math.max(settings.outline, settings.edge) * (1 + 1.1 * settings.weight) + settings.white + settings.pitch) / (unitsPerPixel * mmPerUnit) + 2;
    for (let stride = 2 ** Math.floor(Math.log2(widest)); stride >= 1; stride /= 2) {
      set({ tSeeds: seeds.texture, stride });
      passes.spread(spare);
      [seeds, spare] = [spare, seeds];
    }
    set({ tSeeds: seeds.texture });
    passes.tone(tone);
    passes.ink(plate);
    renderer.setSize(page.width, page.height, false);
    passes.print(null);

    drawn = { capital, frame, plateScale: ratio, page };
    return { frame, dpi };
  }

  /** What is at a pixel of the last drawing, counted from its upper left corner? */
  function probe(x: number, y: number): Probe {
    if (!drawn) throw new Mistake('Nothing has been drawn yet');
    const { capital, plateScale, page } = drawn;
    if (x < 0 || y < 0 || x >= page.width || y >= page.height) throw new Mistake(`${x},${y} is outside the drawing, which is ${page.width} by ${page.height}`);
    const read = (from: THREE.WebGLRenderTarget, px: number, py: number, index = 0) => {
      const wide = from.textures[index].type === THREE.FloatType;
      const buffer = wide ? new Float32Array(4) : new Uint16Array(4);
      renderer.readRenderTargetPixels(from, px, py, 1, 1, buffer, undefined, index);
      return Array.from(buffer, (v) => (wide ? v : THREE.DataUtils.fromHalfFloat(v)));
    };
    const partAt = (px: number, py: number) => capital.parts[read(seen, px, py)[3] - 1] as Part | undefined;

    const [px, py] = [Math.floor((x + 0.5) * plateScale), Math.floor((page.height - y - 0.5) * plateScale)];
    const [, , vz] = read(seen, px, py);
    const [vx, vy] = [drawn.frame.x0 + (px + 0.5) * (uniforms.unitsPerPixel.value as number), drawn.frame.y0 + (py + 0.5) * (uniforms.unitsPerPixel.value as number)];
    const [nx, ny, nz] = read(seen, px, py, 1);
    const [dark, inShadow, recess] = read(tone, px, py);
    const [dx, dy, half, kind] = read(seeds, px, py);
    const part = partAt(px, py);
    const mmPerPixel = (uniforms.unitsPerPixel.value as number) * (uniforms.mmPerUnit.value as number);
    return {
      part,
      position: part && new THREE.Vector3(vx, vy, vz).applyMatrix4(viewer.matrixWorld).toArray(),
      normal: part && new THREE.Vector3(nx, ny, nz).transformDirection(viewer.matrixWorld).toArray(),
      tone: dark,
      inShadow: inShadow > 0.5,
      recess,
      line: kind && Math.hypot(dx, dy) <= half + 0.5 ? { kind: lineKinds[kind], mm: 2 * half * mmPerPixel, part: partAt(px + dx, py + dy)! } : undefined,
    };
  }

  return { canvas: renderer.domElement, draw, probe };
}

/** All parts in one geometry, each vertex labelled with its part and group. */
function oneGeometry(parts: Part[]) {
  const vertices = parts.reduce((n, { mesh }) => n + mesh.positions.length / 3, 0);
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const part = new Float32Array(vertices);
  const group = new Float32Array(vertices);
  const ruling = new Float32Array(vertices * 2);
  const index = new Uint32Array(parts.reduce((n, { mesh }) => n + mesh.indices.length, 0));
  let [v, k] = [0, 0];
  for (const { id, group: own, mesh } of parts) {
    position.set(mesh.positions, v * 3);
    normal.set(mesh.normals, v * 3);
    ruling.set(mesh.rulings, v * 2);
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
  geometry.setAttribute('ruling', new THREE.BufferAttribute(ruling, 2));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return geometry;
}

/** What the shaders need to know about each part, by number. */
function tableOf({ parts, rings }: Capital) {
  const width = 512;
  const table = new Float32Array(width * Math.ceil(parts.length / width) * 4);
  for (const { id, lobe, black, name } of parts) table.set([lobe, black ? 1 : 0, name === 'bell' ? 1 : 0], (id - 1) * 4);
  // Rings run from back to front.
  rings.forEach((ring, i) => ring.parts.forEach(({ id }) => (table[(id - 1) * 4 + 2] = 1 - (i + 1) / rings.length)));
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
