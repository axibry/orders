// A recipe is everything needed to make one drawing again. The page keeps it in its address, the command line builds it
// from options, and saved pictures carry it inside them. All three name a setting by the same path.
import type { View } from '../ink/renderer.ts';
import { withSetting, type Raw } from '../model/settings.ts';

export interface Recipe {
  preset: Raw;
  ink?: Raw;
  view?: Partial<View>;
}

/** Change a setting by path. `ink.` is how it is drawn, `view.` how it is looked at, and the rest is what is built. */
export function change(recipe: Recipe, path: string, value: unknown): Recipe {
  if (path.startsWith('ink.')) return { ...recipe, ink: withSetting(recipe.ink ?? {}, path.slice(4), value) };
  if (path.startsWith('view.')) return { ...recipe, view: { ...recipe.view, [path.slice(5)]: value } };
  return { ...recipe, preset: withSetting(recipe.preset, path, value) };
}

/** A value as typed by a person: numbers, true, false, null and JSON are read as such, anything else is text. */
export function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
