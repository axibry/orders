# Changing the code

The [README](README.md) says what this is and how to run it.

## Where things are

| Path | What it does |
|---|---|
| `presets/` | The capitals on the contact sheet. A file's name is the preset's name. |
| `src/model/preset.ts` | The tables of settings. Defaults, validation, sliders, random presets and help all read them. |
| `src/model/core.ts` | Neck, bead, bell and abacus. |
| `src/model/assemble.ts` | Divides rings into slots and lays each ring on those behind it. |
| `src/model/shape.ts` | Bends a leaf to fill its slot, and says where it is so that others keep clear of it. |
| `src/model/leaf.ts` | The one leaf function. It makes solids of the bent shape. |
| `src/model/acanthus.ts` | Leaves with lobes. `layout` is the flat leaf, `bent` puts it on the curve of a plain one. |
| `src/model/check.ts` | Measures the finished meshes. |
| `src/ink/` | Turns solids into a drawing with WebGL 2. `shaders/` has one file for each pass; `draw` in `renderer.ts` shows their order. |
| `src/ink/guides.ts` | The lines on paper that the shading of a leaf runs beside. |
| `src/app/` | The page. `api.ts` is also `window.orders`, which the tools call, so tools and page draw with the same code. |
| `tools/orders.ts` | The command line. |

## Look, don't guess

| Question | Command, after `npm run orders --` |
|---|---|
| Is every preset sound? | `list` |
| What did the solver change, and what is wrong? | `inspect pergamene` (numbers only, no browser) |
| What does it look like, close up? | `shot pergamene --at rings.1/leaf-00`, or `--crop -1.1,0.9,0,1.9` |
| What is this mark, and which setting made it? | `probe out/pergamene-ink.png 300,200` |
| How is an acanthus leaf laid out before it is bent? | `flat tower-of-the-winds` |
| Why is there a line here, or a shadow? | `views pergamene`, or `shot pergamene --show why` |
| How do the shading lines run, whatever the light? | `shot crocket --show rulings` |
| What does this setting do? | `sweep pergamene rings.1.turn 60..260` |
| What did my change to the code do to a picture? | `shot` before the change, then `diff out/pergamene-ink.png` after it |
| Does the leaf still fit everywhere? | `fuzz 300`, then use `random:<seed>` as a preset |

- Every command takes `--set path=value`, and `--json` for output that is easy to read by program. It exits with 1 if something is broken.
- Parts are named after the preset path that made them. `rings.1/leaf-03` comes from `rings.1`.
- Pictures go to `out/`. A picture made by `shot` holds its recipe, so `probe` and `diff` work on it later.
- Without a graphics card, a drawing takes about ten seconds.

## Rules

- In the model, 1 is the neck's radius, y is up from the foot of the bell, and azimuth 0 faces the viewer. Ink is in mm on paper.
- `src/model/` stays free of three.js and the browser.
- Parts overlap and are never fused. Lines are found where the part number changes. Where two parts touch, the one built later is in front, so the order of `parts` matters.
- `check.ts` measures meshes and must not take the solver's word for anything. When it sampled leaves the way the solver does, it saw one broken preset where there were 15.
- A new setting is one row in a table, with a default that leaves the existing presets as they are.
- Throw a `Mistake` when the request is wrong. It is shown without a stack trace. Anything else is a bug.
- Every step of a slider builds the whole capital again, so `assemble` has to stay fast. The Tower of the Winds takes less than 0.1 s.
- Judge drawings as the page shows them, on screens with one and with two pixels for each pixel of the page. A flaw that only shows further in is not worth much code.
- Shading lines are ruled on the paper, as on the plates of Stuart and Revett. When they were painted on the leaves, they swirled at every curl. `lays` in `mesh.ts` lists the ways to lay them. Upright on flat faces, level on moldings, and on a leaf from foot to tip, evenly spaced between its outlines. On a narrow band, along it. Only flat faces in shadow get a second set, at a right angle to the first.
- Nothing is filled with solid black. Gaps are shaded like everything else. When the gaps between the lobes of a leaf were black, they looked like seed pods.
- At the size of a thumbnail, an acanthus still has to read as one leaf. Try `shot tower-of-the-winds --dpi 40`.

## Before you finish

1. `npm test` takes about a minute.
2. `npm run orders -- fuzz 300` takes a little over two minutes on four cores. Fourteen extreme presets are known to fail, because a leaf touches the ring in front, a leaflet is squeezed flat, or a tip ends a little too high or too far out: 2, 13, 114, 118, 159, 197, 209, 236, 261, 263, 281, 289, 296 and 299. The list should not get longer. Each random number belongs to the name of its setting, so a new setting does not change the others.
3. Look at `npm run orders -- sheet`.

Playwright is pinned to the version whose browser comes with Claude Code's cloud sessions. Elsewhere, run `npx playwright install chromium` once.

## Scope

v0.5 adds the acanthus leaf, and it ends with the capital of the Tower of the Winds. Volutes, an oblong core and a curved abacus (phase 1a) wait until that has been approved. Don't build ahead for later milestones.
