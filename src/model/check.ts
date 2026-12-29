// Does the capital hold together? Everything here is measured from the finished meshes, not taken from the solver,
// so a mistake in the solver shows up as a finding.
import { gaps, type Capital } from './assemble.ts';
import { skin, solidsOf } from './leaf.ts';
import { cuts, inspectMesh, turned } from './mesh.ts';

export interface Finding {
  /** error: broken. warning: builds, but will probably look wrong. note: something was adjusted for you. */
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

export interface Report {
  title: string;
  parts: number;
  triangles: number;
  neck: { y: number; diameter: number };
  bearing: { y: number; width: number };
  rings: RingReport[];
  findings: Finding[];
}

const SLACK = 0.006;

/** `deep` also walks every kind of mesh to see that it is closed, which takes longer. */
export function check(capital: Capital, deep = true): Report {
  const { core, preset, parts } = capital;
  const findings: Finding[] = [];
  const find = (level: Finding['level'], code: string, at: string, message: string) => findings.push({ level, code, at, message });
  const f = (x: number) => x.toFixed(3);

  const rings = capital.rings.map((built): RingReport => {
    const { ring, slots, fit, parts: leaves } = built;
    const at = `rings.${built.index}`;
    const slot = slots[0];
    let [top, furthest, overReach, stray] = [-Infinity, 0, -Infinity, 0];
    for (const part of leaves) {
      const p = part.mesh.positions;
      const { azimuth } = slots[part.group - leaves[0].group];
      for (let k = 0; k < p.length; k += 3) {
        const r = Math.hypot(p[k], p[k + 2]);
        top = Math.max(top, p[k + 1]);
        furthest = Math.max(furthest, r);
        overReach = Math.max(overReach, r - slot.limit(p[k + 1]));
        const turn = Math.atan2(p[k], p[k + 2]) - azimuth;
        stray = Math.max(stray, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) - Math.PI / ring.count);
      }
    }
    if (!(Math.abs(top - slot.top) < SLACK) && !ring.vary) find('error', 'wrong-height', `${at}.rise`, `leaves stop at ${f(top)}, not at ${f(slot.top)}`);
    if (!(top <= core.soffit.y + SLACK)) find('error', 'through-abacus', `${at}.rise`, `leaves run ${f(top - core.soffit.y)} into the abacus`);
    if (!(overReach < SLACK)) find('error', 'past-reach', `${at}.turnStart`, `tips pass their reach by ${f(overReach)}; try a later turnStart or a tighter curl`);
    if (!(stray < 1e-3)) find('error', 'out-of-wedge', `${at}.share`, 'leaves spread into the space of their neighbours');
    if (fit.delayedBy) find('note', 'turn-delayed', `${at}.turnStart`, `turn starts at ${f(fit.shape.spine.turnStart)} instead of ${f(ring.turnStart)}, to ${fit.delayedBy === 'reach' ? 'keep the tip within its reach' : 'clear the ring in front'}`);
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

  // Leaves that vary only hold back from the common shape, so comparing the common shapes covers them too.
  for (const [behind, front] of pairs(capital.rings)) {
    const face = skin(front.fit.shape);
    const points = gaps(behind.slots, front.slots).flatMap((gap) => solidsOf(behind.fit).flatMap(({ mesh }) => cuts(mesh, turned(face, gap))));
    if (!points.length) continue;
    const heights = points.map(([, y]) => y);
    find('error', 'rings-collide', `rings.${front.index}.standoff`, `rings.${behind.index} pokes through rings.${front.index} at heights ${f(Math.min(...heights))} to ${f(Math.max(...heights))}; raise this standoff, or change the rise of either ring`);
  }

  const tallest = capital.rings[0];
  const short = core.soffit.y - Math.max(...rings.map((r) => r.top.built));
  if (short > 0.15 * preset.bell.height) find('warning', 'short-of-abacus', `rings.${tallest.index}.rise`, `the tallest leaves stop ${f(short)} below the abacus`);
  const lip = core.bell(preset.bell.height);
  if (lip > core.soffit.half) find('note', 'bell-wider-than-abacus', 'abacus.half', `the bell (${f(lip)}) is wider than the underside of the abacus (${f(core.soffit.half)})`);

  if (deep) {
    // Leaves of a ring are turned copies, so one of each kind is enough unless they vary.
    const kinds = capital.rings.flatMap(({ ring, parts: own }) => (ring.vary ? own : own.filter((p) => p.group === own[0].group)));
    for (const part of [...parts.slice(0, core.solids.length), ...kinds]) {
      const { openEdges, badVertices, volume } = inspectMesh(part.mesh);
      if (badVertices) find('error', 'bad-vertices', part.source, `${part.name} has ${badVertices} vertices that are not numbers`);
      if (openEdges) find('error', 'open-mesh', part.source, `${part.name} is not closed: ${openEdges} open edges`);
      if (!(volume > 0)) find('error', 'inside-out', part.source, `${part.name} faces inward (volume ${f(volume)})`);
    }
  }

  const rank = { error: 0, warning: 1, note: 2 };
  return {
    title: preset.title,
    parts: parts.length,
    triangles: parts.reduce((n, p) => n + p.mesh.indices.length / 3, 0),
    neck: core.neck,
    bearing: { y: core.bearing.y, width: core.bearing.half * 2 },
    rings: rings.sort((a, b) => a.ring.localeCompare(b.ring)),
    findings: findings.sort((a, b) => rank[a.level] - rank[b.level]),
  };
}

const pairs = <T>(list: T[]) => list.flatMap((a, i) => list.slice(i + 1).map((b): [T, T] => [a, b]));
