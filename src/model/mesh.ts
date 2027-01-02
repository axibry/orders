export type Point = [x: number, y: number, z: number];

export interface Mesh {
  positions: Float32Array;
  normals: Float32Array;
  /** Three numbers per vertex: how far across the strokes it lies, in neck radii; how far it is from the root of what grows there to the tip, from 0 to 1; and how the strokes are laid, an index in `lays`. */
  rulings: Float32Array;
  indices: Uint32Array;
}

/**
 * How strokes can be laid over a surface. The shaders know these by number. They keep their direction in light and shadow, and no others cross them.
 * - `own`: as the rulings say.
 * - `level`: as the rulings say, round a molding.
 * - `upright`: upright and evenly spaced on paper, however round the surface is.
 * - `face` and `back`: on paper too, along the middle of a leaf.
 * - `hollow`: like `face`, for a hollow with a border round it. The ink draws a line where it begins.
 * - `end` and `side`: like `upright` and `own`, for the edges of a leaf that is cut off square. The ink draws lines round them as well.
 * - `body`: like `own`, but lines draw no closer together than on other surfaces. Where a body gets narrower, some of them end instead.
 */
export const lays = ['own', 'level', 'upright', 'face', 'back', 'hollow', 'end', 'side', 'body'] as const;
export type Lay = (typeof lays)[number];

/**
 * The line down the middle of a leaf's face or back, from foot to tip, with the edges on both sides of it, as if the leaf faced the
 * viewer. `lean` is how far it leans out there, and `facing` how far it has wound round the axis, both in radians.
 */
export type Middle = { lean: number; facing: number; centre: Point; edges: [Point, Point] }[];

/** A closed solid. Parts overlap and are never fused: the ink finds its lines where the id changes. */
export interface Part {
  id: number;
  /** Shared by the leaflets of one lobe. A thing without lobes counts as one lobe. */
  lobe: number;
  /** Shared by parts that read as one thing, such as a leaf and its midrib. */
  group: number;
  /** What it is, such as `rings.1/leaf-07`. */
  name: string;
  /** The preset path that made it, so a mark on the page leads back to a setting. */
  source: string;
  mesh: Mesh;
  /** The leaf it belongs to, for lines that are laid along that. All parts of a leaf share this. */
  leaf?: { azimuth: number; middles: Middles };
  /** It lies behind ornament. The ink gives it an even tone at least, so that the ornament stands out. */
  ground?: boolean;
  /** It is broad and has no grooves that show its form, like the channel of a volute. It gets some tone as well, with lines that run along it. Leaves without lobes do anyway. */
  smooth?: boolean;
}

export type Middles = { face: Middle; back: Middle };

/** `Math.hypot` is many times slower, and this runs several times for every vertex. */
const lengthOf = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);

/**
 * A grid of points f(i, j), counted left to right and bottom to top as seen from outside.
 * Shading is smooth inside the patch and has a hard edge at its border. `wrap` joins the left border to the right one.
 * `rule` says how far across the strokes a point lies. Without it, they run along the grid from bottom to top. `grown` says how far each
 * row is from the root to the tip.
 */
export function patch(nu: number, nv: number, f: (i: number, j: number) => Point, o: { wrap?: boolean; flip?: boolean; lay?: Lay; rule?: (point: Point, i: number, j: number) => number; grown?: (j: number) => number } = {}): Mesh {
  const row = nu + 1;
  const positions = new Float32Array(row * (nv + 1) * 3);
  const normals = new Float32Array(positions.length);
  const indices = new Uint32Array(6 * nu * nv);
  let used = 0;
  for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k += 3) positions.set(f(i, j), k);

  const triangle = (a: number, b: number, c: number) => {
    const [p, q, r] = [3 * a, 3 * b, 3 * c];
    const ux = positions[q] - positions[p], uy = positions[q + 1] - positions[p + 1], uz = positions[q + 2] - positions[p + 2];
    const vx = positions[r] - positions[p], vy = positions[r + 1] - positions[p + 1], vz = positions[r + 2] - positions[p + 2];
    const wx = positions[r] - positions[q], wy = positions[r + 1] - positions[q + 1], wz = positions[r + 2] - positions[q + 2];
    // A leaf narrows to one point at its tip, so some triangles there have two corners in the same place.
    if ((!ux && !uy && !uz) || (!vx && !vy && !vz) || (!wx && !wy && !wz)) return;
    indices[used++] = a;
    indices[used++] = b;
    indices[used++] = c;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    add(p, nx, ny, nz);
    add(q, nx, ny, nz);
    add(r, nx, ny, nz);
  };
  const add = (at: number, x: number, y: number, z: number) => {
    normals[at] += x;
    normals[at + 1] += y;
    normals[at + 2] += z;
  };
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      if (o.flip) triangle(a, c, b), triangle(b, c, d);
      else triangle(a, b, c), triangle(b, d, c);
    }
  }
  if (o.wrap) {
    for (let j = 0; j <= nv; j++) {
      const [left, right] = [3 * j * row, 3 * (j * row + nu)];
      for (let q = 0; q < 3; q++) normals[left + q] = normals[right + q] = normals[left + q] + normals[right + q];
    }
  }
  for (let k = 0; k < normals.length; k += 3) {
    const length = lengthOf(normals[k], normals[k + 1], normals[k + 2]) || 1;
    for (let q = 0; q < 3; q++) normals[k + q] /= length;
  }

  const columns = o.rule || (o.lay && o.lay !== 'body') ? [] : widths(positions, nu, nv);
  const rulings = new Float32Array(positions.length);
  for (let j = 0, k = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++, k += 3) {
      const across = o.rule ? o.rule([positions[k], positions[k + 1], positions[k + 2]], i, j) : (columns[i] ?? 0);
      rulings.set([across, o.grown?.(j) ?? 0, lays.indexOf(o.lay ?? 'own')], k);
    }
  }
  return { positions, normals, rulings, indices: indices.slice(0, used) };
}

/** How far across a grid each of its columns lies, counted from the middle, so that both halves look the same. Columns are as far apart as where the grid is widest. */
function widths(positions: Float32Array, nu: number, nv: number) {
  const across = new Float64Array(nu + 1);
  for (let i = 1; i <= nu; i++) {
    let widest = 0;
    for (let j = 0; j <= nv; j++) {
      const p = 3 * (j * (nu + 1) + i);
      widest = Math.max(widest, lengthOf(positions[p] - positions[p - 3], positions[p + 1] - positions[p - 2], positions[p + 2] - positions[p - 1]));
    }
    across[i] = across[i - 1] + widest;
  }
  return Array.from(across, (x) => x - across[nu] / 2);
}

export function merge(meshes: Mesh[]): Mesh {
  const total = (pick: (m: Mesh) => ArrayLike<number>) => meshes.reduce((n, m) => n + pick(m).length, 0);
  const out: Mesh = {
    positions: new Float32Array(total((m) => m.positions)),
    normals: new Float32Array(total((m) => m.normals)),
    rulings: new Float32Array(total((m) => m.rulings)),
    indices: new Uint32Array(total((m) => m.indices)),
  };
  let vertex = 0;
  let index = 0;
  for (const m of meshes) {
    out.positions.set(m.positions, vertex * 3);
    out.normals.set(m.normals, vertex * 3);
    out.rulings.set(m.rulings, vertex * 3);
    for (let k = 0; k < m.indices.length; k++) out.indices[index++] = m.indices[k] + vertex;
    vertex += m.positions.length / 3;
  }
  return out;
}

/** Turn a mesh about the upright axis. Indices and rulings are shared with the original. */
export function turned(mesh: Mesh, angle: number): Mesh {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const spin = (from: Float32Array) => {
    const to = new Float32Array(from.length);
    for (let k = 0; k < from.length; k += 3) {
      to[k] = from[k] * c + from[k + 2] * s;
      to[k + 1] = from[k + 1];
      to[k + 2] = from[k + 2] * c - from[k] * s;
    }
    return to;
  };
  return { ...mesh, positions: spin(mesh.positions), normals: spin(mesh.normals) };
}

/** Where a finished thing goes: wound round the axis, then turned upside down, then larger or smaller, and so high up. */
export interface Move {
  /** By which angle it is turned at each height, in radians. It keeps its volume, and nothing in it meets anything new. */
  wind?: (y: number) => number;
  over: boolean;
  size: number;
  up: number;
}

/** Move a mesh. Indices are shared with the original, or with others that were turned over the same way. */
export function moved({ positions: p, normals: n, rulings, indices }: Mesh, { wind, over, size, up }: Move): Mesh {
  const [positions, normals] = [new Float32Array(p.length), new Float32Array(n.length)];
  const way = over ? -1 : 1;
  for (let k = 0; k < p.length; k += 3) {
    const [x, y, z, nx, ny, nz] = [p[k], p[k + 1], p[k + 2], n[k], n[k + 1], n[k + 2]];
    const angle = wind ? wind(y) : 0;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    positions[k] = size * (x * c + z * s);
    positions[k + 1] = up + way * size * y;
    positions[k + 2] = size * (z * c - x * s);
    // Winding shears a surface, so it no longer faces the way it would if it had only been turned.
    const sheared = wind ? ny - ((wind(y + 1e-3) - wind(y - 1e-3)) / 2e-3) * (z * nx - x * nz) : ny;
    const length = wind ? lengthOf(nx, sheared, nz) || 1 : 1;
    normals[k] = (nx * c + nz * s) / length;
    normals[k + 1] = (way * sheared) / length;
    normals[k + 2] = (nz * c - nx * s) / length;
  }
  return { positions, normals, rulings: size === 1 ? rulings : rulings.map((x, k) => (k % 3 ? x : x * size)), indices: over ? flipped(indices) : indices };
}

/** The same for a point. */
export function movedPoint([x, y, z]: Point, { wind, over, size, up }: Move): Point {
  const angle = wind ? wind(y) : 0;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [size * (x * c + z * s), up + (over ? -size : size) * y, size * (z * c - x * s)];
}

const turnedOver = new WeakMap<Uint32Array, Uint32Array>();
/** The same triangles with their corners the other way round, as in a mirror. Copies of one thing go on sharing theirs. */
function flipped(indices: Uint32Array) {
  const known = turnedOver.get(indices);
  if (known) return known;
  const back = indices.slice();
  for (let k = 0; k < back.length; k += 3) [back[k + 1], back[k + 2]] = [indices[k + 2], indices[k + 1]];
  turnedOver.set(indices, back);
  return back;
}

/** Its mirror image, left for right as the viewer sees it. Rulings are shared with the original. */
export function reflected({ positions, normals, rulings, indices }: Mesh): Mesh {
  const mirror = (from: Float32Array) => {
    const to = from.slice();
    for (let k = 0; k < to.length; k += 3) to[k] = -to[k];
    return to;
  };
  return { positions: mirror(positions), normals: mirror(normals), rulings, indices: flipped(indices) };
}

/** Is the mesh one watertight solid, facing outward? Vertices that share a position count as one. */
export function inspectMesh({ positions, normals, indices }: Mesh) {
  const weld = welded(positions);
  let badVertices = 0;
  for (let k = 0; k < positions.length; k += 3) {
    const sum = positions[k] + positions[k + 1] + positions[k + 2] + normals[k] + normals[k + 1] + normals[k + 2];
    if (!Number.isFinite(sum)) badVertices++;
  }
  // Every edge has to be walked once in each direction, by the two triangles that share it.
  const edges = new Map<number, number>();
  let volume = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]];
    for (const [p, q] of [[a, b], [b, c], [c, a]]) {
      const [from, to] = [weld[p], weld[q]];
      if (from === to) continue; // a sliver whose ends round to the same point leaves no hole
      const key = Math.min(from, to) * weld.length + Math.max(from, to);
      const count = (edges.get(key) ?? 0) + (from < to ? 1 : -1);
      if (count) edges.set(key, count);
      else edges.delete(key);
    }
    const [ax, ay, az] = [positions[3 * a], positions[3 * a + 1], positions[3 * a + 2]];
    const [bx, by, bz] = [positions[3 * b], positions[3 * b + 1], positions[3 * b + 2]];
    const [cx, cy, cz] = [positions[3 * c], positions[3 * c + 1], positions[3 * c + 2]];
    volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }
  return { openEdges: edges.size, badVertices, volume };
}

/** Where does one surface cut through another? Gives the points where an edge of either passes through a triangle of the other. */
export function cuts(a: Mesh, b: Mesh): Point[] {
  const [mine, theirs] = [boxesOf(a), boxesOf(b)];
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]]; // of b
  for (let k = 0; k < theirs.length; k++) {
    const q = k % 3;
    if (k % 6 < 3) low[q] = Math.min(low[q], theirs[k]);
    else high[q] = Math.max(high[q], theirs[k]);
  }
  // Sort the triangles of b into upright columns, so that each triangle of a is only compared with those near it.
  const CELL = 0.01;
  const [wide, tall] = [0, 1].map((q) => Math.max(0, Math.floor((high[q] - low[q]) / CELL) + 1));
  /** From which column and row to which a triangle reaches. */
  const span = new Int32Array(4);
  const cover = (boxes: Float32Array, t: number) => {
    span[0] = Math.max(0, Math.floor((boxes[6 * t] - low[0]) / CELL));
    span[1] = Math.min(wide - 1, Math.floor((boxes[6 * t + 3] - low[0]) / CELL));
    span[2] = Math.max(0, Math.floor((boxes[6 * t + 1] - low[1]) / CELL));
    span[3] = Math.min(tall - 1, Math.floor((boxes[6 * t + 4] - low[1]) / CELL));
  };
  const count = b.indices.length / 3;
  const ends = new Int32Array(wide * tall + 1); // where the triangles of each cell end in the list below
  for (let u = 0; u < count; u++) {
    cover(theirs, u);
    for (let x = span[0]; x <= span[1]; x++) for (let y = span[2]; y <= span[3]; y++) ends[x * tall + y]++;
  }
  for (let cell = 1; cell < ends.length; cell++) ends[cell] += ends[cell - 1];
  const starts = ends.slice();
  const inCell = new Int32Array(ends[ends.length - 1]);
  for (let u = 0; u < count; u++) {
    cover(theirs, u);
    for (let x = span[0]; x <= span[1]; x++) for (let y = span[2]; y <= span[3]; y++) inCell[--starts[x * tall + y]] = u;
  }

  const points: Point[] = [];
  const pierce = (from: Mesh, t: number, into: Mesh, u: number) => {
    for (let e = 0; e < 3; e++) {
      const point = pierced(from.positions, from.indices[3 * t + e], from.indices[3 * t + ((e + 1) % 3)], into.positions, into.indices, 3 * u);
      if (point) points.push(point);
    }
  };
  const seen = new Int32Array(count).fill(-1);
  for (let t = 0; t < a.indices.length / 3; t++) {
    const [x0, y0, z0, x1, y1, z1] = [mine[6 * t], mine[6 * t + 1], mine[6 * t + 2], mine[6 * t + 3], mine[6 * t + 4], mine[6 * t + 5]];
    if (x0 > high[0] || y0 > high[1] || z0 > high[2] || x1 < low[0] || y1 < low[1] || z1 < low[2]) continue;
    cover(mine, t);
    for (let x = span[0]; x <= span[1]; x++) {
      for (let y = span[2]; y <= span[3]; y++) {
        const cell = x * tall + y;
        for (let k = starts[cell]; k < ends[cell]; k++) {
          const u = inCell[k];
          if (seen[u] === t) continue;
          seen[u] = t;
          const at = 6 * u;
          if (x0 > theirs[at + 3] || y0 > theirs[at + 4] || z0 > theirs[at + 5] || x1 < theirs[at] || y1 < theirs[at + 1] || z1 < theirs[at + 2]) continue;
          pierce(a, t, b, u);
          pierce(b, u, a, t);
        }
      }
    }
  }
  return points;
}

/** Lowest and highest x, y and z of every triangle. */
function boxesOf({ positions, indices }: Mesh) {
  const box = new Float32Array(indices.length * 2);
  for (let t = 0; t < indices.length / 3; t++) {
    for (let q = 0; q < 3; q++) {
      const [x, y, z] = [positions[3 * indices[3 * t] + q], positions[3 * indices[3 * t + 1] + q], positions[3 * indices[3 * t + 2] + q]];
      box[6 * t + q] = Math.min(x, y, z);
      box[6 * t + 3 + q] = Math.max(x, y, z);
    }
  }
  return box;
}

/** The point where the segment from vertex i to vertex j passes through a triangle, if it does. */
function pierced(from: Float32Array, i: number, j: number, p: Float32Array, indices: Uint32Array, k: number): Point | undefined {
  const [ox, oy, oz] = [from[3 * i], from[3 * i + 1], from[3 * i + 2]];
  const [dx, dy, dz] = [from[3 * j] - ox, from[3 * j + 1] - oy, from[3 * j + 2] - oz];
  const [a, b, c] = [3 * indices[k], 3 * indices[k + 1], 3 * indices[k + 2]];
  const [ux, uy, uz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
  const [vx, vy, vz] = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
  const [hx, hy, hz] = [dy * vz - dz * vy, dz * vx - dx * vz, dx * vy - dy * vx];
  const det = ux * hx + uy * hy + uz * hz;
  if (Math.abs(det) < 1e-14) return undefined; // in line with the triangle
  const [sx, sy, sz] = [ox - p[a], oy - p[a + 1], oz - p[a + 2]];
  const u = (sx * hx + sy * hy + sz * hz) / det;
  if (u < 0 || u > 1) return undefined;
  const [qx, qy, qz] = [sy * uz - sz * uy, sz * ux - sx * uz, sx * uy - sy * ux];
  const v = (dx * qx + dy * qy + dz * qz) / det;
  if (v < 0 || u + v > 1) return undefined;
  const t = (vx * qx + vy * qy + vz * qz) / det;
  return t >= 0 && t <= 1 ? [ox + t * dx, oy + t * dy, oz + t * dz] : undefined;
}

/** For each vertex, the first vertex at exactly the same position. */
function welded(positions: Float32Array) {
  const count = positions.length / 3;
  const bits = new Int32Array(positions.map((x) => x + 0).buffer); // adding 0 turns -0 into 0
  const size = 2 ** Math.ceil(Math.log2(count * 2 + 1));
  const table = new Int32Array(size).fill(-1);
  const weld = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [bits[3 * i], bits[3 * i + 1], bits[3 * i + 2]];
    let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0;
    for (slot = (slot ^ (slot >>> 15)) & (size - 1); ; slot = (slot + 1) & (size - 1)) {
      const j = table[slot];
      if (j < 0) table[slot] = i;
      if (j < 0 || (bits[3 * j] === x && bits[3 * j + 1] === y && bits[3 * j + 2] === z)) {
        weld[i] = j < 0 ? i : j;
        break;
      }
    }
  }
  return weld;
}
