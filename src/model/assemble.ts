// Turn a preset into a capital: build the core, hand out slots for leaves, and let the leaf function fill them.
import { buildCore, type Core, type Solid } from './core.ts';
import { fitLeaf, LATEST_TURN, leaf, overlap, section, shapeAt, SWELL, touches, turnsAt, type Fit, type InFront, type LeafShape, type Slot } from './leaf.ts';
import { mix, smooth, type RZ } from './math.ts';
import type { Part } from './mesh.ts';
import { readPreset, type Preset, type Ring } from './preset.ts';
import type { Raw } from './settings.ts';

/** One ring after fitting. Checks and debug views use it to compare what was asked for with what was built. */
export interface BuiltRing {
  /** Position in the preset's list of rings. */
  index: number;
  ring: Ring;
  slots: Slot[];
  /** Every leaf of a ring sits in its slot the same way, so one fit serves them all. */
  fit: Fit;
  /** How far the ring was moved out to lie on top of the rings behind it. */
  nested: number;
  parts: Part[];
}

export interface Capital {
  preset: Preset;
  core: Core;
  /** From back to front, which is also tallest first. */
  rings: BuiltRing[];
  parts: Part[];
}

const GAP = 0.012; // clear space between the faces of two rings

export const build = (raw: Raw) => assemble(readPreset(raw));

export function assemble(preset: Preset): Capital {
  const core = buildCore(preset.bell, preset.bead, preset.abacus);

  // Taller rings stand behind shorter ones, whatever their order in the file.
  const order = preset.rings.map((ring, index) => ({ ring, index })).sort((a, b) => b.ring.rise - a.ring.rise);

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

  const parts: Part[] = [];
  let group = 0;
  const add = (solids: Solid[]) => {
    group++;
    return solids.map((solid) => {
      const part: Part = { ...solid, id: parts.length + 1, group };
      parts.push(part);
      return part;
    });
  };
  for (const solid of core.solids) add([solid]);
  for (const { ring, index, slots, fit, parts: own } of rings) {
    for (const [i, slot] of slots.entries()) own.push(...add(leaf(slot, ring, preset.seed * 7919 + index * 131 + i, fit)));
  }
  return { preset, core, rings, parts };
}

/** How far the face of a leaf can stand off the surface it lies against. */
const relief = ({ thick, hollow, rib }: Ring) => thick + Math.abs(hollow) + rib;

/** Divide a ring into slots, one for each leaf. `out` moves the whole ring away from the bell. */
function makeSlots(core: Core, preset: Preset, ring: Ring, index: number, out: number): Slot[] {
  const { height } = preset.bell;
  const seat = (y: number) => core.bell(y) + out;

  // How far may a tip project? The usual rule for leaves on a capital: up to a straight line from the bead to the edge
  // of the abacus. Some capitals have a bell wider than their abacus, and there the line runs to just past the lip.
  const [low, high]: RZ[] = [core.collar, [Math.max(core.cornice[0], core.bell(height) + 0.2), core.cornice[1]]];
  const line = (y: number) => mix(low[0], high[0], (y - low[1]) / (high[1] - low[1]));
  // Whatever the rule says, leave room for the leaf itself. Where the bell leans out, its thickness measures more across than through.
  const steep = (y: number) => Math.hypot(1, (seat(y + 1e-3) - seat(y - 1e-3)) / 2e-3);
  const limit = (y: number) => Math.max(core.bell(y) + ring.reach * (line(y) - core.bell(y)), seat(y) + (relief(ring) + 0.03) * steep(y));

  // Leaves grow from behind the bead. If all rings together are too thick for it to hide, they are pressed in at the foot.
  // Every ring is pressed by the same share, which keeps them in order.
  const pile = preset.rings.reduce((sum, other) => sum + relief(other) + other.standoff + GAP, 0);
  const pressed = preset.bead ? Math.min(1, (core.collar[0] - 0.01 - core.bell(0)) / pile) : 1;
  const press = (y: number) => mix(pressed, 1, smooth(0, SWELL, y));

  return Array.from({ length: ring.count }, (_, i) => ({
    name: `rings.${index}/leaf-${String(i).padStart(2, '0')}`,
    source: `rings.${index}`,
    azimuth: ((i + ring.offset) / ring.count) * 2 * Math.PI,
    halfAngle: (ring.share * Math.PI) / ring.count,
    foot: preset.bead ? -preset.bead.size / 3 : 0,
    top: ring.rise * height,
    seat,
    core: core.bell,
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
  const cover = (theirs: LeafShape, gap: number, upTo: number) => {
    for (const angle of overlap(slots[0], theirs.slot, gap)) {
      const [mine, other] = [section(shape, angle), section(theirs, angle - gap)];
      if (!mine || !other) continue;
      for (let k = 1; k <= 16; k++) {
        const y = (k / 16) * upTo;
        const [a, b] = [radiusAt(mine.face, y), radiusAt(other.face, y)];
        if (a && b) out = Math.max(out, (b - a) / shape.slot.press(y) + GAP);
      }
    }
  };
  for (const { slots: theirSlots, ring, fit } of behind) {
    // The leaf behind may have to turn later to clear this one, so cover it as it is now and as it would be then.
    const later = shapeAt(theirSlots[0], ring, LATEST_TURN);
    for (const gap of spread(gaps(slots, theirSlots), 15)) {
      cover(fit.shape, gap, Math.min(turnsAt(shape), turnsAt(fit.shape)));
      cover(later, gap, Math.min(shape.slot.top, turnsAt(later)));
    }
  }
  return out;
}

/** Radius of a section line where it first passes a height. Undefined if the leaf is too narrow there to be cut. */
function radiusAt(line: RZ[], y: number) {
  const i = line.findIndex((p) => p[1] >= y);
  if (i < 1) return undefined;
  const [a, b] = [line[i - 1], line[i]];
  return mix(a[0], b[0], (y - a[1]) / (b[1] - a[1]));
}
