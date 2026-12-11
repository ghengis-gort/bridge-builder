# Bridge Builder

A side-view bridge building physics game that runs in the browser. Lay road, wood, steel and cable between the red anchors, stay under budget, then press **Test** and watch a car or truck drive across while the beams flex, turn red under load and snap.

## Play

**Play online:** https://ghengis-gort.github.io/math/bridge-builder/ (on Gort Arcade)

Or download `index.html` and open it in Chrome. It's one self-contained file with nothing to install.

The online copy lives in the `math` repo's `bridge-builder/` folder. Copy `index.html` there after you change the game.

## How to play

- Drag from a joint (a red anchor or a white dot) to place a beam. Beams snap to a 0.5 m grid, and each material has a maximum length.
- **Road** is the only thing vehicles can drive on. **Wood** is cheap, **steel** is strong but pricey, and **cable** can only pull, never push.
- Triangles hold their shape. Squares fold.
- Press **Test**. Turn on **Stress view** to see which beams are close to snapping, and **Slow motion** to watch a failure up close.
- You clear a level when every vehicle reaches the flag and the bridge costs no more than the budget.

| Key | Action |
| --- | --- |
| 1–4 | Road, wood, steel, cable |
| 5 or X | Delete tool |
| Right-click | Delete a beam or joint |
| Space | Start or stop the test |
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo |
| S / M (while testing) | Stress view / slow motion |

Your bridges and cleared levels are saved in your browser.

## Levels

| # | Level | Vehicle | Budget |
| --- | --- | --- | --- |
| 1 | Creek Crossing | Car | $2,250 |
| 2 | Wide Ravine | Car | $3,500 |
| 3 | Heavy Hauler | Truck | $4,500 |
| 4 | Up the Hill | Car | $3,750 |
| 5 | Island Hop | Car | $5,000 |
| 6 | The Big Gap | Car | $9,500 |
| 7 | Sandbox | Car and truck | No limit |

## Materials and vehicles

| Material | Cost | Max length | Breaks at |
| --- | --- | --- | --- |
| Road | $100/m | 2 m | 32 kN |
| Wood | $50/m | 2.5 m | 18 kN |
| Steel | $150/m | 3 m | 55 kN |
| Cable | $60/m | 10 m | 45 kN, pulling only |

The car weighs 700 kg and drives at 3.4 m/s. The truck weighs 2,400 kg and drives at 2.8 m/s.

## Project layout

| File | What it is |
| --- | --- |
| `index.html` | The built game. It's generated, so don't edit it by hand. |
| `logo.svg` | The game's logo, also built into `index.html` as the browser tab icon |
| `src/physics.js` | Physics engine: beams, cables, breaking, vehicles |
| `src/levels.js` | Level data |
| `src/game.js` | Editor, drawing, sound and menus |
| `src/template.html` | Page layout and styles |
| `build.py` | Inlines everything in `src/` into `index.html` |
| `test.js` | Runs a working bridge for every level, plus some lazy ones that should fail (spoilers!) |

## Making changes

1. Edit files in `src/`.
2. Rebuild the game: `python3 build.py`
3. Check every level is still beatable: `node test.js`

The tests build a known-good bridge for each level, run the physics without a screen, and check that it crosses under budget. They also check that lazy designs, like a flat road with no supports, still fail. Run them after changing material strengths, vehicle weights or budgets.

### Adding a level

Add an entry to `src/levels.js` with the cliff edges and heights, water level, anchor points, budget and vehicles (plus optional `pillars` and `towers`). Then add a working design for it in `test.js` and run the tests.

## How the physics works

- Every beam is a stiff spring between two pin joints. The solver uses XPBD with "small steps": 120 steps per second, each split into 16 substeps.
- Each beam knows the real force it carries, in newtons. When that force, smoothed over about 60 ms, passes the beam's strength, the beam snaps into two dangling halves.
- Cables only resist stretching, so they go slack instead of pushing.
- Vehicles are soft bodies: wheel points and body points joined by stiff links and springy suspension. The wheels collide with road beams and the ground, and grip through friction to hold their driving speed. That's why a car going over a sharp crest in the road can catch a little air, and why its landing can break a weak bridge.
