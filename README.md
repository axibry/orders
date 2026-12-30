# Orders

Column capitals, built from a few numbers and drawn in ink.

A capital starts as a preset: a short JSON file that says which parts there are and gives the numbers that stretch them. The program builds it in 3D and draws it in the browser like an engraved plate.

This is v0.5: plain leaves and acanthus leaves on a bell, under a square abacus. Every leaf on every capital comes from one function.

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

Lengths are in neck radii: the neck is 2 wide. Give a ring `lobes`, and its leaves become acanthus leaves, as in `presets/tower-of-the-winds.json`. With `blunt`, `splay` and `rim`, plain leaves end in thick square tips, side by side, with a border round each, as in `presets/pergamene.json`. If the settings ask for something impossible, such as a tip that would hit the abacus, the leaf turns later until it fits, and the program says so. `npm run orders -- inspect <preset>` lists what was changed and what is wrong.

## How it works

1. **Core.** A bead and a bell are turned on a lathe, with a square abacus on top.
2. **Slots.** Each ring of leaves is divided into slots. A slot says where a leaf may go: its wedge, how high it must reach, what it lies against, and how far its tip may project.
3. **Leaves.** The leaf function bends a leaf until it fills its slot exactly. An acanthus leaf is laid out flat first, as lobes made of leaflets, and then bent by the same curve.
4. **Checks.** The finished surfaces are measured: heights, reach, collisions, holes.
5. **Ink.** Parts overlap and are never fused. Each has a number, and a line is drawn where the number changes. Shading lines are ruled on the paper, not wrapped round the stone, as on the plates of Stuart and Revett: upright on flat faces, level on moldings, and from foot to tip on a leaf, evenly spaced between its two outlines. They swell where the form turns from the light, which falls over the viewer's left shoulder. Only flat faces in shadow are crossed by a second set.

`npm test` runs the tests. [AGENTS.md](AGENTS.md) is for whoever changes the code.
