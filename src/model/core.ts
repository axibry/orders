// The body of the capital, from below: a neck, a bead, a bell and an echinus turned on a lathe, then an oblong block or creatures
// in its place, then an abacus. A capital can do without any of them but the neck.
import { oblong } from './block.ts';
import { doubleBull } from './bull.ts';
import { cubeOn } from './cube.ts';
import { carved, cushionOf, eggsOn } from './eggs.ts';
import type { Piece } from './flat.ts';
import { flowers } from './flower.ts';
import { friezeOn, friezeOnFaces, friezeOnMolding, pearls, uncut } from './frieze.ts';
import { clamp, mix, type RZ } from './math.ts';
import type { Mesh, Part } from './mesh.ts';
import { nichesOn } from './niches.ts';
import { alongRun, curve, lathe, planOf, sweep, type Run } from './plan.ts';
import type { Abacus, Bell, Frieze, Molding, Preset } from './preset.ts';
import type { Volute } from './spiral.ts';
import { stalks } from './stalks.ts';

export interface Solid extends Pick<Part, 'name' | 'source' | 'mesh' | 'leaf' | 'ground' | 'smooth'> {
  /** Which lobe of a leaf it belongs to, if the leaf has any. */
  lobe?: number;
}

const NECK = 1;
export const OPEN = 0.15; // how far tips may reach out over the lip of a bell with nothing on it
const SHAFT = 0.35; // a stretch of plain shaft below the neck, so that a drawing shows what the capital stands on
const { PI, cos, max, min, sin } = Math;

export interface Core {
  solids: Solid[];
  /** What is carved on them or attached to them, from back to front. The solids of one list read as one thing. */
  attached: Solid[][];
  /** The volute at the right of the front, laid out flat. The others are its copies. */
  volute?: Volute;
  /** The creature at the right, as it is laid out flat, seen from the side. The other is its mirror image. */
  creature?: Piece[];
  /** What is laid out flat of friezes and foliage: one step or one side of each, and the path to its settings. */
  sheets: { at: string; pieces: (Piece & { lobe: number })[] }[];
  /** Radius of the bell at a height. */
  bell: (y: number) => number;
  /** Its lowest level, where it stands on something, and how far it reaches there. */
  foot: { y: number; half: number };
  /** The plane the capital sits on, and how wide the shaft is there. */
  neck: { y: number; diameter: number };
  /** The flat top that carries the beam: how far it reaches to the sides, and to the front. */
  bearing: { y: number; half: number; deep: number };
  /** Widest point of the bead. Leaves must rise from behind it. */
  collar: RZ;
  /** Furthest edge of what lies on the bell, where that is nearest to the axis. */
  cornice: RZ;
  /** Underside of what lies on the bell. */
  soffit: { y: number; half: number };
  /** Underside of the abacus, and how far it reaches in each direction. */
  hem?: { y: number; edge: (azimuth: number) => number };
}

/** The outline of a pot, from its foot (0) to its lip (1): 1 at its belly, and 0 at both ends. */
function pot(t: number, belly: number) {
  const [rising, falling] = belly < 0.5 ? [1, (1 - belly) / belly] : [belly / (1 - belly), 1];
  return (t / belly) ** rising * ((1 - t) / (1 - belly)) ** falling;
}

/** The radius of a bell, from its foot (0) to its lip (1). A waist eases in from the belly and out to the lip. */
function outlineOf({ neck, taper, flare, power, bulge, belly, waist }: Bell, t: number) {
  const swell = bulge && t < 1 ? bulge * pot(t, belly) : 0;
  const drawn = waist && t > belly && t < 1 ? waist * sin((PI * (t - belly)) / (1 - belly)) ** 2 : 0;
  return neck + taper * t + flare * t ** power + swell - drawn;
}

/** Build it upright, with a neck of radius 1 at height 0. Whatever stands on something, or hangs, is put in its place later. */
export function buildCore({ on, hanging, bell, bead, rings, friezes, echinus, niches, cube, block, volutes, creatures, abacus }: Preset): Core {
  const solids: Solid[] = [];
  const attached: Solid[][] = [];
  const add = (name: string, source: string, mesh: Mesh, ground = false) => solids.push({ name, source, mesh, ground });

  // The bell's outline. It is read from a table, because the leaves ask for it millions of times.
  const outline = Float64Array.from({ length: 514 }, (_, i) => (bell ? outlineOf(bell, i / 512) : NECK));
  const height = bell?.height ?? 0;
  const radius = (y: number) => {
    const at = height && clamp(y / height) * 512;
    const i = Math.floor(at);
    return mix(outline[i], outline[i + 1], at - i);
  };

  // Heights count from the foot of the bell, so the bead and the neck lie below 0.
  let y = 0;
  let collar: RZ = [NECK, 0];
  if (bead) {
    const bulge = bead.size / 2;
    for (let k = 0; k < bead.count; k++, y -= bead.size) {
      const middle = y - bulge;
      collar = k === 0 ? [NECK + 0.045 + bulge, middle] : collar;
      const [name, thick] = [bead.count > 1 ? `bead-${k + 1}` : 'bead', bulge * uncut(bead)];
      add(name, 'bead', lathe([
        curve(20, (t) => [NECK + 0.045 + thick * cos((t - 0.5) * PI), middle + thick * sin((t - 0.5) * PI)]),
      ]), bead.cuts > 0);
      if (bead.cuts) attached.push(pearls(bead, NECK + 0.045, middle, bulge, name));
    }
  }
  const foot = { y, half: bead ? NECK + 0.045 : bell ? bell.neck : 0 };
  if (hanging) {
    // The shaft goes up into the bell, as far as that is wider. A bell may draw in once more above its lip.
    const inside = (height * (1 + Array.from({ length: 33 }, (_, i) => radius((height * i) / 32)).findLastIndex((r) => r <= NECK + 0.02))) / 32;
    if (!on) add('neck', 'bell', lathe([[[NECK, min(inside + 0.02, height)], [NECK, height + 0.1 + SHAFT]]]));
    y = height;
  } else if (!on && bead) {
    // A fillet, then a hollow that eases into the shaft.
    const [fillet, hollow] = [0.05, 0.12];
    const edge = NECK + 0.09;
    add('neck', 'bead', lathe([
      [[NECK, y - fillet - hollow - SHAFT], [NECK, y - fillet - hollow]],
      curve(14, (t) => [mix(edge, NECK, cos((t * PI) / 2)), y - fillet - hollow + hollow * sin((t * PI) / 2)]),
      [[edge, y - fillet], [edge, y]],
    ]));
    y -= fillet + hollow;
  } else if (!on) {
    add('neck', 'bell', lathe([[[NECK, -0.1 - SHAFT], [NECK, 0]]]));
    y = -0.1;
  }
  const neck = { y, diameter: NECK * 2 };

  if (bell) {
    const from = bead || !on ? -min(0.05, (bead?.size ?? 0.1) / 2) : 0; // hidden in the bead or in the shaft
    add('bell', 'bell', lathe([curve(64, (t) => [radius(mix(from, height, t)), mix(from, height, t)])]), !!(rings.length || friezes.length || volutes || abacus?.falls));
  }

  const sheets: Core['sheets'] = friezes.map((frieze, i) => {
    const source = `friezes.${i}`;
    const { from, to, border, relief, lift } = frieze;
    const ground = lift ? (y: number) => radius(y) + lift : radius;
    const { solids, sheet } = friezeOn(frieze, ground, from * height + border, to * height - border, source);
    if (lift) add(`${source}/ground`, source, lathe([curve(16, (t) => { const y = mix(from, to, t) * height; return [ground(y), y]; })]), true);
    for (const [name, foot] of border ? [['lower', from * height], ['upper', to * height - border]] as const : []) {
      const out = min(border / 2, relief);
      add(`${source}/${name}-border`, source, lathe([curve(10, (t) => { const y = foot + border * t; return [ground(y) + out * sin(t * PI), y]; })]));
    }
    attached.push(solids);
    return { at: source, pieces: sheet };
  });

  const corner = abacus ? min(abacus.half, abacus.plan === 'oblong' ? abacus.deep : Infinity) + abacus.moldings[0].from : 1.3 * radius(height); // how far out it is
  const grown = volutes?.attach === 'stalks' ? stalks(volutes, radius, height, corner, !!abacus?.flower) : undefined;
  if (grown) attached.push(...grown.attached);

  // From here on up, each thing lies on the one before.
  let top = height;
  let bearing = { half: radius(height), deep: radius(height) };
  let lowest: { half: number; cornice: RZ } | undefined; // of what lies on the bell
  let hem: Core['hem'];
  if (echinus) {
    const foot = bearing.half;
    const cushion = cushionOf(echinus, foot, top);
    add('echinus', 'echinus', lathe([curve(24, (t) => cushion(t, -carved(echinus)))]), echinus.eggs > 0);
    attached.push(eggsOn(echinus, cushion));
    top += echinus.height;
    bearing = { half: foot + echinus.out, deep: foot + echinus.out };
    lowest = { half: foot, cornice: [bearing.half, top] };
  }
  if (niches) {
    const tiers = nichesOn(niches, top, bearing.half);
    solids.push(...tiers.solids);
    attached.push(...tiers.attached);
    sheets.push(...tiers.sheets);
    lowest ??= { half: bearing.half, cornice: [tiers.top.half, tiers.top.y] };
    top = tiers.top.y;
    bearing = { half: tiers.top.half, deep: tiers.top.half };
  }
  if (cube) {
    const bare = bearing.half;
    const { solids: made, attached: carved, sheet, top: upper } = cubeOn(cube, top, echinus ? () => bare : (down) => radius(height - down));
    solids.push(...made);
    attached.push(...carved);
    if (sheet.length) sheets.push({ at: 'cube', pieces: sheet });
    lowest ??= { half: bare, cornice: [cube.half, top + cube.round * cube.height] };
    top = upper.y;
    bearing = { half: upper.half, deep: upper.half };
  }
  const leaves = max(-Infinity, ...rings.map(({ rise }) => rise * height)); // up to where they rise
  const body = block && !creatures ? oblong(block, volutes, top, max(bearing.half, collar[0]), leaves) : undefined;
  const herd = block && creatures ? doubleBull(block, creatures, top) : undefined;
  if (block && herd) {
    attached.push(herd.solids);
    lowest ??= { half: block.deep, cornice: [block.deep, top] };
    top += block.height;
    bearing = herd.top;
  }
  if (block && body) {
    solids.push(...body.solids);
    attached.push(...body.attached);
    const near = min(block.half, block.deep);
    lowest ??= { half: near, cornice: [near, top] };
    top += block.height;
    bearing = body.top;
  }
  if (abacus) {
    const { plan, near, half, deep } = planOf(abacus);
    const foot = top;
    const behind = abacus.frieze ? tallestFlat(abacus.moldings) : -1;
    let edge: RZ = [0, top];
    lowest ??= { half: near + abacus.moldings[0].from, cornice: edge };
    abacus.moldings.forEach((molding, i) => {
      const run = moldingRun(molding, top);
      add(`abacus/${molding.type}-${i + 1}`, `abacus.moldings.${i}`, abacus.plan === 'round' ? lathe([run.map(([out, y]) => [half + out, y])]) : sweep(plan, run), i === behind || !!molding.frieze);
      if (molding.frieze) { const at = `abacus.moldings.${i}.frieze`; sheets.push({ at, pieces: onMolding(molding.frieze, run, at) }); }
      for (const [out, y] of run) if (near + out > edge[0]) edge = [near + out, y];
      top += molding.h;
    });
    if (!lowest.cornice[0]) lowest.cornice = edge;
    const { from: out } = abacus.moldings[0];
    const outline = abacus.plan === 'round' ? [] : plan(out).flat();
    hem = { y: foot, edge: (azimuth) => (outline.length ? edgeOf(outline, azimuth) : half + out) };
    if (abacus.frieze) sheets.push({ at: 'abacus.frieze', pieces: onSlab(abacus.frieze) });
    if (abacus.flower) {
      const outs = abacus.moldings.flatMap(({ from, to }) => [from, to]);
      const size = min(abacus.flower.size, (top - foot) / 1.3); // or it would hang below the abacus
      attached.push(...flowers({ ...abacus.flower, size }, min((foot + top) / 2, top - size - 0.02), near + max(...outs), max(...outs) - min(...outs) + 0.02, abacus.plan === 'many' ? abacus.sides : 4));
    }
    const { to } = abacus.moldings.at(-1)!;
    bearing = { half: half + to, deep: deep + to };
  }
  /** The sides of the abacus that have to be built. Each stands for as many as there are turns that lead from it to one like it. */
  function sidesOf({ plan }: Abacus, all: number) {
    // Those of a concave slab lie between its corners.
    const every = plan === 'concave' ? all / 4 : 1;
    const kinds = plan === 'oblong' ? 2 : 1;
    const long = Array.from({ length: all / every }, (_, i) => i);
    return long.slice(0, kinds).map((k) => ({ side: k * every, turns: long.filter((i) => i % kinds === k).map((i) => ((i - k) * 2 * PI) / long.length) }));
  }
  /** A frieze that belongs to a molding, whatever the shape of that. */
  function onMolding(frieze: Frieze, run: Run, source: string) {
    const { plan, half } = planOf(abacus!);
    const round = abacus!.plan === 'round';
    const outline = alongRun(run);
    const [low, high] = [frieze.from * outline.long, frieze.to * outline.long];
    /** A band of its own, so far off the face of the molding. */
    const band = (name: string, from: number, to: number, off: (t: number) => number, ground = false) => {
      const own = curve(to - from > 0.1 ? 16 : 10, (t) => outline.at(mix(from, to, t), off(t)));
      add(`${source}/${name}`, source, round ? lathe([own.map(([out, y]) => [half + out, y])]) : sweep(plan, own), ground);
    };
    const { border, relief, lift } = frieze;
    if (lift) band('ground', low, high, () => lift, true);
    for (const [name, s] of border ? [['lower', low], ['upper', high - border]] as const : []) band(`${name}-border`, s, s + border, (t) => lift + min(border / 2, relief) * sin(t * PI));
    const lifted = lift ? curve(24, (t) => outline.at(t * outline.long, lift)) : run;
    const { solids, sheet } = friezeOnMolding(frieze, lifted, round ? half : { plan, sides: sidesOf(abacus!, plan(0).length) }, source);
    attached.push(solids);
    return sheet;
  }
  /** A frieze on the tallest flat molding of the abacus. */
  function onSlab(frieze: Frieze) {
    const { plan, moldings } = abacus!;
    const source = 'abacus.frieze';
    const tallest = tallestFlat(moldings);
    const { from, to, border, relief, lift } = frieze;
    const { h, from: flush } = moldings[tallest];
    const out = flush + lift;
    const foot = top - moldings.slice(tallest).reduce((sum, { h }) => sum + h, 0);
    const [low, high] = [foot + from * h + border, foot + to * h - border];
    if (lift) {
      const run: Run = [[out, low - border], [out, high + border]];
      add(`${source}/ground`, source, plan === 'round' ? lathe([run.map(([by, y]) => [abacus!.half + by, y])]) : sweep(planOf(abacus!).plan, run), true);
    }
    for (const [name, y] of border ? [['lower', low - border], ['upper', high]] as const : []) {
      const run = curve(10, (t): RZ => [out + min(border / 2, relief) * sin(t * PI), y + border * t]);
      add(`${source}/${name}-border`, source, plan === 'round' ? lathe([run.map(([by, y]) => [abacus!.half + by, y])]) : sweep(planOf(abacus!).plan, run));
    }
    const sides = plan === 'round' ? [] : planOf(abacus!).plan(out);
    const faces = plan === 'round' ? [] : sidesOf(abacus!, sides.length).map(({ side, turns }) => ({ line: sides[side], turns }));
    const { solids, sheet } = plan === 'round' ? friezeOn(frieze, () => abacus!.half + out, low, high, source) : friezeOnFaces(frieze, faces, low, high, source);
    attached.push(solids);
    return sheet;
  }
  const { cornice, half } = lowest ?? { cornice: [bearing.half + OPEN, top], half: bearing.half };
  foot.half ||= half;
  return { solids, attached, volute: (grown ?? body)?.volute, creature: herd?.sheet, sheets, bell: radius, foot, neck, bearing: { y: top, ...bearing }, collar, cornice, soffit: { y: height, half }, hem };
}

/** How far from the axis an outline lies in some direction. */
function edgeOf(outline: [x: number, z: number][], azimuth: number) {
  const [dx, dz] = [sin(azimuth), cos(azimuth)];
  let far = 0;
  outline.forEach(([x0, z0], i) => {
    const [x1, z1] = outline[(i + 1) % outline.length];
    const [a, b] = [x0 * dz - z0 * dx, x1 * dz - z1 * dx]; // how far to the side its two ends lie
    if (a * b > 0 || a === b) return;
    const k = a / (a - b);
    far = max(far, mix(x0, x1, k) * dx + mix(z0, z1, k) * dz);
  });
  return far;
}

/** The flat molding with room for a frieze. */
const tallestFlat = (moldings: Molding[]) => moldings.reduce((best, { type, h }, i) => (type === 'flat' && !(h <= moldings[best]?.h) ? i : best), -1);

/** The outline of one molding: straight, bulging out (ovolo), hollowed in (cavetto) or a half round (torus). Its first number says how far it stands out. */
function moldingRun({ type, h, from, to }: Molding, y: number): Run {
  const quarter = PI / 2;
  if (type === 'ovolo') return curve(16, (t) => [mix(from, to, sin(t * quarter)), y + h * (1 - cos(t * quarter))]);
  if (type === 'torus') return curve(24, (t) => [mix(from, to, sin(t * PI)), y + (h * (1 - cos(t * PI))) / 2]);
  if (type === 'cavetto') return curve(16, (t) => [mix(to, from, cos(t * quarter)), y + h * sin(t * quarter)]);
  return [[from, y], [to, y + h]];
}
