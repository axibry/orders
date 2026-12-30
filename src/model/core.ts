// The body of the capital: a neck, a bead and a bell turned on a lathe, with a square abacus on top.
import { clamp, mix, type RZ } from './math.ts';
import { merge, patch, type Mesh, type Part, type Point } from './mesh.ts';
import type { Abacus, Bead, Bell, Molding } from './preset.ts';

/** One smooth stretch of an outline, from the bottom up. Two stretches meet in a hard edge. */
type Run = RZ[];

const AROUND = 192;
const { PI, sin, cos } = Math;

const curve = (steps: number, f: (t: number) => RZ): Run => Array.from({ length: steps + 1 }, (_, k) => f(k / steps));

/** Close an outline with flat lids, so that it becomes a solid. */
const solid = (runs: Run[]): Run[] => {
  const [first, last] = [runs[0][0], runs.at(-1)!.at(-1)!];
  return [[[0, first[1]], first], ...runs, [last, [0, last[1]]]];
};

// Engravers rule flat bands with upright lines and curved ones with level lines, which tells them apart at a glance.
const isCurved = (run: Run) => run.length > 2;
const isLid = (run: Run) => !isCurved(run) && run[0][1] === run[1][1];
const level = { rule: ([, y]: Point): [number, number] => [y, 0] };
const lid = { lay: 'flat', rule: ([x, , z]: Point): [number, number] => [x, z] } as const;

/** Spin an outline round the axis. */
export const lathe = (runs: Run[]): Mesh =>
  merge(
    solid(runs).map((run) =>
      patch(AROUND, run.length - 1, (i, j) => {
        const angle = (((i % AROUND) / AROUND) * 2 - 1) * PI;
        return [run[j][0] * sin(angle), run[j][1], run[j][0] * cos(angle)];
      }, { wrap: true, ...(isCurved(run) ? level : isLid(run) ? lid : { lay: 'upright' }) }),
    ),
  );

/** Sweep an outline round a square, with mitred corners. */
export const square = (runs: Run[]): Mesh =>
  merge(
    solid(runs).flatMap((run) =>
      [0, 1, 2, 3].map((side) =>
        patch(1, run.length - 1, (i, j): Point => {
          const [half, y] = run[j];
          const x = (i * 2 - 1) * half;
          return [[x, y, half], [half, y, -x], [-x, y, -half], [-half, y, x]][side] as Point;
        }, isCurved(run) ? level : isLid(run) ? lid : { lay: 'flat', rule: ([x, y, z]) => [side % 2 ? z : x, y] }),
      ),
    ),
  );

export interface Solid extends Pick<Part, 'name' | 'source' | 'mesh' | 'leaf'> {
  /** Which lobe of a leaf it belongs to, if the leaf has any. */
  lobe?: number;
}

const NECK = 1;
const SHAFT = 0.35; // a stretch of plain shaft below the neck, so that a drawing shows what the capital stands on

export interface Core {
  solids: Solid[];
  /** Radius of the bell at a height. */
  bell: (y: number) => number;
  /** The plane the capital sits on, and how wide the shaft is there. */
  neck: { y: number; diameter: number };
  /** The flat top that carries the beam. */
  bearing: { y: number; half: number };
  /** Widest point of the bead. Leaves must rise from behind it. */
  collar: RZ;
  /** Furthest edge of the abacus. */
  cornice: RZ;
  /** Underside of the abacus. */
  soffit: { y: number; half: number };
}

export function buildCore(bell: Bell, bead: Bead | null, abacus: Abacus): Core {
  const solids: Solid[] = [];
  const add = (name: string, source: string, mesh: Mesh) => solids.push({ name, source, mesh });

  // The bell's outline. It is read from a table, because the leaves ask for it millions of times.
  const outline = Float64Array.from({ length: 514 }, (_, i) => bell.neck + bell.taper * (i / 512) + bell.flare * (i / 512) ** bell.power);
  const radius = (y: number) => {
    const at = clamp(y / bell.height) * 512;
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
      add(bead.count > 1 ? `bead-${k + 1}` : 'bead', 'bead', lathe([
        curve(20, (t) => [NECK + 0.045 + bulge * cos((t - 0.5) * PI), middle + bulge * sin((t - 0.5) * PI)]),
      ]));
    }
    // A fillet, then a hollow that eases into the shaft.
    const [fillet, hollow] = [0.05, 0.12];
    const edge = NECK + 0.09;
    add('neck', 'bead', lathe([
      [[NECK, y - fillet - hollow - SHAFT], [NECK, y - fillet - hollow]],
      curve(14, (t) => [mix(edge, NECK, cos((t * PI) / 2)), y - fillet - hollow + hollow * sin((t * PI) / 2)]),
      [[edge, y - fillet], [edge, y]],
    ]));
    y -= fillet + hollow;
  } else {
    add('neck', 'bell', lathe([[[NECK, -0.1 - SHAFT], [NECK, 0]]]));
    y = -0.1;
  }
  const neck = { y, diameter: NECK * 2 };

  const foot = -Math.min(0.05, (bead?.size ?? 0.1) / 2);
  add('bell', 'bell', lathe([curve(64, (t) => [radius(mix(foot, bell.height, t)), mix(foot, bell.height, t)])]));

  let top = bell.height;
  let cornice: RZ = [0, top];
  abacus.moldings.forEach((molding, i) => {
    const run = moldingRun(molding, abacus.half, top);
    add(`abacus/${molding.type}-${i + 1}`, `abacus.moldings.${i}`, square([run]));
    for (const point of run) if (point[0] > cornice[0]) cornice = point;
    top += molding.h;
  });
  const last = abacus.moldings.at(-1)!;
  return {
    solids,
    bell: radius,
    neck,
    bearing: { y: top, half: abacus.half + last.to },
    collar,
    cornice,
    soffit: { y: bell.height, half: abacus.half + abacus.moldings[0].from },
  };
}

/** The outline of one molding: straight, bulging out (ovolo) or hollowed in (cavetto). */
function moldingRun({ type, h, from, to }: Molding, half: number, y: number): Run {
  const quarter = PI / 2;
  if (type === 'ovolo') return curve(16, (t) => [half + mix(from, to, sin(t * quarter)), y + h * (1 - cos(t * quarter))]);
  if (type === 'cavetto') return curve(16, (t) => [half + mix(to, from, cos(t * quarter)), y + h * sin(t * quarter)]);
  return [[half + from, y], [half + to, y + h]];
}
