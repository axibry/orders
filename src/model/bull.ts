// The Persian double bull: the front halves of two bulls, back to back. The beam lies in the saddle between their heads.
//
// Its shapes are read off a capital of Persepolis in George Rawlinson, The Seven Great Monarchies of the Ancient Eastern World,
// vol. 5 (Persia), pl. 48, and how far things stand out off the finds at Susa in Jane Dieulafoy, A Suse: Journal des fouilles.
// The bull is laid out as it is seen from the side, facing right, in the neck radii of that capital, with its feet at 0.
import { bodyOf, type Body, type Section } from './body.ts';
import type { Solid } from './core.ts';
import { between, boss, cord, dome, evenly, lineThrough, solidOf, type Flat, type Piece, type Place } from './flat.ts';
import { curl, fringe, WIDE } from './hair.ts';
import { mix, smooth } from './math.ts';
import { merge, reflected, turned, type Lay, type Mesh } from './mesh.ts';
import type { Block, Creatures } from './preset.ts';

/** The saddle of that capital: its height, half its width, and half its depth from front to back. */
const [HEIGHT, HALF, DEPTH] = [1.67, 0.58, 0.86];
const NAPE: Flat = [2.3, 2.85]; // about which the head turns
const ROOT: Flat = [3.16, 2.79]; // from which the horn grows
const WHORL: Flat = [2.3, 2.62]; // round which that of a ram winds
const [LOWER, UPPER] = [6, 7]; // the sections of the trunk where its collar begins and ends
const COLLAR = 0.28; // how wide it is there
const BELLY = 0.47; // height of the panel between the hooves
const DEEP = 0.03; // how far things reach into what they lie on
const SHORTEST = 0.1; // locks of hair, or there would be hundreds
const { PI, cos, floor, max, min, round, sin, sqrt } = Math;

// Each table goes from one end of a body to the other. See `Section` for what the numbers mean.

const trunk: Section[] = [
  [[0, 1.75], [0, 0.36], 0.86, 0, 4],
  [[0.34, 1.75], [0.55, 0.36], 0.86, 0, 4],
  [[0.57, 1.75], [1.2, 0.26], 0.835, 0, 3.9],
  [[0.65, 1.77], [1.9, 0.1], 0.8, 0, 3.6],
  [[0.68, 1.79], [2.34, 0.4], 0.775, 0, 3.2],
  [[0.69, 1.81], [2.24, 0.85], 0.75, 0, 3],
  [[0.7, 1.83], [2.1, 1.25], 0.72, 0, 2.7],
  [[0.775, 2.07], [2.13, 1.56], 0.66, 0, 2.5],
  [[0.87, 2.32], [2.14, 1.9], 0.6, 0, 2.4],
  [[1.03, 2.58], [2.18, 2.2], 0.54, 0, 2.3],
  [[1.26, 2.83], [2.28, 2.42], 0.5],
  [[1.55, 3.01], [2.42, 2.55], 0.46],
  [[1.9, 3.12], [2.6, 2.6], 0.42],
  [[2.2, 3.15], [2.72, 2.66], 0.36],
  [[2.5, 3.13], [2.8, 2.72], 0.26],
];
/** How far each of these sections follows when the head moves. */
const follows = [0, 0, 0, 0, 0, 0, 0, 0, 0.2, 0.4, 0.6, 0.8, 0.95, 1, 1];

const head: Section[] = [
  [[2.42, 3.17], [2.3, 2.98], 0.22, 0, 2.2, 0.45],
  [[2.86, 3.11], [2.37, 2.82], 0.37, 0, 2.4, 0.42],
  [[3.13, 2.88], [2.28, 2.6], 0.44, 0, 2.5, 0.4],
  [[3.235, 2.61], [2.2, 2.4], 0.465, 0, 2.6, 0.38],
  [[3.22, 2.4], [2.165, 2.2], 0.455, 0, 2.6, 0.38],
  [[3.13, 2.2], [2.18, 2.03], 0.42, 0, 2.6, 0.4],
  [[3.02, 2.02], [2.25, 1.88], 0.375, 0, 2.6, 0.42],
  [[2.92, 1.85], [2.33, 1.76], 0.34, 0, 2.6, 0.45],
  [[2.82, 1.68], [2.38, 1.64], 0.33, 0, 2.6],
  [[2.75, 1.54], [2.41, 1.53], 0.32, 0, 2.7],
  [[2.68, 1.42], [2.45, 1.42], 0.3, 0, 2.8],
];
const jaw: Section[] = [
  [[2.66, 2.06], [2.27, 2.02], 0.32, 0, 2.6],
  [[2.62, 1.88], [2.21, 1.86], 0.33, 0, 2.6],
  [[2.58, 1.74], [2.235, 1.73], 0.31, 0, 2.5],
  [[2.55, 1.6], [2.265, 1.6], 0.29, 0, 2.4],
  [[2.54, 1.46], [2.34, 1.46], 0.26, 0, 2.4],
];
const horn: Section[] = [
  [[2.8, 3], [2.98, 2.56], 0.17, 0.2],
  [[3.06, 2.965], [3.27, 2.6], 0.16, 0.32],
  [[3.34, 2.9], [3.48, 2.69], 0.11, 0.37],
  [[3.6, 2.94], [3.66, 2.85], 0.06, 0.38],
  [[3.75, 3.05], [3.77, 3.02], 0.02, 0.38],
];
const ear: Section[] = [
  [[2.84, 2.74], [2.86, 2.86], 0.1, 0.24],
  [[2.64, 2.7], [2.68, 2.93], 0.14, 0.42],
  [[2.4, 2.78], [2.44, 3.02], 0.1, 0.5],
  [[2.14, 2.88], [2.18, 3.1], 0.06, 0.55],
  [[1.88, 3.07], [1.87, 3.11], 0.03, 0.58],
];
/** From the elbow round the knee to the hoof. */
const leg: Section[] = [
  [[1.08, 1], [1.08, 0.84], 0.14, 0.62],
  [[1.16, 1.15], [1.16, 0.7], 0.23, 0.62],
  [[1.36, 1.26], [1.33, 0.61], 0.275, 0.62],
  [[1.62, 1.25], [1.6, 0.56], 0.29, 0.62],
  [[1.9, 1.14], [1.88, 0.54], 0.29, 0.62],
  [[2.15, 1.01], [2.1, 0.52], 0.285, 0.62],
  [[2.42, 0.93], [2.24, 0.48], 0.285, 0.62],
  [[2.62, 0.78], [2.29, 0.455], 0.285, 0.62],
  [[2.7, 0.58], [2.3, 0.43], 0.28, 0.62],
  [[2.62, 0.35], [2.28, 0.41], 0.27, 0.62],
  [[2.46, 0.13], [2.24, 0.4], 0.265, 0.62],
  [[2.26, 0], [2.14, 0.4], 0.26, 0.62],
  [[1.9, 0], [1.9, 0.42], 0.25, 0.62],
  [[1.5, 0], [1.5, 0.45], 0.24, 0.62],
  [[1.16, 0], [1.16, 0.42], 0.23, 0.62],
];
/** It goes a little into the ground, so that its sole is flat. */
const hoof: Section[] = [
  [[1.2, -0.02], [1.19, 0.41], 0.23, 0.62, 2.2],
  [[1.04, -0.02], [1.04, 0.48], 0.27, 0.62, 2.5],
  [[0.87, -0.02], [0.87, 0.51], 0.285, 0.62, 2.7],
  [[0.69, -0.02], [0.69, 0.46], 0.285, 0.62, 2.7],
  [[0.47, -0.02], [0.52, 0.25], 0.26, 0.62, 2.7],
];

/** A part of the bull, and what it looks like laid out flat. */
interface Thing extends Pick<Solid, 'name' | 'mesh' | 'ground' | 'smooth'> {
  /** The setting that made it, if that is not only the choice of the bull. */
  by?: keyof Creatures;
  flat?: Piece;
}

/** Two bulls in the place of a block that stands at the height `foot`. The solids read as one thing. */
export function doubleBull({ height, half, deep }: Block, look: Creatures, foot: number): { solids: Solid[]; sheet: Piece[]; top: { half: number; deep: number } } {
  // The block's height makes the bull larger or smaller. Its width moves the two apart, and its depth makes them thicker.
  const size = height / HEIGHT;
  const [wide, thicker] = [half / size, deep / size / DEPTH];
  /** Where a point of the bull is once the head has been raised and drawn in, for something that follows it so far. */
  const posed = (share: number) => {
    const angle = (-share * look.tuck * PI) / 180;
    return ([x, y]: Flat): Flat => {
      const [u, v] = [x - NAPE[0], y - NAPE[1]];
      return [wide - HALF + NAPE[0] + u * cos(angle) - v * sin(angle), NAPE[1] + u * sin(angle) + v * cos(angle) + share * (look.rise - 1) * (NAPE[1] - HEIGHT)];
    };
  };
  const [still, along] = [posed(0), posed(1)];
  // The trunk stretches between the two. If that is far, its first section is repeated on the way, because a smooth line through
  // points far apart would swing.
  const repeats = max(0, round(2 * (wide - HALF)));
  const middle = ([x, y]: Flat): Flat => (x < HALF && !repeats ? [(x * wide) / HALF, y] : still([x, y]));
  const put = (table: Section[], to: (point: Flat, i: number) => Flat) => table.map(([back, front, thick, out = 0, ...shape], i): Section => [to(back, i), to(front, i), thick * thicker, out * thicker, ...shape]);
  const moved = (piece: Piece, to: (point: Flat) => Flat): Piece => ({ ...piece, at: (a, t) => to(piece.at(a, t)) });

  const standing = { between: [0, () => Infinity] as [number, () => number] };
  const sections = put(trunk, (point, i) => (follows[i] ? posed(follows[i])(point) : middle(point)));
  const [[start, above], [, below], ...shape] = sections[0];
  const repeated = evenly(repeats).slice(0, repeats).map((s): Section => [[s * start, above], [s * start, below], ...shape]);
  const neck = bodyOf('trunk', [...repeated, ...sections], { round: [0, 0.03], between: [0, (x) => HEIGHT + 30 * max(0, x - wide - 0.05)], mirrored: true, rows: 88 + 4 * repeats, around: 64 });
  const marks = neck.marks.slice(repeats); // of the sections in its table
  const skull = bodyOf('head', put(head, along), { round: [0.1, 0.05], rows: 64, around: 56 });
  const chin = bodyOf('jaw', put(jaw, along), { round: [0.1, 0.2], rows: 28, around: 48 });
  const limb = bodyOf('leg', put(leg, still), { round: [0.1, 0], ...standing, rows: 120, around: 48 });
  const toes = bodyOf('hoof', put(hoof, still), { round: [0, 0.08], ...standing, rows: 28 });
  const lug = bodyOf('ear', put(ear, along), { round: [0.2, 0.2], rows: 28, around: 28 });

  const itself = (name: string, { mesh, outline }: Body, by?: Thing['by']): Thing => ({ name, mesh, flat: outline, by, smooth: true });
  const lay = (on: Place, pieces: Piece[], by?: Thing['by'], across = 4, how?: Lay): Thing[] => pieces.map((flat) => ({ name: flat.name, mesh: solidOf(flat, on, DEEP, across, how), flat, by }));
  const onHead = (pieces: Piece[], across?: number) => lay(skull.skin, pieces.map((piece) => moved(piece, along)), undefined, across);
  const knob = (name: string, on: Place, [x, y]: Flat, radius: number, high: number, by?: Thing['by']): Thing => ({
    name,
    by,
    mesh: boss([x, y], radius, high, on, DEEP),
    flat: { name, rows: evenly(24), at: (a, t) => [x - a * radius * sin(PI * t), y - radius * cos(PI * t)], relief: () => high },
  });

  /** A ball that is half sunk in. Its shading lines run from its lower end to its upper one. */
  const ball = (name: string, [x, y]: Flat, radius: number, high: number): Piece =>
    ({ name, rows: evenly(16), at: (a, t) => [x + a * radius * sin(PI * t), y - radius * cos(PI * t)], relief: (a, t) => high * dome(a) * sin(PI * t) });

  // The collar goes round the neck. Its edges are two sections of that, or lie as much closer together as it is narrow.
  const collar = (share: number) => mix(marks[LOWER], marks[UPPER], 0.5 + (share - 0.5) * (look.collar / COLLAR)); // from its lower edge (0) to its upper one (1)
  const [flat, corner] = [0.035, 0.012];
  const hem = (from: number, to: number) => {
    const bulge = evenly(6).map((k): [number, number] => [collar(mix(from, to, k)), flat + 0.025 * dome(2 * k - 1)]);
    return neck.girdle([bulge, [[collar(to), flat], [collar(from), flat]]]);
  };
  const band: Thing[] = !look.collar ? [] : [
    {
      name: 'collar',
      by: 'collar',
      mesh: neck.girdle([[[collar(0), -DEEP], [collar(0), flat - corner]], [[collar(0), flat - corner], [collar(0.03), flat], [collar(0.97), flat], [collar(1), flat - corner]], [[collar(1), flat - corner], [collar(1), -DEEP]], [[collar(1), -DEEP], [collar(0), -DEEP]]]),
      flat: { name: 'collar', rows: evenly(4), at: (a, t) => { const [p, q] = [neck.back, neck.front].map((line) => line.at(collar(t))); return [mix(p[0], q[0], (1 + a) / 2), mix(p[1], q[1], (1 + a) / 2)]; }, relief: () => flat },
    },
    { name: 'collar/hem-0', by: 'collar', mesh: hem(0, 0.14) },
    { name: 'collar/hem-1', by: 'collar', mesh: hem(0.86, 1) },
  ];
  const onCollar: Place = (x, y, height) => neck.skin(x, y, flat + height);
  const studs = !look.collar ? [] : Array.from({ length: look.studs }, (_, i) => {
    const [[x0, y0], [x1, y1]] = [neck.back.at(collar(0.5)), neck.front.at(collar(0.5))];
    const s = look.studs > 1 ? mix(0.1, 0.92, i / (look.studs - 1)) : 0.5;
    const at: Flat = [mix(x0, x1, s), mix(y0, y1, s)];
    const radius = min(0.3 * look.collar, 0.55 / look.studs);
    return [knob(`collar/stud-${i}`, onCollar, at, radius, 0.4 * radius, 'studs'), knob(`collar/stud-${i}/eye`, onCollar, at, 0.35 * radius, 0.7 * radius, 'studs')];
  }).flat();

  // Hair. On two small bulls far apart it is coarser, or there would be thousands of curls between them.
  const span = wide + 0.16; // up to behind the hooves
  const locks = max(look.locks, span / 40);
  const [mane, whiskers] = [look.mane, look.beard].map((long) => long && max(long, SHORTEST));
  // The same row of locks hangs along the edge of the saddle and, above the collar, down the neck. Toward the ear it gets shorter.
  const [x, y] = neck.back.at(collar(0));
  const straight = wide - 0.08; // up to where it begins to rise. Points far apart would let the line swing before that
  const saddle = lineThrough([...evenly(max(2, round(4 * straight))).map((s): Flat => [s * straight, 1.63]), still([0.62, 1.655]), [x - 0.02, y - 0.1], [x - 0.005, y - 0.045]]);
  // Another row hangs beside the jaw, down to the collar. Where the head reaches out beyond the neck, it stays at the front of that.
  const end = mix(collar(1), marks[UPPER + 1], 0.35);
  const jawline = lineThrough(([[2.38, 2.72], [2.28, 2.57], [2.22, 2.4], [2.18, 2.15], [2.185, 1.93]] as Flat[]).map(along).concat([neck.front.at(end)]));
  const cheek = lineThrough([
    ...evenly(16).map(jawline.at).filter(([x, y]) => neck.along(x, y) > end + 0.01).map(([x, y]) => neck.skin(x, y, 0).slice(0, 2) as Flat),
    neck.front.at(end),
  ]);
  const hair = !mane ? [] : [
    lay(neck.skin, fringe('fringe', saddle, 0, 1, locks, () => 0.94 * mane), 'mane', 6),
    lay(neck.skin, fringe('mane', neck.back, collar(1), 0.985, locks, (s) => mane * mix(1, 0.6, smooth(0.6, 0.9, s))), 'mane', 6),
  ];
  const beard = whiskers ? [lay(neck.skin, fringe('beard', cheek, 0, 1, locks, () => whiskers), 'beard', 6)] : [];

  // The belly between the hooves is a flat panel full of curls.
  const radius = 0.6 * locks;
  const panel: Piece = { name: 'belly', rows: evenly(2), at: (a, t) => [a * span, BELLY * t], relief: () => 0.01 };
  const face = neck.skin(0, BELLY, 0)[2];
  const onPanel: Place = (x, y, height) => [x, y, face + height];
  const [columns, lines] = [floor((2 * span) / (1.3 * radius)), floor(BELLY / (1.45 * radius))];
  const belly: Thing[] = [
    { name: 'belly', mesh: solidOf(panel, onPanel, face), flat: panel, ground: true },
    ...lay(onPanel, evenly(lines - 1).flatMap((_, j) => Array.from({ length: columns - (j % 2) }, (_, i) =>
      curl(`belly/curl-${j}-${i}`, [((2 * (i + 0.5 + (j % 2) / 2)) / columns - 1) * span - 0.12 * radius, (BELLY * (j + 0.55)) / lines], radius, PI, -1, 0.2))), 'locks'),
  ];
  // Another patch of curls hangs over the forehead between the horns, and ends in a point.
  const small = 0.55 * locks;
  const [brow, low] = [skull.marks[2], skull.marks[5]];
  const long = PI * 0.24; // roughly, on that stretch
  const rows = max(1, floor(long / (1.5 * small)));
  const forelock = Array.from({ length: rows }, (_, j) => {
    const count = max(1, round(((rows - j) / rows) ** 0.7 * 5));
    return Array.from({ length: count }, (_, i): Thing => ({
      name: `forelock/curl-${j}${String.fromCharCode(97 + i)}`,
      by: 'locks',
      mesh: solidOf(curl('curl', [(i - (count - 1) / 2) * WIDE * small, 0], small, PI, -1, 0.17), skull.spot(mix(brow, low, (j + 0.5) / rows), 0), DEEP, 4),
    }));
  }).flat();

  // A horn grows at its tip. A short one is smaller at its root too, like that of a calf.
  const grown = horn.map(([back, front, thick, ...shape], i): Section => {
    const share = i > 1 ? look.horns : min(1, sqrt(look.horns));
    const from = ([x, y]: Flat): Flat => [mix(ROOT[0], x, share), mix(ROOT[1], y, share)];
    return [from(back), from(front), thick * min(1, share), ...shape];
  });

  // That of a ram winds round where the ear would be, further and further away from the head, and has ridges.
  const wound = (): Thing[] => {
    const steps = max(4, round(9 * look.coil) + 3);
    const size = min(1.15, 0.4 + 0.6 * look.horns);
    const table = evenly(steps).map((s): Section => {
      const angle = mix(0.18 * PI, 0.36 * PI + 2 * PI * look.coil, s);
      const [far, wide] = [size * mix(0.5, max(0.14, 0.5 - 0.27 * look.coil), s), size * mix(0.17, 0.035, s)];
      const at = (r: number): Flat => [WHORL[0] + r * cos(angle), WHORL[1] + r * sin(angle)];
      return [at(far - wide), at(far + wide), size * mix(0.17, 0.05, s), mix(0.3, 0.52 + 0.1 * look.coil, smooth(0, 0.35, s)) + 0.12 * s];
    });
    const body = bodyOf('horn', put(table, along), { round: [0.02, 0.04], rows: 24 + round(40 * look.coil), around: 32 });
    const ridges = round(10 * look.coil * size + 3);
    const ridge = (t: number): [number, number][][] => { const half = 0.3 / ridges; return [evenly(4).map((k) => [t + half * (2 * k - 1), 0.016 * dome(2 * k - 1)]), [[t + half, 0], [t + half, -0.01], [t - half, -0.01], [t - half, 0]]]; };
    return [itself('horn', body), ...Array.from({ length: ridges }, (_, i): Thing => ({ name: `horn/ridge-${i}`, mesh: body.girdle(ridge(mix(0.2, 0.93, i / (ridges - 1)))) }))].map((thing) => ({ ...thing, by: 'coil' }));
  };

  const scaled = (place: Flat[]) => place.map(still);
  // The fold at the elbow. Toward the knee it sinks into the leg, so on the way there its shading lines turn into those of the leg.
  const [forearm] = lay(limb.skin, [between('leg/forearm',
    scaled([[1.5, 0.965], [1.62, 1.005], [1.85, 1], [2.1, 0.985], [2.35, 0.92], [2.5, 0.82]]),
    scaled([[1.5, 0.955], [1.62, 0.89], [1.78, 0.79], [1.93, 0.64], [2.05, 0.54], [2.24, 0.48]]),
    (a, t) => 0.045 * (0.4 + 0.6 * dome(a)) * (1 - smooth(0.6, 1, t)))], undefined, 12, 'body');
  const { positions, rulings } = forearm.mesh;
  const keel = limb.across(...still([2.1, 0.77])); // the line of the leg that runs on from the middle of the fold
  for (let k = 0; k < rulings.length; k += 3) {
    const [x, y] = [positions[k], positions[k + 1]];
    rulings[k] = mix(keel + rulings[k], limb.across(x, y), smooth(1.65, 2.15, x - (wide - HALF)));
  }

  /** What is on both sides of the bull, from back to front. The parts of one list are details of one thing. */
  const sides: Thing[][] = [
    ...hair,
    ...beard,
    belly,
    studs,
    [
      itself('leg', limb),
      { ...forearm, smooth: true },
      ...lay(limb.skin, [
        cord('leg/fold-0', scaled([[1.44, 0.3], [1.38, 0.16], [1.36, 0.02]]), 0.03),
        cord('leg/fold-1', scaled([[1.58, 0.29], [1.52, 0.16], [1.5, 0.02]]), 0.03),
        cord('leg/fold-2', scaled([[1.72, 0.28], [1.67, 0.15], [1.65, 0.02]]), 0.03),
      ]),
    ],
    [
      itself('hoof', toes),
      { name: 'hoof/crown', mesh: toes.girdle([evenly(6).map((k): [number, number] => [0.12 * k, 0.03 * dome(2 * k - 1)]), [[0.12, 0], [0.12, -DEEP], [0, -DEEP], [0, 0]]]) },
    ],
    onHead([
      cord('head/tear', [[2.99, 2.23], [2.86, 2.09], [2.66, 1.98], [2.46, 1.93], [2.24, 1.9]], 0.045, [0.3, 0]),
      curl('head/nostril', [2.6, 1.58], 0.075, PI / 2, -1),
    ]),
    [
      ...onHead([
        cord('eye/brow-1', [[2.56, 2.5], [2.73, 2.59], [2.91, 2.59], [3.05, 2.49], [3.11, 2.32]], 0.05),
        cord('eye/brow-0', [[2.59, 2.46], [2.74, 2.53], [2.89, 2.525], [3.005, 2.44], [3.06, 2.29]], 0.05),
      ]),
      ...onHead([between('eye/ball', [[2.62, 2.42], [2.74, 2.46], [2.86, 2.455], [2.96, 2.38], [3.01, 2.26]], [[2.62, 2.42], [2.72, 2.32], [2.83, 2.26], [2.93, 2.245], [3.01, 2.26]], (a, t) => 0.03 * dome(a) * dome(2 * t - 1))], 12),
      ...onHead([ball('eye/iris', [2.85, 2.37], 0.095, 0.07)], 12),
      ...onHead([
        cord('eye/lid-0', [[2.62, 2.42], [2.74, 2.46], [2.86, 2.455], [2.96, 2.38], [3.01, 2.26]], 0.05, [0.2, 0.2]),
        cord('eye/lid-1', [[2.62, 2.42], [2.72, 2.32], [2.83, 2.26], [2.93, 2.245], [3.01, 2.26]], 0.04, [0.2, 0.2]),
      ]),
    ],
    ...(look.horns && !look.coil ? [[itself('horn', bodyOf('horn', put(grown, along), { round: [0.15, 0.02], rows: 40 }), 'horns')]] : []),
    ...(look.horns && look.coil ? [wound()] : [[
      itself('ear', lug),
      ...lay(lug.skin, [moved(between('ear/hollow', [[2.6, 2.88], [2.42, 2.83], [2.16, 2.935], [1.94, 3.085]], [[2.6, 2.88], [2.42, 2.96], [2.16, 3.055], [1.94, 3.085]], () => 0.01), along)]).map((part) => ({ ...part, ground: true })),
    ]]),
  ];

  const finished = (mesh: Mesh): Mesh => ({
    ...mesh,
    positions: mesh.positions.map((x, k) => size * x + (k % 3 === 1 ? foot : 0)),
    rulings: mesh.rulings.map((x, k) => (k % 3 ? x : size * x)),
  });
  const behind = (mesh: Mesh) => reflected(turned(mesh, PI)); // on the side away from the viewer
  const solids: Solid[] = [{ name: 'creatures/trunk', source: 'creatures', lobe: 0, mesh: finished(merge([reflected(neck.mesh), neck.mesh])), smooth: true }];
  let lobe = 0;
  /** Things of one lobe, on both bulls. */
  const add = (things: Thing[], side = '') => {
    lobe += 2;
    for (const { name, by, mesh, ground, smooth } of things) {
      const right = finished(mesh);
      // The panel under the belly belongs to both.
      const both = name.startsWith('belly') ? [['', right] as const] : [['left/', reflected(right)] as const, ['right/', right] as const];
      both.forEach(([which, mesh], i) => solids.push({ name: `creatures/${which}${side}${name}`, source: by ? `creatures.${by}` : 'creatures', lobe: lobe - i, mesh, ground, smooth }));
    }
  };
  for (const things of sides) add(things.map((thing) => ({ ...thing, mesh: behind(thing.mesh) })), 'back/');
  if (band.length) add(band);
  add([itself('jaw', chin)]);
  add([itself('head', skull)]);
  add(forelock);
  for (const things of sides) add(things, 'front/');

  const larger = (piece: Piece): Piece => ({ ...moved(piece, ([x, y]) => [size * x, size * y]), relief: (a, t) => size * piece.relief(a, t) });
  const sheet = [neck.outline, chin.outline, skull.outline, ...[...band, ...sides.flat()].flatMap(({ flat }) => flat ?? [])].map(larger);
  return { solids, sheet, top: { half, deep: 0.78 * deep } }; // beyond that, its back begins to round off
}
