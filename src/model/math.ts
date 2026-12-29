export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 below a, 1 above b, eased in between. */
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Follows x while it is small, then levels off below `most`. Larger x always gives a larger result. */
export const levelOff = (x: number, most: number) => (x > 0 ? x / (1 + (x / most) ** 4) ** 0.25 : x);

/** The point where `ok` flips from false to true. Assumes it flips once between lo and hi. */
export function firstOk(lo: number, hi: number, ok: (x: number) => boolean, steps = 22) {
  if (ok(lo)) return lo;
  for (let i = 0; i < steps; i++) {
    const middle = (lo + hi) / 2;
    if (ok(middle)) hi = middle;
    else lo = middle;
  }
  return hi;
}

/** Repeatable random numbers from 0 to 1. The same seed always gives the same sequence (mulberry32). */
export function random(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type RZ = [r: number, y: number];

/** Do two polylines cross? */
export function cross(a: RZ[], b: RZ[]) {
  const side = (p: RZ, q: RZ, s: RZ) => (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]);
  for (let i = 1; i < a.length; i++) {
    const [p, q] = [a[i - 1], a[i]];
    for (let j = 1; j < b.length; j++) {
      const [s, t] = [b[j - 1], b[j]];
      if (Math.max(p[0], q[0]) < Math.min(s[0], t[0]) || Math.max(s[0], t[0]) < Math.min(p[0], q[0])) continue;
      if (Math.max(p[1], q[1]) < Math.min(s[1], t[1]) || Math.max(s[1], t[1]) < Math.min(p[1], q[1])) continue;
      if (side(p, q, s) * side(p, q, t) < 0 && side(s, t, p) * side(s, t, q) < 0) return true;
    }
  }
  return false;
}
