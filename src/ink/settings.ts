// How the ink looks on paper. Lengths are in mm at print size, so a drawing looks the same at any resolution.
import { readNumbers, Mistake, type Raw, type Table, type Values } from '../model/settings.ts';

export const inkSettings = {
  neck: [36, 10, 200, 'diameter of the neck on paper, which sets the size of the drawing'],
  outline: [0.3, 0.05, 1, 'line where the capital meets the paper'],
  edge: [0.24, 0.05, 1, 'line where one thing stands in front of another; thinner as the gap closes'],
  seam: [0.1, 0.03, 0.5, 'line along ribs, joints and creases'],
  weight: [0.5, 0, 1, 'how much heavier lines get toward the lower right, away from the light'],
  white: [0.12, 0, 0.5, 'gap kept between lines that run side by side; they thin to make room for it'],
  finest: [0.07, 0.02, 0.3, 'thinnest line that still prints'],
  pitch: [0.42, 0.2, 2, 'distance between hatch lines'],
  shade: [0.5, 0, 1, 'share of the paper that hatching covers in shadow'],
  halftone: [0.26, 0, 1, 'the same where light grazes a surface; fades out as it faces the light'],
  recess: [0.35, 0, 1, 'extra darkness deep between things'],
} as const satisfies Table;

export type InkSettings = Values<typeof inkSettings>;

export function readInk(raw: Raw = {}): InkSettings {
  const problems: string[] = [];
  const values = readNumbers('ink.', raw, inkSettings, problems);
  if (problems.length) throw new Mistake(problems.join('\n'));
  return values;
}
