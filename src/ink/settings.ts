// How the ink looks on paper, and how the capital is looked at.
import { Mistake, readNumber, readNumbers, type Raw, type Table, type Values } from '../model/settings.ts';

// Lengths are in mm at print size, so a drawing looks the same at any resolution.

export const inkSettings = {
  neck: [60, 10, 200, 'diameter of the neck on paper: the larger the drawing, the finer its lines next to the capital'],
  outline: [0.16, 0.05, 1, 'line where the capital meets the paper'],
  edge: [0.14, 0.05, 1, 'line where one thing stands in front of another; thinner as the gap closes'],
  lobe: [0.09, 0.03, 0.5, 'line between two lobes of a leaf'],
  seam: [0.07, 0.03, 0.5, 'line along ribs, joints and creases, and between the leaflets of a lobe'],
  weight: [0.7, 0, 1, 'how much heavier lines get toward the lower right, away from the light'],
  white: [0.12, 0, 0.5, 'gap kept between lines that run side by side; they thin to make room for it'],
  finest: [0.04, 0.02, 0.3, 'thinnest line that still prints'],
  pitch: [0.42, 0.2, 2, 'distance between shading lines'],
  lightSide: [45, -90, 90, 'how far to the left of the viewer the light comes from, in degrees'],
  lightHeight: [35.3, 0, 90, 'how high the light stands, in degrees'],
  halftone: [0.42, 0, 1, 'share of the paper that shading covers where the light only grazes a surface'],
  ground: [0.36, 0, 1, 'the same, at least, on what lies behind, so that the ornament in front stands out'],
  shade: [0.86, 0, 1, 'the same on ornament in shadow'],
  darkest: [0.95, 0, 1, 'the same on everything else, in the deepest shadows'],
} as const satisfies Table;

export type InkSettings = Values<typeof inkSettings>;

export function readInk(raw: Raw = {}): InkSettings {
  const problems: string[] = [];
  const values = readNumbers('ink.', raw, inkSettings, problems);
  if (problems.length) throw new Mistake(problems.join('\n'));
  return values;
}

/** Size of a neck on a contact sheet, in mm on paper. Drawings side by side are smaller than one alone. */
export const SMALL = 36;

/** The coarsest and the finest page there can be, in dots per inch. */
export const DPI = [20, 4800] as const;

/** What to show. The order matters: the shader knows them by number. */
export const shows = ['ink', 'lines', 'hatching', 'tone', 'shadow', 'parts', 'lobes', 'groups', 'normals', 'depth', 'why', 'rulings'] as const;

export const viewSettings = {
  yaw: [0, -180, 180, 'turns the capital, in degrees; the light stays with the viewer'],
  tilt: [0, -90, 90, 'looks from above, in degrees, or from below if less than 0'],
} as const satisfies Table;

export interface View extends Values<typeof viewSettings> {
  show: (typeof shows)[number];
  /** Dots per inch of the finished page. If left out: 300, or enough for a good look at a detail. */
  dpi?: number;
  /** Quick, but not as smooth. For a drawing that is about to change. */
  draft?: boolean;
  /** Draw only this part of the page. */
  crop?: Box;
  /** Draw only around the parts whose names start with this, such as `rings.1/leaf-03`. */
  at?: string;
}

/** A rectangle in neck radii: x from the axis, y from the foot of the bell. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function readView(raw: Raw = {}): View {
  const problems: string[] = [];
  const angles = readNumbers('view.', raw, viewSettings, problems, ['show', 'dpi', 'draft', 'crop', 'at']);
  const { show = 'ink', dpi, draft, crop, at } = raw as Partial<View> & Raw;
  if (!shows.includes(show)) problems.push(`view.show: there is no view called ${show}. There are ${shows.join(', ')}`);
  if (dpi !== undefined) readNumber('view.dpi', dpi, [300, ...DPI, ''], problems);
  const [x0, y0, x1, y1] = Array.isArray(crop) ? (crop as number[]) : [];
  if (crop !== undefined && !(x1 > x0 && y1 > y0)) problems.push('view.crop: expected [x0,y0,x1,y1] in neck radii, from the lower left to the upper right');
  if (at !== undefined && typeof at !== 'string') problems.push('view.at: expected the start of a part name, such as rings.1/leaf-03');
  if (problems.length) throw new Mistake(problems.join('\n'));
  return { ...angles, show, dpi, draft, crop: crop && { x0, y0, x1, y1 }, at };
}
