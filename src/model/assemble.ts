// Turn a preset into a capital: build the core, hand out slots for leaves, and let the leaf function fill them.
// A capital that stands on another is built the same way. Then each storey is moved to its place.
import { buildCore, OPEN, type Core, type Solid } from './core.ts';
import { fallsFrom, type Falling } from './falls.ts';
import { leaf } from './leaf.ts';
import { clamp, mix, smooth, type RZ } from './math.ts';
import { moved, movedPoint, type Middle, type Move, type Part } from './mesh.ts';
import { readPreset, type Preset, type Ring } from './preset.ts';
import type { Raw } from './settings.ts';
import { crown, faceAt, fitLeaf, LATEST_TURN, pointsOn, shapeAt, SWELL, thickest, touches, turnsAt, type Fit, type InFront, type LeafShape, type Slot } from './shape.ts';

/** One ring after fitting. Checks and debug views use it to compare what was asked for with what was built. */
export interface BuiltRing {
  /** Position in the preset's list of rings. */
  index: number;
  ring: Ring;
  /** On a ring that hangs, heights count down from the top of the bell. */
  slots: Slot[];
  /** Every leaf of a ring sits in its slot the same way, so one fit serves them all. */
  fit: Fit;
  /** How far the ring was moved out to lie on top of the rings behind it. */
  nested: number;
  parts: Part[];
}

/** A capital, or one of several that stand on each other. */
export interface Capital {
  preset: Preset;
  core: Core;
  /** From back to front, which is also tallest first. Those that hang come last. */
  rings: BuiltRing[];
  /** What falls from the abacus. */
  falls?: Falling;
  /** Every part of it, and of what it stands on, in its place. */
  parts: Part[];
  /** Only its own, as they were built: upright, with a neck of radius 1 at height 0. The same as `parts`, unless they had to be moved. */
  bench: Part[];
  /** How they got from there to their place. */
  move?: Move;
  /** The capital that this one stands on. */
  on?: Capital;
  /** The plane that all of it sits on, and how wide the shaft is there. */
  neck: Core['neck'];
  /** The flat top that carries the beam. */
  bearing: Core['bearing'];
}

const GAP = 0.012; // clear space between the faces of two rings

export const build = (raw: Raw) => assemble(readPreset(raw));

/** The capital, and any that it stands on, from the bottom up. The path to its settings is '' for the one on top, then `on.`, and so on. */
export const storeysOf = (capital: Capital): { at: string; capital: Capital }[] => [...(capital.on ? storeysOf(capital.on).map(({ at, capital }) => ({ at: `on.${at}`, capital })) : []), { at: '', capital }];

export function assemble(preset: Preset): Capital {
  const storeys: { at: string; built: ReturnType<typeof upright>; move?: Move; top: number }[] = [];
  for (let [each, at]: [Preset | null, string] = [preset, '']; each; [each, at] = [each.on, `on.${at}`]) storeys.unshift({ at, built: upright(each), top: 0 });
  // Stack them up. Each stands on the lowest level of what it is made of, which is the lip of a bell that hangs.
  let [top, size] = [0, 1];
  for (const storey of storeys) {
    const { core, preset } = storey.built;
    size *= preset.on ? preset.size : 1;
    const [low, high] = preset.hanging ? [-core.bearing.y, -core.foot.y] : [preset.on ? core.foot.y : 0, core.bearing.y];
    storey.move = moveOf(preset, size, top - size * low);
    top += size * (high - low);
    storey.top = top;
  }

  // Where parts touch, the later one is in front. So first all bodies, then what is carved on them, then all leaves.
  const parts: Part[] = [];
  const bench = storeys.map((): Part[] => []);
  let [group, lobes] = [0, 0];
  const add = (k: number, solids: Solid[]) => {
    group++;
    const first = lobes + 1;
    const { at, move: whole } = storeys[k];
    // Only what lies on the bell winds round it.
    const move = whole?.wind && !/^(rings|friezes)/.test(solids[0]?.source) ? { ...whole, wind: undefined } : whole;
    const own = solids.map(({ lobe = 0, ...solid }, i): Part => ({ ...solid, id: parts.length + 1 + i, lobe: first + lobe, group }));
    lobes = Math.max(lobes, ...own.map(({ lobe }) => lobe));
    bench[k].push(...own);
    const placed = move ? own.map(mover(move)) : own;
    parts.push(...(at ? placed.map((part) => ({ ...part, name: at + part.name, source: at + part.source })) : placed));
    return own;
  };
  storeys.forEach(({ built }, k) => built.core.solids.forEach((solid) => add(k, [solid])));
  storeys.forEach(({ built }, k) => built.core.attached.forEach((solids) => add(k, solids)));
  storeys.forEach(({ built: { preset, rings } }, k) => {
    for (const { ring, index, slots, fit, parts: own } of rings) {
      const over = ring.hanging && { over: true, size: 1, up: preset.bell!.height };
      for (const [i, slot] of slots.entries()) {
        const solids = leaf(slot, ring, preset.seed * 7919 + index * 131 + i, fit);
        own.push(...add(k, over ? solids.map(mover(over)) : solids));
      }
    }
  });
  // What falls from an abacus lies on everything below that, so it comes last.
  const falling = storeys.map(({ built: { preset, core }, move: { size, up } = { size: 1, up: 0 } }, k) => {
    const { hem } = core;
    if (!preset.abacus?.falls || !hem) return undefined;
    // Turned copies share their indices with the original, and reach as far from the axis.
    const below = () => [...new Map(parts.map(({ mesh }) => [mesh.indices, mesh])).values()].map((mesh) => moved(mesh, { over: false, size: 1 / size, up: -up / size }));
    const falls = fallsFrom(preset.abacus.falls, hem, below, preset.seed * 7919);
    for (const solids of falls.attached) add(k, solids.map(mover({ over: true, size: 1, up: hem.y })));
    return falls;
  });

  return storeys.reduce<Capital | undefined>((on, { at, built, top, move }, k) => {
    const { bearing, neck, foot } = built.core;
    const scale = move?.size ?? 1;
    const flat = built.preset.hanging ? { half: foot.half, deep: foot.half } : bearing;
    return {
      ...built,
      falls: falling[k],
      bench: bench[k],
      ...(move && { move }),
      parts: parts.filter(({ name }) => name.startsWith(at)),
      ...(on && { on }),
      neck: on?.neck ?? (built.preset.hanging ? { ...neck, y: 0 } : neck),
      bearing: { y: top, half: scale * flat.half, deep: scale * flat.deep },
    };
  }, undefined)!;
}

/** How a storey gets from where it was built to its place, unless it is there already. */
function moveOf({ hanging, bell, volutes }: Preset, size: number, up: number): Move | undefined {
  // Stalks go straight up to the corners of the abacus, so what grows between them cannot wind.
  const angle = volutes?.attach === 'stalks' ? 0 : ((bell?.wind ?? 0) * Math.PI) / 180;
  if (!angle && !hanging && size === 1 && !up) return undefined;
  return { ...(angle && { wind: (y: number) => angle * clamp(y / bell!.height) }), over: hanging, size, up };
}

/** Moves solids that belong together. The parts of a leaf go on sharing the lines that shading follows. */
function mover(move: Move) {
  const lines = new Map<Part['leaf'], Part['leaf']>();
  return <T extends Pick<Part, 'mesh' | 'leaf'>>(solid: T): T => {
    const { leaf, mesh } = solid;
    if (leaf && !lines.has(leaf)) lines.set(leaf, { azimuth: leaf.azimuth, middles: { face: movedLine(leaf.middles.face, move), back: movedLine(leaf.middles.back, move) } });
    return { ...solid, mesh: moved(mesh, move), leaf: lines.get(leaf) };
  };
}

/** Those lines go along with their leaf. */
const movedLine = (middle: Middle, move: Move): Middle =>
  middle.map(({ lean, facing, centre, edges }) => ({
    lean: move.over ? -lean : lean,
    facing: facing + (move.wind?.(centre[1]) ?? 0),
    centre: movedPoint(centre, move),
    edges: [movedPoint(edges[0], move), movedPoint(edges[1], move)],
  }));

/** Build one storey upright: its body, and rings of leaves that are fitted to it and to each other. */
function upright(preset: Preset): Pick<Capital, 'preset' | 'core' | 'rings'> {
  const core = buildCore(preset);
  // Taller rings stand behind shorter ones, whatever their order in the file.
  const order = preset.rings.map((ring, index) => ({ ring, index })).sort((a, b) => b.ring.rise - a.ring.rise);
  const standing = laid(core, preset, order.filter(({ ring }) => !ring.hanging));
  if (standing.length === order.length) return { preset, core, rings: standing };
  // Leaves that hang are fitted to the bell as it looks upside down. No bead hides their feet.
  const { height } = preset.bell!;
  const over: Core = { ...core, bell: (y) => core.bell(height - y), collar: [core.bell(height), 0], cornice: [core.bell(0) + OPEN, height] };
  return { preset, core, rings: [...standing, ...laid(over, { ...preset, bead: null }, order.filter(({ ring }) => ring.hanging))] };
}

/** Fit rings of leaves that grow from the same end of the bell. */
function laid(core: Core, preset: Preset, order: { ring: Ring; index: number }[]): BuiltRing[] {
  // From back to front, lay each ring on whatever is behind it.
  const rings: BuiltRing[] = [];
  for (const { ring, index } of order) {
    const loose = makeSlots(core, preset, ring, index, 0);
    const nested = nest(fitLeaf(loose[0], ring).shape, loose, rings);
    const slots = makeSlots(core, preset, ring, index, nested + ring.standoff);
    rings.push({ index, ring, slots, nested, fit: fitLeaf(slots[0], ring), parts: [] });
  }
  // From front to back, turn each tip so that it clears the rings in front of it.
  for (let i = rings.length - 2; i >= 0; i--) {
    const behind = rings[i];
    const inFront = rings.slice(i + 1).flatMap((front) => gaps(behind.slots, front.slots).map((gap) => ({ front: front.fit.shape, gap })));
    // Rings with unlike counts meet at many angles. Fit by a few of them, then add any that still touch and fit again.
    let tried: InFront = spread(inFront, 7);
    for (let missed = tried; missed.length; tried = [...tried, ...missed]) {
      behind.fit = fitLeaf(behind.slots[0], behind.ring, tried);
      missed = behind.fit.ok ? inFront.filter(({ front, gap }) => touches(behind.fit.shape, front, gap)) : [];
    }
  }
  return rings;
}

/** How far the face of a leaf can stand off the surface it lies against. */
const relief = (ring: Ring, thick = ring.thick) => thick + Math.abs(ring.hollow) + crown(ring, 0);

/**
 * A pot starts at its foot with a sharp corner. If a thick leaf followed that, its face would fold through itself. So the leaf rounds the
 * corner off, as a ball does that is rolled into it. The ball touches what is below the corner and, a little higher, the pot.
 */
function rounded(seat: Slot['seat'], radius: number): Slot['seat'] {
  const lean = (y: number) => Math.atan2(seat(y + 1e-3) - seat(y - 1e-3), 2e-3);
  const beyond = (y: number) => seat(y) - seat(0) > radius * (1 - Math.cos(lean(y)));
  let [low, touch] = [0, radius];
  if (lean(2e-3) <= 0 || !beyond(touch)) return seat;
  for (let i = 0; i < 20; i++) {
    const middle = (low + touch) / 2;
    if (beyond(middle)) touch = middle;
    else low = middle;
  }
  const centre: RZ = [seat(0) + radius, touch - radius * Math.sin(lean(touch))];
  return (y) => (y > centre[1] && y < touch ? centre[0] - Math.sqrt(radius ** 2 - (y - centre[1]) ** 2) : seat(y));
}

/** Divide a ring into slots, one for each leaf. `out` moves the whole ring away from the bell. */
function makeSlots(core: Core, preset: Preset, ring: Ring, index: number, out: number): Slot[] {
  const { height } = preset.bell!; // or it would have no rings
  // Rings lie on each other square to the bell. Where that leans, they are further apart from side to side, or petals on a pot would
  // come loose from it at its belly. How far it leans is measured over a short stretch, or the rings in front would make much of the
  // corner at its foot. All this is read from a table, because the leaves ask for it millions of times.
  const [STEPS, STRETCH] = [256, 0.06];
  const slope = Float64Array.from({ length: STEPS + 2 }, (_, i) => {
    const y = (i / STEPS) * height;
    const [from, to] = [Math.max(0, y - STRETCH), Math.min(height, y + STRETCH)];
    return Math.hypot(1, (core.bell(to) - core.bell(from)) / (to - from));
  });
  const steepness = (y: number) => { const at = clamp(y / height) * STEPS; const i = Math.floor(at); return mix(slope[i], slope[i + 1], at - i); };
  const seat = out ? (y: number) => core.bell(y) + out * steepness(y) : core.bell;

  // How far may a tip project? The roadmap leaves that open. Here: up to a straight line from the bead to the edge of
  // the abacus, which `reach` moves. Where a bell is wider than its abacus, the line runs to just past the lip instead.
  const high: RZ = [Math.max(core.cornice[0], core.bell(height) + 0.2), core.cornice[1]];
  // And where one bulges out through it, the line starts at its belly.
  const belly = Array.from({ length: 15 }, (_, i): RZ => [core.bell((i / 20) * height), (i / 20) * height]);
  const rising = ([r, y]: RZ) => (high[0] - r) / (high[1] - y);
  const low = [core.collar, ...belly].reduce((a, b) => (rising(b) < rising(a) ? b : a));
  const line = (y: number) => mix(low[0], high[0], (y - low[1]) / (high[1] - low[1]));
  // Whatever the line says, leave room for the leaf itself. Where the bell leans out, its thickness measures more across than through.
  const steep = (y: number) => Math.hypot(1, (seat(y + 1e-3) - seat(y - 1e-3)) / 2e-3);
  const room = (y: number) => Math.max(core.bell(y) + ring.reach * (line(y) - core.bell(y)), seat(y) + (relief(ring, thickest(ring)) + 0.03) * steep(y));
  const limit = (y: number) => room(Math.max(1e-3, y)); // what goes down behind the bead has as much as just above the foot of the bell

  // Leaves grow from behind the bead. If all rings together are too thick for it to hide, they are pressed in at the foot.
  // Every ring is pressed by the same share, which keeps them in order.
  const pile = preset.rings.reduce((sum, other) => (other.hanging ? sum : sum + relief(other) + other.standoff + GAP), 0);
  const pressed = preset.bead ? Math.min(1, (core.collar[0] - 0.01 - core.bell(0)) / pile) : 1;
  const press = (y: number) => mix(pressed, 1, smooth(0, SWELL, y));
  const lying = preset.bead ? rounded(seat, relief(ring) + 0.01) : seat; // without a bead, leaves start right at the corner

  return Array.from({ length: ring.count }, (_, i) => ({
    name: `rings.${index}/leaf-${String(i).padStart(2, '0')}`,
    source: `rings.${index}`,
    azimuth: ((i + ring.offset) / ring.count) * 2 * Math.PI,
    halfAngle: (ring.share * Math.PI) / ring.count,
    foot: preset.bead ? -preset.bead.size / 3 : 0,
    level: preset.bead ? -Infinity : 0,
    top: ring.rise * height,
    seat: lying,
    core: core.bell,
    steepness,
    limit,
    press,
  }));
}

/** The different angles between a leaf of one ring and the leaves of another that it overlaps. Leaves are symmetrical, so left and right count as one. */
export function gaps(from: Slot[], to: Slot[]) {
  const found = new Set<number>();
  for (const a of from) {
    for (const b of to) {
      const turn = b.azimuth - a.azimuth;
      const gap = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
      if (gap < a.halfAngle + b.halfAngle) found.add(Math.round(gap * 1e4) / 1e4);
    }
  }
  return [...found].sort((a, b) => a - b);
}

/** At most `most` items, spread evenly over a list. */
const spread = <T>(list: T[], most: number) => (list.length <= most ? list : Array.from({ length: most }, (_, i) => list[Math.round((i / (most - 1)) * (list.length - 1))]));

/** How far out a ring has to stand for its leaves to cover the faces of those behind. */
function nest(shape: LeafShape, slots: Slot[], behind: BuiltRing[]) {
  let out = 0;
  const { press, steepness } = shape.slot;
  /** How far a ring moves from side to side at a height, when all of it moves out by 1. */
  const apart = (y: number) => press(y) * steepness(y);
  const cover = (theirs: LeafShape, gap: number) => {
    const top = Math.min(shape.spine.top, turnsAt(theirs));
    // Look from each leaf at the other, because the highest point of either can lie under or over any part of its neighbour.
    for (const [angle, y, r] of pointsOn(theirs, top, true)) {
      const mine = faceAt(shape, angle + gap, y);
      if (mine) out = Math.max(out, (r - mine) / apart(y) + GAP);
    }
    for (const [angle, y, r] of pointsOn(shape, top, false)) {
      const other = faceAt(theirs, angle - gap, y);
      if (other) out = Math.max(out, (other - r) / apart(y) + GAP);
    }
  };
  for (const { slots: theirSlots, ring, fit } of behind) {
    // The leaf behind may have to turn later to clear this one, so cover it as it is now and as it would be then.
    const later = shapeAt(theirSlots[0], ring, LATEST_TURN);
    for (const gap of spread(gaps(slots, theirSlots), 15)) for (const sign of gap ? [1, -1] : [1]) cover(fit.shape, sign * gap), cover(later, sign * gap);
  }
  return out;
}
