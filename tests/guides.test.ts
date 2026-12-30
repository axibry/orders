// The lines that shading follows on paper, for every leaf of every preset, seen from many sides.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { guideAlong, KNOTS, upright, type Guide } from '../src/ink/guides.ts';
import { build } from '../src/model/assemble.ts';
import type { Middle, Point } from '../src/model/mesh.ts';

const folder = new URL('../presets/', import.meta.url);
const names = readdirSync(folder).map((file) => file.slice(0, -5));

/** What turns a direction to the axes of a viewer who stands some degrees to the right and above. */
const viewer = (yaw: number, tilt: number) => {
  const [a, b] = [yaw, tilt].map((degrees) => (degrees * Math.PI) / 180);
  return ([x, y, z]: Point): Point => {
    const near = x * Math.sin(a) + z * Math.cos(a);
    return [x * Math.cos(a) - z * Math.sin(a), y * Math.cos(b) - near * Math.sin(b), y * Math.sin(b) + near * Math.cos(b)];
  };
};
const views = [0, 35, 90].flatMap((yaw) => [-60, -25, 0, 30].map((tilt) => [yaw, tilt] as const));

/** For each knot of a guide, how sharply it bends there, as one over its radius, and how far apart its lines are. */
function measure(guide: Guide) {
  const knots = Array.from({ length: KNOTS }, (_, k) => [...guide.subarray(4 * k, 4 * k + 4)]);
  return knots.map(([x, y, right, up], k) => {
    const [fromX, fromY, fromRight, fromUp] = knots[Math.max(0, k - 1)];
    const turn = Math.abs(Math.atan2(fromRight * up - fromUp * right, fromRight * right + fromUp * up));
    return { x, y, right, up, bend: turn && turn / Math.hypot(x - fromX, y - fromY), apart: 1 / Math.hypot(right, up) };
  });
}

/** Half the width of a leaf on paper, for each knot of its guide, measured across the lines where the leaf passes closest. */
function halfWidths(middle: Middle, azimuth: number, seen: (point: Point) => Point, knots: ReturnType<typeof measure>) {
  const turned = ([x, y, z]: Point): Point => [x * Math.cos(azimuth) + z * Math.sin(azimuth), y, z * Math.cos(azimuth) - x * Math.sin(azimuth)];
  const rows = middle.map(({ centre, edge }) => [centre, edge, [-edge[0], edge[1], edge[2]] as Point].map((point) => seen(turned(point))));
  return knots.map(({ x, y, right, up, apart }) => {
    const far = ([[cx, cy]]: Point[]) => Math.hypot(cx - x, cy - y);
    const nearest = rows.reduce((best, row) => (far(row) < far(best) ? row : best));
    const across = nearest.map(([px, py]) => (px * right + py * up) * apart);
    return (Math.max(...across) - Math.min(...across)) / 2;
  });
}

describe('shading lines on paper', () => {
  it('stand upright where nothing else is asked for', () => {
    for (const { right, bend, apart } of measure(upright())) expect([right, bend, apart]).toEqual([1, 0, 1]);
  });

  it.each(names)('never bend so far that they meet, on any leaf of %s that faces the viewer', (name) => {
    const { parts } = build(JSON.parse(readFileSync(new URL(`${name}.json`, folder), 'utf8')));
    const leaves = [...new Set(parts.flatMap(({ leaf }) => leaf ?? []))];
    const worst = { bend: 0, where: '', closest: 1, widest: 1 };
    for (const [i, { azimuth, middles }] of leaves.entries()) {
      for (const side of [1, -1] as const) {
        const middle = side > 0 ? middles.face : middles.back;
        for (const [yaw, tilt] of views) {
          if (Math.cos(azimuth - (yaw * Math.PI) / 180) < 0.5) continue; // seen from its edge, a leaf is a sliver
          const knots = measure(guideAlong(middle, azimuth, side, viewer(yaw, tilt)));
          const half = halfWidths(middle, azimuth, viewer(yaw, tilt), knots);
          const bend = Math.max(...knots.map((knot, k) => knot.bend * half[k]));
          expect(bend).not.toBeNaN();
          if (bend > worst.bend) Object.assign(worst, { bend, where: `leaf ${i}, side ${side}, yaw ${yaw}, tilt ${tilt}` });
          worst.closest = Math.min(worst.closest, ...knots.map(({ apart }) => apart));
          worst.widest = Math.max(worst.widest, ...knots.map(({ apart }) => apart));
        }
      }
    }
    // They would meet at 1, on the inner side of the bend.
    expect(worst.bend, worst.where).toBeLessThan(0.3);
    expect(worst.closest).toBeGreaterThan(0.35);
    expect(worst.widest).toBeLessThan(1.05);
  });
});
