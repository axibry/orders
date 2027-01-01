// Half an arch, from the middle of its leg to its point: what niches and the openings in front of them are made of.
import { evenly } from './flat.ts';
import { clamp, mix } from './math.ts';

const { PI, cos, max, min, sqrt } = Math;

/** Up to `springs` it is upright, and then it curves as compasses draw it. Places along it count from the middle of its leg (0) to its point (1). */
export interface Half {
  /** Where its edge stands before it curves. */
  pier: number;
  foot: number;
  springs: number;
  point: number;
  /** Its height at some place. */
  at(v: number): number;
  /** The place that it has reached at some height. */
  by(y: number): number;
}

/** The outline of arches: `tip` is how pointed (0) or round (1) they are, and `spring` how much of them is upright at least. */
export interface Outline { pier: number; spring: number; tip: number }

/** Half an arch over a distance. It is as high as compasses draw it, or lower if there is no room for that. What height is left over makes its leg longer. */
export function half({ pier, spring, tip }: Outline, long: number, foot: number, point: number): Half {
  const radius = 1 + 3 * (1 - tip); // in halves of the arch. In a round one, both sides have the same centre
  const slender = sqrt(2 * radius - 1);
  const high = min((1 - spring) * (point - foot), slender * (1 - pier) * long);
  const springs = point - high;
  return {
    pier, foot, springs, point,
    at: (v) => { const u = clamp((v - pier) / (1 - pier)); return springs + (high * sqrt(max(0, 2 * radius * u - u * u))) / slender; },
    by: (y) => mix(pier, 1, clamp(radius - sqrt(max(0, radius ** 2 - (slender * clamp((y - springs) / high)) ** 2)))),
  };
}

const steps = evenly(12).map((t) => 1 - cos((t * PI) / 2)); // closer together where it is steep

/** Places and heights along its curve, from where it springs to its point. */
export const curved = (arch: Half): [v: number, y: number][] => steps.map((u) => { const v = mix(arch.pier, 1, u); return [v, arch.at(v)]; });
