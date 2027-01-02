# Orders

Column capitals, built from a few numbers and drawn in ink.

A capital starts as a preset: a short JSON file that says which parts there are and gives the numbers that stretch them. The program builds it in 3D and draws it in the browser like an engraved plate.

So far there are capitals: leaves, plain or acanthus, volutes, Aeolic, Ionic or Corinthian, the Persian double bull, the bells and pots of India, and the niches and carved cubes of the Alhambra. A preset can mix them as it likes, and can set one capital on top of another. Every leaf that grows on a bell comes from one function, and every volute from another.

There are also [capitals of lost civilizations](#lost-civilizations), which the program makes up.

## Start

You need Node 22.18 or later.

```sh
npm install
npm run dev
```

The page opens on a contact sheet of every preset. Each is drawn for the pixels of your screen, and drawn again at 600 dpi when you print the page.

Choose a capital to change it with sliders. Scroll or pinch to look closer, and drag to move: lines are drawn anew at every size, so they stay sharp. Click or tap to ask what is there and why it is inked. The address of the page holds your changes, so you can keep or send a link. A saved picture remembers how it was made.

## Command line

The same things without a browser window:

```sh
npx playwright install chromium            # once, for everything that draws
npm run orders                             # all commands
npm run orders -- settings                 # every setting, its range, and what it does
npm run orders -- shot pergamene --set rings.1.turn=220
npm run orders -- sweep tower-of-the-winds rings.1.leafletTip 0..1
npm run orders -- extremes ionic volutes   # every slider at both ends
npm run orders -- peoples 1..20            # lost civilizations, and their habits
npm run orders -- sheet lost:17            # what one of them built
npm run orders -- sheet
```

Pictures go to `out/`.

## Make a capital

Put a file in `presets/` and it joins the contact sheet. Whatever you leave out takes its default.

```json
{
  "title": "My capital",
  "bell": { "height": 1.6, "flare": 0.2 },
  "rings": [
    { "count": 12, "offset": 0.5, "rise": 0.95, "reach": 1.3 },
    { "count": 12, "rise": 0.6, "hollow": 0.03, "turn": 180, "reach": 1.3 }
  ],
  "abacus": "square"
}
```

Lengths are in neck radii: the neck is 2 wide.

Which parts there are is a choice. Every part has settings of its own, and one word will do if the defaults suit you: `"volutes": "joined"` is short for `"volutes": { "attach": "joined" }`.

| Part | What it can be |
|---|---|
| `bell` | there, unless it is `null`. It can swell like a pot (`bulge`) and draw in again above that (`waist`), and its leaves can wind round it (`wind`) |
| `bead` | there, unless it is `null`. It can be cut into pearls or a rope (`cuts`, `twist`), with small disks between the pearls (`reels`) |
| `rings` | rings of leaves on the bell, as many as you like. With `hanging`, a ring reaches down from the lip |
| `friezes` | patterns that run round the bell: `fans` (rosettes, palmettes, lotus flowers), `scrolls`, a `plait`, `scales`, `lozenges`, `pearls` that make a rope if they lean (`twist`), stepped `frets`, `foliage` that winds into curls or broad scrolls (`groove`), `straps` that go over and under each other, or a `ribbon` that runs down and up again in loops |
| `echinus` | a cushion on the bell, with `eggs` carved into it if you want |
| `niches` | tiers of small niches between a neck and a slab, where legs stand on the points of the arches below them. `square` is the grid of the Alhambra, which leads from eight sides to a square block. `rings` make tiers of any number, for a slab with any number of sides. There can be small columns below them (`neck`), an upright `face` above whose border ties `loops` over its arches, `rosettes` cut into the flat corners from below, and `foliage` in all of it |
| `cube` | a cube whose lower part is rounded in, like a cushion. `tongues` can hang over the neck below it, and `boughs` with scrolls or `foliage` can grow on its sides |
| `core` | `lathed`, or `oblong` with a `block` on top |
| `volutes` | `apart` with a palmette between them (Aeolic), `joined` across the top (Ionic), or on `stalks` among the leaves (Corinthian) |
| `creatures` | `bull`: the front halves of two bulls, back to back, with the beam in the saddle between their heads (Persian). With `coil`, their horns wind round, and they are rams |
| `abacus` | `square`, `oblong`, `concave`, `round`, with `many` sides, or `null`. It can have a `flower` on each side, or a `frieze`, and so can each of its `moldings`. With `falls`, `leaves` hang from it over what is below, or `scrolls` of foliage spring from the neck, fall along its corners and curl in, or it stands on `posts` |
| `hanging` | `true` turns the capital upside down, so that its leaves hang |
| `on` | another capital, which this one stands on. `size` says how large it is, compared to that |

Volutes that are `apart` or `joined` lie on a block. Those on `stalks` need a bell. Creatures stand in for the block and its volutes, so the settings of `block` say how large they are, how far apart and how thick. Niches or a cube lie between a bell, or a bare neck, and the abacus. `presets/aeolic-leaves.json` and `presets/persian-leaves.json` set the upper part of one capital above the leaves of another, with no code of their own.

Give a ring `lobes`, and its leaves become acanthus leaves, as in `presets/tower-of-the-winds.json`. With `blunt`, `splay` and `rim`, plain leaves end in thick square tips, side by side, with a border round each, as in `presets/pergamene.json`. With `ogee` they are drawn out to a point, and with `round` they end in thick lips. If the settings ask for something impossible, such as a tip that would hit the abacus or a volute too large for its place, the leaf turns later and the volute shrinks until it fits, and the program says so. `npm run orders -- inspect <preset>` lists what was changed and what is wrong. It also says when something stands so far from the stone behind it, and is so thin, that nobody could carve it.

## Lost civilizations

Random settings give capitals that look like nobody's. So here a number does not make a capital. It makes up a people with habits: what a capital is to them, a number they count in, a ratio they divide heights by, a leaf they carve, an ornament they love, and a way with moldings. Then they build three, one early, one high and one late, and those habits decide everything about them. That is why the three look like finds from one place.

> No. 17, Haluket. To them a capital was a bell that hangs from a cord. They counted in eights, divided heights by 4:3, carved long petals with thick lips, and loved palmettes.

The three also have a history, much like real ones. The early capital is the bare idea, such as a cushion with a slab on it. The high one shows all that is theirs. The late one joins what had been apart, as the Romans did when they put Ionic scrolls on Corinthian leaves. That makes it much richer, but only a little taller. Haluket went from a bare bell under a thick slab to petals with heavy lips, and ended with palmettes above and below them.

Some histories end in another way. One people in ten builds towers. They were rare in the real world as well: Persepolis had them, and some late temples in Egypt. And one in ten grows plain again, like Doric capitals, or English ones at the end of the Middle Ages. Its last capital is low, with thin slabs and fine rings, and has one kind of carving at most: leaves as narrow as flutes, or a small band of its ornament. No. 28, Peronis, is one of those.

About one people in eight builds as in the Alhambra. To some of them a capital is arch upon arch, like no. 24, Ashurma. To others it is a casket, with foliage all over it, like no. 36, Rasera.

The page shows four peoples at a time, at `#lost`. On the command line, `lost:17` stands for all that people no. 17 built, and `lost:17-late` for one capital. What comes out is a preset like any other, so you can change it with sliders. To keep one, copy the preset from the page, or write it to a file:

```sh
npm run --silent orders -- preset lost:17-late > presets/lost-haluket.json
```

A number always gives the same people, until the code that makes them up is changed. A file stays as it is.

All of it is made up from what many real traditions share: a flat top for the beam, a round neck that opens to a wide top, leaves that are rooted behind a ring and lean out under the load. Nothing stops them from going where nobody went.

## How it works

1. **Core.** A bead, a bell and an echinus are turned on a lathe. An oblong block can lie on them, and an abacus on top. Friezes are laid out flat, one step of the pattern at a time, and then put on the bell or on the abacus. What falls from an abacus comes last, because it lies on all that is below.
2. **Slots.** Each ring of leaves is divided into slots. A slot says where a leaf may go: its wedge, how high it must reach, what it lies against, and how far its tip may project.
3. **Leaves.** The leaf function bends a leaf until it fills its slot exactly. An acanthus leaf is laid out flat first, as lobes made of leaflets, and then bent by the same curve.
4. **Volutes.** A volute is a band that winds into its eye along a spiral that draws together on the way in, r = eye + (radius - eye) (1 - t)^power. Its raised edge narrows by a spiral of its own. It is laid out flat, like the leaves beside it, and then put on the block or hung on its stalk.
5. **Creatures.** The body of a bull is laid out flat as well, as it looks from the side: a neck, a head or a leg is the line of its back, that of its front, and how thick it is between them. Its hair, its eyes and its collar are laid out on the same sheet and then put on its skin.
6. **Storeys.** A capital that stands on another, hangs or winds is built upright on a bench of its own first, and then moved to its place.
7. **Checks.** The finished surfaces are measured: heights, reach, collisions, holes, how thin the stone gets, and the flat top that carries the beam.
8. **Ink.** Parts overlap and are never fused. Each has a number, and a line is drawn where the number changes. Shading lines are ruled on the paper, not wrapped round the stone, as on the plates of Stuart and Revett: upright on flat faces, level on moldings, and from foot to tip on a leaf, evenly spaced between its two outlines. Only on the body of a creature do they follow its form. The same lines carry light and shadow: fine in the light, which falls over the viewer's left shoulder, they swell where the form turns from it or lies in shadow, until only slivers of paper are left between them. The ground behind ornament has level lines of its own, which stop where a leaf begins. All lines are a little uneven, as if they had been cut by hand.

[SOURCES.md](SOURCES.md) lists the plates and books that the drawings follow.

`npm test` runs the tests. [AGENTS.md](AGENTS.md) is for whoever changes the code.
