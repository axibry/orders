# Changing the code

The [README](README.md) says what this is and how to run it.

## Where things are

| Path | What it does |
|---|---|
| `presets/` | The capitals on the contact sheet. A file's name is the preset's name. |
| `src/model/preset.ts` | The tables of settings. Defaults, validation, sliders, random presets and help all read them. |
| `src/model/core.ts` | Neck, bead, bell, echinus and abacus, and what lies on what. |
| `src/model/plan.ts` | Outlines, and what they make: spun round the axis, or swept round the plan of a slab. |
| `src/model/niches.ts` | Tiers of niches, as in the Alhambra: the grid on which their legs stand, the half arches between them, and the walls behind. |
| `src/model/arch.ts` | Half an arch, from the middle of its leg to its point. |
| `src/model/face.ts` | The face of a block: openings, one border that runs round all of them and can tie loops above, and foliage in what is left. |
| `src/model/cube.ts` | The cube that is rounded in below, the tongues under it, and the boughs on its sides. |
| `src/model/block.ts` | The oblong block with its bolsters, and volutes that stand apart or are joined. |
| `src/model/stalks.ts` | Corinthian volutes, with the stalks and leaves from which they spring. |
| `src/model/spiral.ts` | The one volute function. It lays out a band that winds into an eye. |
| `src/model/falls.ts` | What falls from an abacus over whatever is below: leaves that hang from it, and posts. |
| `src/model/fronds.ts` | Foliage that springs from a neck, spreads under an abacus and falls along its corners, as in Orissa. |
| `src/model/palmette.ts`, `eggs.ts`, `flower.ts` | The smaller ornament. `rosette` cuts a flower into a face. |
| `src/model/frieze.ts` | Patterns that run round a bell or a slab, and beads cut into pearls or a rope. |
| `src/model/arabesque.ts` | Foliage that fills a field of any shape: leaves that wind into curls, sprays like ivy, and ferns where there is little room. |
| `src/model/scrolls.ts` | The same with a `groove`: broad scrolls that share a field among them, as on the blocks of the Fish Pond. |
| `src/model/field.ts` | What a field is to both: how far a point lies inside, and where stems are rooted. |
| `src/model/ribbon.ts`, `straps.ts` | A ribbon that runs down and up again round a neck, and straps that cross over and under each other. |
| `src/model/bull.ts` | The Persian double bull. Tables of sections give the shape of its trunk, head, legs and horns. |
| `src/model/body.ts` | The one function for bodies in the round. It also puts other things on their skin. |
| `src/model/hair.ts` | Locks of hair that end in curls, and curls alone. |
| `src/model/flat.ts` | How ornament is laid out flat, in pieces, and made solid where it belongs. |
| `src/model/assemble.ts` | Divides rings into slots and lays each ring on those behind it. Stacks capitals on each other. |
| `src/model/shape.ts` | Bends a leaf to fill its slot, and says where it is so that others keep clear of it. |
| `src/model/leaf.ts` | The one leaf function. It makes solids of the bent shape. |
| `src/model/acanthus.ts` | Leaves with lobes. `layout` is the flat leaf, `bent` puts it on the curve of a plain one. |
| `src/model/invent.ts` | Makes up lost civilizations: a number gives a people with habits, and those give its capitals, as presets. |
| `src/model/check.ts` | Measures the finished meshes. |
| `src/ink/` | Turns solids into a drawing with WebGL 2. `shaders/` has one file for each pass; `draw` in `renderer.ts` shows their order. `tone.glsl` says how dark each point is, and `ink.glsl` draws the lines that make it so. |
| `src/ink/guides.ts` | The lines on paper that the shading of a leaf runs beside. |
| `src/app/` | The page. `api.ts` is also `window.orders`, which the tools call, so tools and page draw with the same code. |
| `tools/orders.ts` | The command line. |
| `SOURCES.md` | The pictures and books that the drawings follow, and those seen but not used yet. |

## Look, don't guess

| Question | Command, after `npm run orders --` |
|---|---|
| Is every preset sound? | `list` |
| What did the solver change, and what is wrong? | `inspect pergamene` (numbers only, no browser) |
| What does it look like, close up? | `shot pergamene --at rings.1/leaf-00`, or `--crop -1.1,0.9,0,1.9` |
| What is this mark, and which setting made it? | `probe out/pergamene-ink.png 300,200` |
| How is an acanthus leaf, a volute or foliage laid out before it is put in its place? | `flat corinthian`, `flat alhambra-lions`, `flat alhambra-niches` |
| What are the parts of the bull called, and where on its sheet are they? | `flat persian` |
| Why is there a line here, or a shadow? | `views pergamene`, or `shot pergamene --show why` |
| How do the strokes run, whatever the light? | `shot crocket --show rulings` |
| What does this setting do? | `sweep pergamene rings.1.turn 60..260` |
| Where does it break? | `extremes ionic volutes` draws every slider at both ends. Look at the picture too: it has shown flaws that no check saw. |
| What did my change to the code do to a picture? | `shot` before the change, then `diff out/pergamene-ink.png` after it |
| Does the leaf still fit everywhere? | `fuzz 300`, then use `random:<seed>` as a preset |
| Do niches and cubes still close, whatever their settings? | `fuzz moorish:1..300`, then use `moorish:<seed>` as a preset |
| What do lost civilizations build, and does it stand? | `peoples 1..20`, `sheet lost:1..4`, `fuzz lost:1..100`, then use `lost:17-late` as a preset |

- Every command takes `--set path=value`, and `--json` for output that is easy to read by program. It exits with 1 if something is broken.
- Parts are named after the preset path that made them. `rings.1/leaf-03` comes from `rings.1`, and `creatures/right/front/horn` from `creatures`. On a bull, `front` is the side that the viewer sees.
- Pictures go to `out/`. A picture made by `shot` holds its recipe, so `probe` and `diff` work on it later.
- Without a graphics card, a drawing takes about twenty seconds. Several can run side by side.

## Rules

- In the model, 1 is the neck's radius, y is up from the foot of the bell, and azimuth 0 faces the viewer. Ink is in mm on paper.
- `src/model/` stays free of three.js and the browser.
- Parts overlap and are never fused. Lines are found where the part number changes. Where two parts touch, the one built later is in front, so the order of `parts` matters.
- `check.ts` measures meshes and must not take the solver's word for anything. When it sampled leaves the way the solver does, it saw one broken preset where there were 15.
- A new setting is one row in a table, with a default that leaves the existing presets as they are. Where a preset chooses between kinds, each kind has a table of its own, as in `voluteSettings`.
- Ornament is laid out flat first. A `Piece` has `at(a, t)`, where `t` runs from its start to its end and `a` from -1 at its left side to 1 at its right as you go along, and `relief(a, t)`, how far it stands out. A `Place` puts it in space. If left and right are the wrong way round, the solid is inside out, and `check` says so.
- A body is a table of sections. Each has a point on the line of its back, one on that of its front, and how thick it is there. A smooth line runs through them all, so points far apart let it swing: that is why the trunk repeats its first section when the saddle gets long. A body whose other half is its mirror image has to be `mirrored`, or all its shading lines kink where the two meet.
- Volutes are true spirals in a front view, because that is how the plates draw them. Corinthian ones are laid out as seen from the front and hang at their place by depth alone.
- Only one of a pair is built. `reflected` and `turned` make the others.
- It all has to be possible in stone. Where the end of a leaf stands free, `check` measures for how long, and warns (`too-thin`) when that is more than 16 times its thickness. The acanthus of the Tower of the Winds comes to ten. What falls from an abacus hangs by one end only, so there is a wall of stone behind it, as in Orissa. Two such walls meet along the diagonal, which makes a corner solid all the way down. When the scrolls there curled out instead of in, each had a gap beside it, and nothing seemed to carry the slab.
- What falls from an abacus is built last, because it lies on everything below. It is built upside down, and so is a ring of leaves that hangs: its heights count down from the lip of the bell.
- A preset that follows a picture has to be measured against it, not only looked at. The bell of Bedsa was tuned by eye first and lost its S, though the sliders could have come close to it. If two drawings disagree, look for a photograph: old ones of the Court of the Fish Pond showed which neck was right, though its capitals are only 60 pixels wide in them.
- Look for references in the round as well as for old plates: photographs, research papers, and 3D scans, such as those on Sketchfab. Elevations do not say how far things stand out. Mind the licence. The one of the Alhambra scan forbids commercial use, so what it taught is in this repository, but neither the scan nor a picture of it.
- Rings lie on each other square to the bell, not level. When all of a ring moved out by the same distance, petals came loose from the belly of a pot.
- All tiers of niches stand on one grid, as in the plan on the plate. Half arches rise from each leg to the points round it, and meet those of other legs there. On each of these points stands a leg of the next tier. Where the walls of a niche stand on two arches of the tier below, it is open, and the leg from which those rise runs down through both tiers. A test holds the finished meshes to that. Before, each tier was a polygon of its own, on a ledge. Its height and width had been measured on the plate, and every check was happy, but no leg led down to the arches below. So measure a plan as well, not only heights and widths.
- `arabesque` puts the largest curls that fit first, and lets stems find their way between them. For that it asks thousands of times how far a point lies inside the field, so this has to be fast.
- Broad scrolls lie side by side like pebbles, the largest first, each as near to a root as it can be. What stands in the middle comes before all others, because they are ranged about it. Most come in twos that share a body like a 3. When each had a tail of its own, they looked like tadpoles. Two small ones side by side in the middle looked at you like an owl, so only large ones may stand there. And each runs into its eye, because an eye inside an open ring looked like a real one.
- Low relief keeps a carved field light. Grooves beside high relief fill with shadow, and the field turns dark, which it is on no plate.
- What is carved into the underside of a slab is cut in. When the rosettes under the Fish Pond capital stood out, they showed below its ledge from the front, where neither plate has them.
- A capital that stands on another is built on a bench of its own: upright, with a neck of radius 1 at height 0. Then it is moved, and turned over or wound if need be. `bench` holds its parts as they were built, `parts` where they ended up, with those of everything below. What is below has names and paths that begin with `on.`.
- In `invent.ts`, dice are thrown for a people, never for a single capital, or what they built no longer looks like finds from one place. Each choice has a name and random numbers of its own, so a new choice leaves all others as they were. A new option for an old choice does not: some peoples will turn into others. So `pot` and `bell` are not among the older ideas, but have dice of their own, `a later idea`, and so have `arches` and `casket`, `an idea later still`.
- Every people has a history. Early capitals are bare (`atFirst`), high ones show all its habits, and late ones join what was apart and are only a little taller. One people in ten ends with towers instead, and one in ten grows plain again (`plainAgain`). When the early ones were already rich and half of the late ones towered, nothing was left to marvel at. A plain ending has to be thin and fine where the beginning was heavy, or it looks as if they had learned nothing in between.
- The checks only say that an invented capital stands. Whether it is any good, you have to see. Look at whole peoples side by side, a dozen at a time, with `sheet lost:1..4`. What helped most was weight: slabs thick enough for what they lie on, bands as high as their ornament needs, and nothing repeated without a change in size.
- Whatever is drawn after a picture or a text goes into `SOURCES.md` in the same commit: plate or figure, a link, and what was taken from it. If nothing was followed, it says so. List only what you have really looked at.
- Throw a `Mistake` when the request is wrong. It is shown without a stack trace. Anything else is a bug.
- Every step of a slider builds the whole capital again, so `assemble` has to stay fast. The Tower of the Winds takes about 0.1 s.
- Judge drawings as the page shows them, on screens with one and with two pixels for each pixel of the page. A flaw that only shows further in is not worth much code.
- Each surface has one set of lines, and those never change their direction. They are fine in the light and swell in shadow, until only slivers of paper are left between them. That is how the plates of Stuart and Revett do it, on a bare Doric capital as on a Corinthian one. Before, broad upright strokes took over where a shadow began, beside fine level lines or blank paper. So every shadow looked pasted on, and plain capitals looked cut out. A test holds the lines on both sides of a shadow's edge to that. Only in the very darkest places did the engravers add a second set, and we leave it out, because two broad sets make a grid of white dots.
- Stone is never blank, not even in the light. Slabs, shafts and moldings are ruled from edge to edge, the ground behind ornament a little darker, and broad ornament without grooves of its own, such as the channel of a volute, a scale, a broad plait or the body of a bull, gets a light tone too. Its parts are marked `smooth`. Only where a thing faces the light do its lines break off, which gives it a highlight. Rims, beads, small foliage and the ridges of an acanthus stay white.
- A leaf that turns from the light is dark as a whole, and so is what lies in a deep shadow. Only a thin rim along its edges stays light, and a groove on it is a dark line with a light one beside it. Before, the wall behind was black and the leaves in front of it were not even half as dark, and nothing held together. On a Corinthian capital of Stuart and Revett, such leaves are at 79 to 83 %, and ours at 62 to 72 %. That is not because of the light. Our rims are white and take about ten points, and strokes that leave more paper than those of the ground take the rest. Without both, ours came to 81 to 90 %.
- No line of the ground runs on over what stands in front of it. A leaf or a scroll has strokes of its own. When a level tint lay over leaves and ground alike, its lines ran straight through the outlines, and the two were hard to tell apart. A test measures that. Where a tone is hardly there, nothing is drawn, because single hairs look like scratches. And where a gap is too narrow for the lines of the ground, they look like the rungs of a ladder, so it is either one dark line or bare. Engravers did rule straight across some flat or very small ornament, such as the lattice on Lalonde's plate No. 4, but not across leaves.
- No line is quite even. On the plates, each is broader in some places than in others by about 0.02 mm, whether it is fine or broad (`LIFE`), and differs from the next one by about a tenth. So fine lines flicker and break up where they fade out, while broad ones hardly change. With even lines, a drawing looks like a diagram.
- A line between two things has to come out the same whichever of them it is found on. Where two ribs of Bedsa touch, it belonged now to one, now to the other, and was fine on the one and heavy on the other, so it looked dotted.
- Don't let a single point decide whether something is drawn. On the plate, the edge of an outline has steps. Ruled lines give way to an outline that runs beside them, and when one point decided that, the answer changed from line to line and left notches like the teeth of a comb. Now several points in a row decide it together.
- Strokes are ruled on the paper. When they were painted on the leaves, they swirled at every curl. `lays` in `mesh.ts` lists the ways to lay them: upright on flat faces, level on moldings, from foot to tip on a leaf, evenly spaced between its outlines, and along a narrow band or a body. On a body they lie no closer together than on everything else, or it looks drawn by another hand.
- What grows has a root, and strokes are thickest there. They end before the tip, each at a height of its own. The second number in `rulings` says how far along a point lies, from 0 at the root to 1 at the tip. In a `Piece`, `root` is the `t` at which it leaves what it grows out of. Without one, as on a volute, strokes run from end to end.
- Judge shading beside a real engraving, both at the same size on paper, and measure both at the same places: how far apart lines lie, how wide they are, and how much of the paper they cover. Turn the light to where it comes from on the plate, such as `--set ink.lightSide=-45`. [SOURCES.md](SOURCES.md) has the numbers so far.
- Nothing is filled with solid black. Lines cover at most 95 % (`darkest`), so slivers of paper stay in the deepest shadow. When the gaps between the lobes of a leaf were black beside white leaves, they looked like seed pods.
- At the size of a thumbnail, an acanthus still has to read as one leaf. Try `shot tower-of-the-winds --dpi 40`.

## Before you finish

Each of these uses all cores, so run one after the other.

1. `npm test` takes about three minutes on four cores.
2. `npm run orders -- fuzz 300` takes about four minutes. Half of the presets are bells with leaves, and the others mix whatever parts one capital can have. Eight are known to fail, because a leaf touches the ring in front, or a tip ends a little too high or too far out: 13, 75, 114, 143, 150, 153, 296 and 299. The list should not get longer. Each random number belongs to the name of its setting, so a new setting does not change the others, but it can still bring shapes that nothing had before. Pots brought six, until leaves learned to round the corner at the foot of a pot.
3. `npm run orders -- fuzz moorish:1..300` takes about 20 seconds, and `npm run orders -- fuzz lost:1..100` about a minute. None may fail.
4. Look at `npm run orders -- sheet` and `npm run orders -- sheet lost:1..4`.

Playwright is pinned to the version whose browser comes with Claude Code's cloud sessions. Elsewhere, run `npx playwright install chromium` once.

## Scope

Capitals are done: leaves, volutes, the niches and carved cubes of the Alhambra, and one creature, the Persian double bull. The program also makes up capitals of its own, those of lost civilizations. The shafts, bases and entablatures of phase 2 wait until that has been approved. Don't build ahead for later milestones.

What has been agreed for later, with pictures of most of it in [SOURCES.md](SOURCES.md):

| What | When, and why not now |
|---|---|
| Brackets | With the whole order. They carry a beam from the side of a column, and Chinese columns with brackets have no capitals at all |
| Serpents as columns | Once there are shafts and bases, because the serpent is all three |
| Sculpture, such as the elephant of Sankissa and the riders of Bedsa | Later. It belongs to many capitals, but is hard to do right |
