export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 below a, 1 above b, eased in between. */
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Follows x while it is small, then levels off below `most`. Larger x always gives a larger result. */
export function levelOff(x: number, most: number) {
  if (x <= 0) return x;
  const q = (x / most) * (x / most);
  return x / Math.sqrt(Math.sqrt(1 + q * q)); // roots are much faster than `**`, and this runs for every vertex
}

/** Where a rising function reaches `goal`, between lo and hi. Uses false position: far fewer steps than halving on smooth functions. */
export function whereReaches(goal: number, lo: number, hi: number, f: (x: number) => number, tolerance = 1e-5) {
  let [below, above] = [f(lo) - goal, f(hi) - goal];
  if (below >= 0) return lo;
  for (let i = 0; i < 60 && above > 0; i++) {
    const x = (lo * above - hi * below) / (above - below);
    const off = f(x) - goal;
    if (Math.abs(off) < tolerance) return x;
    // Each time one end moves, weigh the other end less, or it would stay put and slow the search down.
    if (off > 0) [hi, above, below] = [x, off, below / 2];
    else [lo, below, above] = [x, off, above / 2];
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

/** Repeatable random numbers that belong to a name (FNV-1a). */
export const randomFor = (name: string) => random([...name].reduce((hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), 0x01000193), 0x811c9dc5));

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
