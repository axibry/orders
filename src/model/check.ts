// Does the capital hold together? Everything here is measured from the finished meshes, not taken from the solver,
// so a mistake in the solver shows up as a finding.
import { gaps, storeysOf, type Capital } from './assemble.ts';
import { skin, solidsOf } from './leaf.ts';
import { cuts, inspectMesh, merge, moved, turned, type Mesh, type Part, type Point } from './mesh.ts';
import { overhang, type LeafShape } from './shape.ts';

export interface Finding {
  /** error: broken. warning: builds, but will probably look wrong, or could not be carved. note: something was adjusted for you, or is unusual. */
  level: 'error' | 'warning' | 'note';
  code: string;
  /** The preset path to look at. */
  at: string;
  message: string;
}

/** What a ring asked for and what it got. */
export interface RingReport {
  ring: string;
  leaves: number;
  top: { asked: number; built: number };
  /** Furthest point past its limit. Below 0 is room to spare. */
  overReach: number;
  furthest: number;
  turnStart: { asked: number; built: number; delayedBy?: string };
  nested: number;
}

/** The same for the volutes. */
export interface VoluteReport {
  attach: string;
  radius: { asked: number; built: number };
  top: number;
  bottom: number;
  furthest: number;
}

/** What creatures there are, and how much room they take. */
export interface CreatureReport {
  kind: string;
  top: number;
  bottom: number;
  furthest: number;
}

/** The same for what falls from the abacus. */
export interface FallReport {
  kind: string;
  bottom: { asked: number; built: number };
  furthest: number;
}

export interface Report {
  title: string;
  parts: number;
  triangles: number;
  neck: { y: number; diameter: number };
  /** The flat top that carries the beam. */
  bearing: { y: number; width: number; depth: number };
  rings: RingReport[];
  volutes?: VoluteReport;
  creatures?: CreatureReport;
  falls?: FallReport;
  /** The same for each capital below the one on top, from there down. Lengths and heights count from its own neck. */
  below: Storey[];
  findings: Finding[];
}

type Storey = Pick<Report, 'rings' | 'volutes' | 'creatures' | 'falls'>;

const SLACK = 0.006;
const JOINT = 0.03; // how far from where two capitals touch they may run into each other
const ROOTS = 0.12; // the same for leaves, from the height at which they spring from a neck
const BREAKS = 16; // where the end of a leaf stands free, how many times as long as it is thick it may be at most. The acanthus drawn after Athens comes to ten
const f = (x: number) => x.toFixed(3);
type Find = (level: Finding['level'], code: string, at: string, message: string) => void;

export function check(capital: Capital): Report {
  const { preset, parts, neck, bearing } = capital;
  const findings: Finding[] = [];
  const storeys = storeysOf(capital).reverse();
  const [top, ...below] = storeys.map(({ at, capital }) => checkStorey(capital, (level, code, path, message) => findings.push({ level, code, at: at + path, message })));
  const find: Find = (level, code, at, message) => findings.push({ level, code, at, message });

  // Where one capital stands on another, they may touch, and run a little into each other. Beyond that joint they may not.
  storeys.slice(1).forEach((lower, i) => {
    const upper = storeys[i];
    const [above, under] = [upper, lower].map(({ at, capital }) => capital.parts.filter(({ name }) => !name.startsWith(`${at}on.`) && !name.startsWith(`${at}falls/`)));
    // What is carved or hangs on either of them, against all of the other.
    const isLoose = ({ source }: Part) => /^(on\.)*(rings|friezes|volutes|creatures|niches\.\d+\.|cube\.|abacus\.(flower|frieze|moldings\.\d+\.))/.test(source);
    const loose = (parts: Part[]) => parts.filter(isLoose);
    const whole = (parts: Part[]) => merge(parts.map(({ mesh }) => mesh));
    const joint = lower.capital.bearing.y;
    const points = [[above, under], [under, above]].flatMap(([one, other]) => (meet(whole(loose(one)), whole(other)) ? cuts(whole(loose(one)), whole(other)) : [])).filter(([, y]) => Math.abs(y - joint) > JOINT);
    if (points.length) find('error', 'storeys-collide', `${upper.at}size`, `what stands there runs into what it stands on ${where(points)}`);
    // A hanging bell is wide at the bottom, and a slab without one may lie on something narrower, like any abacus.
    const { hanging, bell, echinus, niches, cube, block } = upper.capital.preset;
    if (hanging || !(bell || echinus || niches.length || cube || block)) return;
    const [foot, room] = [reachAt(whole(above.filter((part) => !isLoose(part))), joint - JOINT, joint), reachAt(whole(under), joint, joint + JOINT)]; // the end of a bell may lie hidden in the bead above it
    if (foot > room + 0.1) find('warning', 'overhang', `${upper.at}size`, `its foot reaches out ${f(foot)}, but what it stands on only ${f(room)}`);
  });

  for (const { at, capital } of storeys) checkFalls(at, capital, find);

  // The beam lies on the flat top and runs from front to back. Nothing may stand in its way, but creatures may rise beside it.
  for (const { name, source, mesh } of parts) {
    const over = (source.includes('creatures') ? highestWithin(mesh, bearing.half - SLACK) : boxOf(mesh).high[1]) - bearing.y;
    if (over > SLACK) find('error', 'above-top', source, `${name} rises ${f(over)} above the flat top that carries the beam`);
  }

  // Turned copies share their indices with the original, so one of each kind is enough.
  const kinds = new Map(parts.map((part) => [part.mesh.indices, part]).reverse() as [Uint32Array, Part][]);
  for (const part of [...kinds.values()].reverse()) {
    const { openEdges, badVertices, volume } = inspectMesh(part.mesh);
    if (badVertices) find('error', 'bad-vertices', part.source, `${part.name} has ${badVertices} vertices that are not numbers`);
    if (openEdges) find('error', 'open-mesh', part.source, `${part.name} is not closed: ${openEdges} open edges`);
    if (!(volume > 0)) find('error', 'inside-out', part.source, `${part.name} faces inward (volume ${f(volume)})`);
  }

  const rank = { error: 0, warning: 1, note: 2 };
  return {
    title: preset.title,
    parts: parts.length,
    triangles: parts.reduce((n, p) => n + p.mesh.indices.length / 3, 0),
    neck,
    bearing: { y: bearing.y, width: bearing.half * 2, depth: bearing.deep * 2 },
    ...top,
    below,
    findings: findings.sort((a, b) => rank[a.level] - rank[b.level]),
  };
}

/** Check one capital on its own, as it was built: before it was wound, turned over or put on anything. */
function checkStorey(capital: Capital, find: Find): Storey {
  const { core, preset, bench: parts } = capital;

  const rings = capital.rings.map((built): RingReport => {
    const { ring, slots, fit, parts: leaves } = built;
    const at = `rings.${built.index}`;
    const slot = slots[0];
    /** Heights of leaves that hang count down from the top of the bell. */
    const height = (y: number) => (ring.hanging ? preset.bell!.height - y : y);
    let [top, furthest, overReach, stray] = [-Infinity, 0, -Infinity, 0];
    for (const part of leaves) {
      const p = part.mesh.positions;
      const { azimuth } = slots[part.group - leaves[0].group];
      for (let k = 0; k < p.length; k += 3) {
        const r = Math.hypot(p[k], p[k + 2]);
        const y = height(p[k + 1]);
        top = Math.max(top, y);
        furthest = Math.max(furthest, r);
        overReach = Math.max(overReach, r - slot.limit(y));
        const turn = Math.atan2(p[k], p[k + 2]) - azimuth;
        stray = Math.max(stray, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) - Math.PI / ring.count);
      }
    }
    if (!(Math.abs(top - slot.top) < SLACK) && !ring.vary) find('error', 'wrong-height', `${at}.rise`, `leaves stop at ${f(top)}, not at ${f(slot.top)}`);
    if (!ring.hanging && !(top <= core.soffit.y + SLACK)) find('error', 'through-abacus', `${at}.rise`, `leaves run ${f(top - core.soffit.y)} into the abacus`);
    if (!(overReach < SLACK)) find('error', 'past-reach', `${at}.turnStart`, `tips pass their reach by ${f(overReach)}; try a later turnStart or a tighter curl`);
    if (!(stray < 1e-3)) find('error', 'out-of-wedge', `${at}.share`, 'leaves spread into the space of their neighbours');
    if (fit.delayedBy) find('note', 'turn-delayed', `${at}.turnStart`, `turn starts at ${f(fit.shape.spine.turnStart)} instead of ${f(ring.turnStart)}, to ${fit.delayedBy === 'reach' ? 'keep the tip within its reach' : 'clear the ring in front'}`);
    checkStone(fit.shape, at, find, core.hem && { y: core.hem.y, reach: Math.min(...slots.map(({ azimuth }) => core.hem!.edge(azimuth))) });
    const { turn } = fit.shape.spine;
    if (turn < ring.turn - 1) find('note', 'turn-limited', `${at}.turn`, `the tip turns ${turn.toFixed(0)} degrees, not ${ring.turn}: a leaf this thick cannot curl tighter in the length left after turnStart`);
    return {
      ring: at,
      leaves: ring.count,
      top: { asked: slot.top, built: top },
      overReach,
      furthest,
      turnStart: { asked: ring.turnStart, built: fit.shape.spine.turnStart, delayedBy: fit.delayedBy },
      nested: built.nested,
    };
  });

  // The feet of leaves go down behind the bead, where nobody sees them. Without a bead, they are cut off level, and lie on what they stand on.
  const bead = parts.filter(({ name }) => name.startsWith('bead')).map(({ mesh }) => mesh);
  const cover = bead.length ? boxOf(merge(bead)).high[0] : Infinity;

  // Leaves that vary only hold back from the common shape, so comparing the common shapes covers them too.
  for (const [behind, front] of pairs(capital.rings)) {
    const { hanging } = behind.ring;
    if (hanging !== front.ring.hanging) {
      // They come from both ends of the bell, and may meet, but no more than that.
      const [one, other] = [behind, front].map(({ parts }) => merge(parts.map(({ mesh }) => mesh)));
      const points = meet(one, other) ? cuts(one, other) : [];
      if (points.length) find('error', 'rings-collide', `rings.${front.index}.rise`, `rings.${front.index} hangs down into rings.${behind.index} ${where(points)}; lower the rise of either ring`);
      continue;
    }
    const buried = ([x, y, z]: Point) => y < 0.005 && Math.hypot(x, z) < (hanging ? Infinity : cover);
    const [leaf, face] = [merge(solidsOf(behind.fit).map(({ mesh }) => mesh)), skin(front.fit.shape)];
    const points = gaps(behind.slots, front.slots).flatMap((gap) => cuts(leaf, turned(face, gap))).filter((point) => !buried(point));
    if (points.length) find('error', 'rings-collide', `rings.${front.index}.standoff`, `rings.${behind.index} pokes through rings.${front.index} ${where(points)}; raise this standoff, or change the rise of either ring`);
  }

  // Leaves may hide a frieze, but not half of it.
  preset.friezes.forEach((_, i) => {
    const source = `friezes.${i}`;
    const frieze = merge(parts.filter((part) => part.source === source).map(({ mesh }) => mesh));
    const others = merge(parts.filter((part) => /^(rings|volutes)/.test(part.source)).map(({ mesh }) => mesh));
    const points = others.indices.length && meet(others, frieze) ? cuts(others, frieze) : [];
    if (points.length) find('error', 'frieze-collides', `${source}.from`, `leaves or volutes run through it ${where(points)}; raise this, or lower the leaves`);
  });

  if (preset.bell?.wind && preset.volutes?.attach === 'stalks') find('note', 'not-wound', 'bell.wind', 'nothing winds round this bell, because its stalks go straight up to the corners of the abacus');

  const volutes = checkVolutes(capital, find);
  const creatures = checkCreatures(capital, find);

  // Stalks reach the abacus instead of the leaves, and leaves that hang start from it.
  const short = core.soffit.y - Math.max(...rings.map((r) => r.top.built), volutes?.attach === 'stalks' ? volutes.top : -Infinity);
  if (rings.length && !preset.rings.some(({ hanging }) => hanging) && short > 0.15 * core.soffit.y) find('note', 'short-of-abacus', `rings.${capital.rings[0].index}.rise`, `the tallest leaves stop ${f(short)} below the ${preset.abacus ? 'abacus' : 'top of the bell'}`);
  const lip = core.bell(core.soffit.y);
  if (preset.bell && preset.abacus && !preset.block && lip > core.soffit.half) find('note', 'bell-wider-than-abacus', 'abacus.half', `the bell (${f(lip)}) is wider than the underside of the abacus (${f(core.soffit.half)})`);

  const petals = parts.filter(({ name }) => name.startsWith('abacus/flower-0/petal'));
  if (preset.abacus?.flower && petals.length) {
    const { low, high } = boxOf(merge(petals.map(({ mesh }) => mesh)));
    const [asked, built] = [preset.abacus.flower.size, (high[1] - low[1]) / 2];
    if (built < asked - SLACK) find('note', 'flower-shrunk', 'abacus.flower.size', `the flowers have a radius of ${f(built)} instead of ${f(asked)}, because the abacus is too low for more`);
  }

  if (preset.abacus?.plan === 'concave' && !preset.abacus.cut) {
    const [x, , z] = furthestOf(merge(parts.filter(({ source }) => source.startsWith('abacus.moldings')).map(({ mesh }) => mesh)));
    const wide = Math.SQRT2 * Math.abs(Math.abs(x) - Math.abs(z)); // a point would lie on the diagonal
    if (wide > SLACK) find('note', 'corners-cut', 'abacus.curve', `the corners of the abacus are cut off, ${f(wide)} wide at the most, because sides that curve in so far do not meet in a point`);
  }

  const falls = parts.filter(({ source }) => source === 'abacus.falls').map(({ mesh }) => mesh);
  if (!falls.length) return { rings: rings.sort((a, b) => a.ring.localeCompare(b.ring)), volutes, creatures };
  const [asked, built] = [core.hem!.y - preset.abacus!.falls!.drop, boxOf(merge(falls)).low[1]];
  const varied = preset.abacus!.falls!.kind === 'leaves' && preset.abacus!.falls!.vary > 0;
  if (Math.abs(built - asked) > SLACK && !varied) find('error', 'wrong-height', 'abacus.falls.drop', `they fall down to ${f(built)}, not to ${f(asked)}`);
  if (capital.falls!.leaf) checkStone(capital.falls!.leaf.fit.shape, 'abacus.falls', find);
  const [x, , z] = furthestOf(merge(falls));
  return { rings: rings.sort((a, b) => a.ring.localeCompare(b.ring)), volutes, creatures, falls: { kind: preset.abacus!.falls!.kind, bottom: { asked, built }, furthest: Math.hypot(x, z) } };
}

/** How far a mesh reaches between two heights, to the sides or to the front, whichever is less. */
function reachAt({ positions }: Mesh, low: number, high: number) {
  let [side, front] = [0, 0];
  for (let i = 0; i < positions.length; i += 3) {
    if (positions[i + 1] < low - 1e-4 || positions[i + 1] > high + 1e-4) continue;
    side = Math.max(side, Math.abs(positions[i]));
    front = Math.max(front, Math.abs(positions[i + 2]));
  }
  return Math.min(side, front);
}

/** Could anybody carve these leaves without breaking them? Where they lie close under the abacus, they are of one stone with it. */
function checkStone(shape: LeafShape, at: string, find: Find, roof?: { y: number; reach: number }) {
  const { long, thick } = overhang(shape, ([r, y]) => !!roof && r < roof.reach && y > roof.y - 0.03);
  if (long > 0.1 && long > BREAKS * thick) find('warning', 'too-thin', `${at}.thick`, `the ends of the leaves stand free over ${f(long)}, ${(long / thick).toFixed(0)} times as far as they are thick, and stone breaks at that; raise this, or start the turn later`);
}

/** What falls from an abacus is of one stone with what it lies on, so its back may run into that. But its face may not. */
function checkFalls(at: string, { falls, parts, core, preset, move }: Capital, find: Find) {
  if (!falls) return;
  const isOwn = ({ name }: Part) => name.startsWith(`${at}falls/`);
  let face: Mesh;
  if (falls.leaf) {
    const outside = moved(skin(falls.leaf.fit.shape), { over: true, size: 1, up: core.hem!.y });
    const placed = move ? moved(outside, { ...move, wind: undefined }) : outside;
    face = merge(falls.leaf.azimuths.map((azimuth) => turned(placed, azimuth)));
  } else {
    // Scrolls come in pairs, posts one by one, and what lies between two scrolls has the number of its side. All face the four sides in turn.
    const sideOf = (name: string) => { const [, kind, i] = /(scroll|side|post)-(\d)/.exec(name)!; return kind === 'scroll' ? Math.ceil(Number(i) / 2) : Number(i); };
    face = merge(parts.filter(isOwn).map(({ name, mesh }) => facing(mesh, (sideOf(name) * Math.PI) / 2)));
  }
  const others = parts.filter((part) => !isOwn(part) && !part.source.startsWith(`${at}abacus.`)).map(({ mesh }) => mesh);
  // Posts stand on what is below, and the leaves that curl in at the corners spring from it.
  const { size, up } = move ?? { size: 1, up: 0 };
  const asked = preset.abacus!.falls!;
  const ends = boxOf(face).low[1];
  const joined = (y: number) => {
    if (asked.kind === 'posts') return y < ends + JOINT;
    return asked.kind === 'scrolls' && Math.abs(y - up - size * (core.hem!.y - Math.min(asked.rise, asked.drop / 2))) < size * ROOTS;
  };
  const points = others.length ? cuts(face, merge(others)).filter(([, y]) => !joined(y)) : [];
  if (points.length) find('error', 'falls-collide', `${at}abacus.falls.drop`, `what is below comes through their faces ${where(points)}; lower this or abacus.falls.inset, or make what is below narrower`);
}

/**
 * The part of a mesh that looks in a direction. Triangles are judged by their own planes, because where a corner is cut to a mitre some
 * have no area, and spoil the normals of their neighbours. The mitre itself is at 45 degrees and lies within the stone, so it does not count.
 */
function facing(mesh: Mesh, azimuth: number): Mesh {
  const { positions: p, indices } = mesh;
  const [x, z] = [Math.sin(azimuth), Math.cos(azimuth)];
  const kept: number[] = [];
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [3 * indices[t], 3 * indices[t + 1], 3 * indices[t + 2]];
    const [[ux, uy, uz], [vx, vy, vz]] = [b, c].map((k) => [p[k] - p[a], p[k + 1] - p[a + 1], p[k + 2] - p[a + 2]]);
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const twice = Math.hypot(nx, ny, nz);
    if (twice > 1e-9 && nx * x + nz * z > 0.72 * twice) kept.push(indices[t], indices[t + 1], indices[t + 2]);
  }
  return { ...mesh, indices: Uint32Array.from(kept) };
}

/** Do the volutes have room, between each other, the leaves, the bell and the abacus? */
function checkVolutes({ core, preset, bench: parts, rings }: Capital, find: Find): VoluteReport | undefined {
  const { volutes } = preset;
  if (!volutes || !core.volute) return undefined;
  const onStalks = volutes.attach === 'stalks';

  // A scroll is a band with its raised edges and its eye. Bolsters are the rolls behind it.
  const scrolls = new Map<string, Part[]>();
  for (const part of parts) {
    const [, scroll] = /^(volutes\/.*)\/(channel|eye|edge-\d)$/.exec(part.name) ?? [];
    if (scroll) (scrolls.get(scroll) ?? scrolls.set(scroll, []).get(scroll)!).push(part);
  }
  const solids = [...scrolls].map(([name, own]) => ({ name, mesh: merge(own.map(({ mesh }) => mesh)) }));
  const boxes = solids.map(({ mesh }) => boxOf(mesh));
  const [top, bottom] = [Math.max(...boxes.map(({ high }) => high[1])), Math.min(...boxes.map(({ low }) => low[1]))];

  const [asked, built] = [volutes.radius, core.volute.look.radius];
  if (built < asked - SLACK) find('note', 'volutes-shrunk', 'volutes.radius', `the volutes have a radius of ${f(built)} instead of ${f(asked)}, because there is no room for more`);
  if (volutes.attach === 'apart') {
    const { mesh } = parts.find(({ name }) => name === 'block')!;
    const [{ positions: p }, { low }, { half }] = [mesh, boxOf(mesh), preset.block!];
    let foot = 0;
    for (let k = 0; k < p.length; k += 3) if (p[k + 1] < low[1] + 1e-4) foot = Math.max(foot, p[k] + volutes.edge * built); // the raised edge lies beside it
    const is = `the foot between the volutes has a half width of ${f(foot)} instead of ${f(half)}`;
    if (foot < half - SLACK) find('note', 'foot-narrowed', 'block.half', `${is}, because there is no room for more`);
    if (foot > half + SLACK) find('note', 'foot-widened', 'block.half', `${is}, because its sides have too little height to lean out so far to the volutes`);
  }
  if (volutes.attach === 'stalks' && volutes.helix) {
    // Both kinds are laid out as seen from the front, so there the eyes of two on the same stalk compare them.
    const [helix, other] = ['helix', 'volute'].map((kind) => boxOf(parts.find(({ name }) => name === `volutes/stalk-0/${kind}/eye`)!.mesh)).map(({ low, high }) => high[0] - low[0]);
    if (helix / other < volutes.helix - 0.01) find('note', 'helix-shrunk', 'volutes.helix', `the helices are ${f(helix / other)} times as large as the other volutes instead of ${f(volutes.helix)}, because there is no room for more between their stalks`);
  }

  const stalk = (name: string) => /stalk-\d/.exec(name)?.[0]; // two that spring from the same one are allowed to cross there
  const [first, ...others] = pairs(solids).filter(([a, b]) => !(onStalks && stalk(a.name) === stalk(b.name)) && meet(a.mesh, b.mesh));
  if (first) find('error', 'volutes-collide', 'volutes.radius', `${first[0].name} runs through ${first[1].name}${others.length ? `, and ${others.length} more pairs collide` : ''}`);
  const under = Math.min(core.bearing.y, ...parts.filter(({ source }) => source.startsWith('abacus.moldings') || (onStalks && source === 'echinus')).map(({ mesh }) => boxOf(mesh).low[1]));
  if (top > under + SLACK) find('error', 'through-abacus', 'volutes', `the volutes run ${f(top - under)} into the abacus`);

  const rolls = parts.filter(({ name }) => /^volutes\/bolster-\w+$/.test(name));
  const wound = merge([...solids, ...rolls].map(({ mesh }) => mesh));
  for (const { index, parts: leaves } of rings) {
    const near = leaves.filter(({ mesh }) => boxOf(mesh).high[1] > boxOf(wound).low[1]);
    const points = near.length ? cuts(merge(near.map(({ mesh }) => mesh)), wound) : [];
    if (!points.length) continue;
    // Volutes on a block keep clear of the leaves. Those on stalks cannot, if the leaves are as tall as they are.
    if (onStalks) find('warning', 'volutes-in-leaves', `rings.${index}.rise`, `its leaves run through the volutes ${where(points)}; lower them, or raise volutes.rise`);
    else find('error', 'volutes-in-leaves', 'volutes.radius', `the volutes run through rings.${index} ${where(points)}`);
  }

  if (!onStalks) {
    // What the block stands on may bulge out in front of it, but not through a volute. So look back from its points, as far as the
    // floor of the channels: no volute should be there. Where the block rests on it, they touch.
    const front = merge(solids.filter(({ name }) => name.startsWith('volutes/front')).map(({ mesh }) => mesh));
    const [foot, bottom] = [parts.find(({ name }) => name === 'block')!.mesh, front].map((mesh) => boxOf(mesh).low[1]);
    let floor = Infinity;
    for (let k = 2; k < front.normals.length; k += 3) if (front.normals[k] > 0.5) floor = Math.min(floor, front.positions[k]);
    const bulge: Point[] = [];
    for (const { source, mesh: { positions: p } } of parts) {
      if (/^(echinus|bead|bell)/.test(source)) for (let k = 0; k < p.length; k += 3) if (p[k + 2] > floor && p[k + 1] > bottom && Math.abs(p[k + 1] - foot) > SLACK) bulge.push([p[k], p[k + 1], p[k + 2]]);
    }
    const points = bulge.length ? cuts(slivers(bulge, ([x, y]) => [x, y, floor - 0.01]), front) : [];
    if (points.length) find('error', 'volutes-pierced', 'block.deep', `what lies under the block comes through the volutes ${where(points)}; raise this, or lower volutes.radius`);
  }

  if (onStalks) {
    // They come in copies, turned and mirrored, so it is enough to look at a few of them.
    for (const { name, mesh: { positions: p, normals: n } } of solids.filter(({ name }) => stalk(name) === 'stalk-0')) {
      const hidden: Point[] = []; // points that face the viewer, but lie in the bell
      for (let k = 0; k < p.length; k += 3) if (n[k + 2] > 0.3 && Math.hypot(p[k], p[k + 2]) < core.bell(p[k + 1]) - SLACK) hidden.push([p[k], p[k + 1], p[k + 2]]);
      if (hidden.length > 0.02 * (p.length / 3)) find('error', 'volutes-in-bell', 'bell.flare', `${name} disappears in the bell ${where(hidden)}`);
    }
    // Look up from the point that is furthest out. There should be an abacus. Those of two stalks meet both the front and the side of it.
    const abacus = parts.filter(({ source }) => source.startsWith('abacus.moldings'));
    const cover = merge(abacus.map(({ mesh }) => mesh));
    const bare = abacus.length && solids.slice(0, 4).find(({ mesh }) => { const [x, y, z] = furthestOf(mesh); return !cuts(slivers([[x * 0.99, y, z * 0.99]], ([x, , z]) => [x, 99, z]), cover).length; });
    if (bare) find('warning', 'volutes-past-abacus', 'volutes.reach', `${bare.name} sticks out from under the abacus; lower this reach, or raise abacus.half`);
  }
  const furthest = Math.max(...solids.slice(0, 2).map(({ mesh }) => { const [x, , z] = furthestOf(mesh); return Math.hypot(x, z); }));
  return { attach: volutes.attach, radius: { asked, built }, top, bottom, furthest };
}

/** Do creatures leave room for each other, for the abacus and for their own limbs? */
function checkCreatures({ preset, bench: parts }: Capital, find: Find): CreatureReport | undefined {
  if (!preset.creatures) return undefined;
  const all = parts.filter(({ source }) => source.startsWith('creatures'));
  const whole = merge(all.map(({ mesh }) => mesh));
  const { low, high } = boxOf(whole);

  // One is the mirror image of the other, so it is enough to look at the right one.
  const right = (what: RegExp) => merge(all.filter(({ name }) => name.startsWith('creatures/right/') && what.test(name)).map(({ mesh }) => mesh));
  const [face, below] = [right(/\/(head|jaw)$/), right(/\/front\/(leg|hoof)$|\/collar$/)];
  const points = meet(face, below) ? cuts(face, below) : [];
  if (points.length) find('error', 'creature-collides', 'creatures.tuck', `the head runs into the collar or the legs ${where(points)}; raise creatures.rise, or lower this`);

  // An abacus lies in the saddle. Above its foot, nothing may touch it.
  const abacus = merge(parts.filter(({ source }) => source.startsWith('abacus.moldings')).map(({ mesh }) => mesh));
  const foot = boxOf(abacus).low[1];
  const crowded = preset.abacus ? cuts(abacus, whole).filter(([, y]) => y > foot + SLACK) : [];
  if (crowded.length) find('error', 'creatures-in-abacus', 'abacus.half', `the abacus runs into the creatures ${where(crowded)}; make it narrower than the saddle between them, or raise block.half`);

  const [x, , z] = furthestOf(whole);
  return { kind: preset.creatures.kind, top: high[1], bottom: low[1], furthest: Math.hypot(x, z) };
}

const where = (points: Point[]) => {
  const [low, high] = points.reduce(([low, high], [, y]) => [Math.min(low, y), Math.max(high, y)], [Infinity, -Infinity]);
  return `at heights ${f(low)} to ${f(high)}`;
};

/** Does one solid cut through another? They may touch. */
function meet(a: Mesh, b: Mesh) {
  const [p, q] = [boxOf(a), boxOf(b)];
  return p.low.every((low, k) => low < q.high[k] - SLACK && q.low[k] < p.high[k] - SLACK) && cuts(a, b).length > 0;
}

/** The highest point of a mesh that is less than so far to the left or right of the axis. */
function highestWithin({ positions: p }: Mesh, half: number) {
  let highest = -Infinity;
  for (let k = 0; k < p.length; k += 3) if (Math.abs(p[k]) < half) highest = Math.max(highest, p[k + 1]);
  return highest;
}

/** The point of a mesh that is furthest from the axis. */
function furthestOf({ positions: p }: Mesh): Point {
  let far = 0;
  for (let k = 0; k < p.length; k += 3) if (p[k] ** 2 + p[k + 2] ** 2 > p[far] ** 2 + p[far + 2] ** 2) far = k;
  return [p[far], p[far + 1], p[far + 2]];
}

/** Thin triangles from some points to others, to ask what is between them. */
const slivers = (points: Point[], to: (point: Point) => Point) =>
  ({
    positions: Float32Array.from(points.flatMap((point) => { const [x, y, z] = to(point); return [...point, x, y, z, x + 1e-5, y, z + 1e-5]; })),
    indices: Uint32Array.from({ length: 3 * points.length }, (_, i) => i),
  }) as Mesh;

const boxes = new WeakMap<Mesh, { low: Point; high: Point }>();
/** The lowest and highest x, y and z of a mesh. */
function boxOf(mesh: Mesh) {
  const known = boxes.get(mesh);
  if (known) return known;
  const [low, high]: [Point, Point] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  const { positions } = mesh;
  for (let k = 0; k < positions.length; k++) {
    const q = k % 3;
    if (positions[k] < low[q]) low[q] = positions[k];
    if (positions[k] > high[q]) high[q] = positions[k];
  }
  const box = { low, high };
  boxes.set(mesh, box);
  return box;
}

const pairs = <T>(list: T[]) => list.flatMap((a, i) => list.slice(i + 1).map((b): [T, T] => [a, b]));
