# Bridge Builder

A side-view bridge building physics game that runs in the browser. Lay road, wood, steel, cable and hydraulic pistons between the red anchors, stay under budget, then press **Test** and watch cars, trucks, a bus or a motorcycle try to cross while the beams flex, turn red under load and snap.

## Play

**Play online:** https://ghengis-gort.github.io/math/bridge-builder/ (on Gort Arcade)

Or download `index.html` and open it in Chrome. It's one self-contained file with nothing to install.

The online copy lives in the `math` repo's `bridge-builder/` folder. Copy `index.html` there after you change the game.

## How to play

- Drag from a joint (a red anchor or a white dot) to place a beam. Beams snap to a 0.5 m grid, and each material has a maximum length.
- **Road** is the only thing vehicles can drive on. **Wood** is cheap, **steel** is strong but pricey, and **cable** can only pull, never push.
- **Pistons** are hydraulic. They push out to 1.6× their length when they work, or pull in to 0.6× if you tap one to switch it. On drawbridge levels they work by themselves when the ship comes and go back once it has passed. Anywhere else, press **Lift** while testing.
- Ramps work too: the motorcycle is fast enough to jump a gap.
- Triangles hold their shape. Squares fold.
- Press **Test**. Turn on **Stress view** to see which beams are close to snapping, and **Slow motion** to watch a failure up close.
- You clear a level when every vehicle reaches the flag and the bridge costs no more than the budget.
- Drag empty space to look around, and scroll or pinch to zoom.

| Key | Action |
| --- | --- |
| 1–5 | Road, wood, steel, cable, piston |
| 6 or X | Delete tool |
| Right-click | Delete a beam or joint |
| Space | Start or stop the test |
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo |
| 0 | Reset the view |
| S / M / L (while testing) | Stress view / slow motion / work the pistons |

Your bridges, your own levels and cleared levels are saved in your browser.

## Levels

| # | Level | Vehicles | Budget |
| --- | --- | --- | --- |
| 1 | Creek Crossing | Car | $2,250 |
| 2 | Wide Ravine | Car | $3,500 |
| 3 | Heavy Hauler | Truck | $4,500 |
| 4 | Up the Hill | Car | $3,750 |
| 5 | Island Hop | Car | $5,000 |
| 6 | School Run | Car, bus | $7,000 |
| 7 | Jump! | Motorcycle | $2,250 |
| 8 | Drawbridge | Car, and a tall ship | $5,000 |
| 9 | Rock Quarry | Dump truck | $7,500 |
| 10 | The Big Gap | Car | $9,500 |
| 11 | Convoy | Car, bus, truck | $12,000 |
| 12 | Sandbox | Car and truck | No limit |

## Make your own levels

Open the level menu and press **Make a level**. Set the gap, the height of each side and the water depth, pick the vehicles and a budget, and tap the map to add anchors, rock pillars and towers. Tick the tall ship to make it a drawbridge level.

**Share code** copies a code like `BB1-eyJ…`. A friend pastes it into **Load** in their level menu to play your level.

## Materials and vehicles

| Material | Cost | Max length | Breaks at |
| --- | --- | --- | --- |
| Road | $100/m | 2 m | 32 kN |
| Wood | $50/m | 2.5 m | 18 kN |
| Steel | $150/m | 3 m | 55 kN |
| Cable | $60/m | 10 m | 45 kN, pulling only |
| Piston | $200/m | 3 m | 50 kN |

| Vehicle | Weight | Speed |
| --- | --- | --- |
| Motorcycle | 260 kg | 8.5 m/s |
| Car | 700 kg | 3.4 m/s |
| Truck | 2,400 kg | 2.8 m/s |
| Bus | 3,700 kg | 3.0 m/s |
| Dump truck | 6,000 kg | 2.4 m/s |

## Project layout

| File | What it is |
| --- | --- |
| `index.html` | The built game. It's generated, so don't edit it by hand. |
| `logo.svg` | The game's logo, also built into `index.html` as the browser tab icon |
| `src/physics.js` | Physics engine: beams, cables, pistons, breaking, vehicles, the ship |
| `src/levels.js` | Level data |
| `src/game.js` | Editor, drawing, level maker, sound and menus |
| `src/template.html` | Page layout and styles |
| `build.py` | Inlines everything in `src/` into `index.html` |
| `test.js` | Runs a working bridge for every level, plus lazy ones that should fail (spoilers!) |

## Making changes

1. Edit files in `src/`.
2. Rebuild the game: `python3 build.py`
3. Check every level is still beatable: `node test.js`

The tests build a known-good bridge for each level, run the physics without a screen, and check that it clears the level under budget. They also check that lazy designs still fail: a flat road with no supports, a drawbridge that can't open, or a full bridge on the jump level, which goes over budget. Run them after changing material strengths, vehicle weights or budgets.

### Adding a level

Add an entry to `src/levels.js` with the cliff edges and heights, water level, anchor points, budget and vehicles (plus optional `pillars`, `towers` and `boat`). Then add a working design for it in `test.js` and run the tests.

## How the physics works

- Every beam is a stiff spring between two pin joints. The solver uses XPBD with "small steps": 120 steps per second, each split into 16 substeps.
- Each beam knows the real force it carries, in newtons. When that force, smoothed over about 60 ms, passes the beam's strength, the beam snaps into two dangling halves.
- Cables only resist stretching, so they go slack instead of pushing. Pistons change their own length over 1.6 seconds.
- Vehicles are soft bodies: wheel points and body points joined by stiff links and springy suspension. The wheels collide with road beams and the ground, and grip through friction to hold their driving speed. That's why a car going over a sharp crest in the road can catch a little air, and why its landing can break a weak bridge.
- The ship sails along the river toward the camera. As it passes the bridge, its outline has to miss every beam, so the bridge must be lifted out of its way.
