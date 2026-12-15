# Bridge Builder

A side-view bridge building physics game that runs in the browser, in the spirit of Poly Bridge. Lay road, reinforced road, wood, steel, rope, cable, springs and hydraulic pistons between the red anchors, stay under budget, then press **Test** and watch cars, trucks, a bus or a motorcycle try to cross while the beams flex, turn red under load and snap.

## Play

**Play online:** https://ghengis-gort.github.io/math/bridge-builder/ (on Gort Arcade; the joystick button at the top left goes back to the arcade)

Or download `index.html` and open it in Chrome. It's one self-contained file with nothing to install.

The online copy lives in the `math` repo's `bridge-builder/` folder. Copy `index.html` there after you change the game.

## How to play

- Drag from a joint (a red anchor or a white dot) to place a beam. Beams snap to a 0.5 m grid, and each material has a maximum length.
- **Road** and **reinforced road** are the only things vehicles can drive on. Reinforced road holds twice as much and costs more. **Wood** is cheap, and **steel** is strong but pricey.
- **Rope** and **cable** can only pull, never push. Rope is cheap and reaches far but snaps sooner. Cable is stronger.
- **Springs** squash and stretch, then bounce back.
- **Pistons** are hydraulic. They push out to 1.6× their length when they work. Tap a piston to make it pull in to 0.6× instead, or to put it in **phase** 1, 2 or 3. While testing, the **Lift** buttons (or keys 1, 2 and 3) work each phase on its own. On drawbridge levels the ship works them for you.
- **Checkpoints** are flags on some levels. Traffic stops at a checkpoint, the matching phase of pistons works, and the traffic moves on once they finish. The first checkpoint works phase 1, the next phase 2.
- **Split** a joint (the Split tool, then tap a white joint) and the beams to its left and right come apart there. That's how the two halves of a drawbridge can meet flush and still open.
- **Mirror** (top left, or M) builds both sides at once: whatever you place or delete on one side happens on the other side too.
- Ramps work too: the motorcycle is fast enough to jump a gap.
- Triangles hold their shape. Squares fold.
- **Select** (S) lets you change what you've built. Drag a box over part of the bridge, then drag it somewhere else. The beams that connect it to the rest stretch to follow, as long as they don't get longer than their material allows. Grab a single joint to move just that one. A joint you drop exactly on another joint joins it. **Copy** and **Paste** make another copy you can put anywhere, **Flip** turns the selection around left to right, and **Delete** removes it. Shift adds to the selection.
- Press **Test**. Turn on **Stress view** to see which beams are close to snapping, and point at a beam (or tap it) to see how hard it's working and whether it's pulling or pushing. Run the test at **¼×, ½×, 1×, 2× or 4×**, and **Pause** to freeze it. After a collapse, the beam that snapped first glows red when you go back to building.
- When a test ends, **Replay** plays the exact same run again, so you can watch it at a different speed or with Stress view on. **Save GIF** films the replay and turns it into an animated GIF you can send to friends. **Share bridge** gives you a code (a link, on the website) that loads your actual bridge on a friend's screen.
- The levels come in three worlds: Red Canyon, Pine Valley and Snowy Peaks.
- You clear a level when every vehicle reaches the flag and the bridge costs no more than the budget. Each level has three stars: get across under budget, don't let a single beam snap, and spend no more than the challenge price.
- Some levels only let you use some materials.
- Drag empty space to look around, and scroll or pinch to zoom.

| Key | Action |
| --- | --- |
| 1–8 | Road, reinforced road, wood, steel, rope, cable, spring, piston |
| 9 | Split tool |
| X | Delete tool |
| S | Select tool |
| M | Mirror on or off |
| Ctrl+C / Ctrl+X / Ctrl+V | Copy / cut / paste what's selected |
| Ctrl+A | Select the whole bridge |
| F | Flip what's selected |
| Delete | Delete what's selected |
| Esc | Cancel a paste, or let go of the selection |
| Right-click | Delete a beam or joint |
| Space | Start or stop the test |
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo |
| 0 | Reset the view |
| S / P (while testing) | Stress view / pause |
| [ / ] (while testing) | Slower / faster |
| M (while testing) | Quarter speed on or off |
| R (after a test) | Replay |
| L / 1 / 2 / 3 (while testing) | Work every piston / work phase 1, 2 or 3 |

Your bridges, your stars, your own levels and cleared levels are saved in your browser.

## Levels

| # | Level | Vehicles | Budget | Challenge |
| --- | --- | --- | --- | --- |
| | **Red Canyon** | | | |
| 1 | Creek Crossing | Car | $2,250 | $1,850 |
| 2 | Wide Ravine | Car | $3,500 | $2,900 |
| 3 | Heavy Hauler | Truck | $4,500 | $3,750 |
| 4 | Up the Hill | Car | $3,750 | $3,200 |
| 5 | Island Hop | Car | $5,000 | $4,300 |
| | **Pine Valley** | | | |
| 6 | School Run | Car, bus | $7,000 | $6,250 |
| 7 | Jump! | Motorcycle | $2,250 | $1,950 |
| 8 | Drawbridge | Car, and a tall ship | $5,000 | $4,600 |
| 9 | Rock Quarry | Dump truck | $7,500 | $6,550 |
| 10 | The Big Gap | Car | $9,500 | $8,150 |
| | **Snowy Peaks** | | | |
| 11 | Convoy | Car, bus, truck | $12,000 | $10,800 |
| 12 | Rope Bridge | Motorcycle, car (road, wood and rope only) | $3,000 | $2,450 |
| 13 | Twin Leaf | Car, and a tall ship | $4,500 | $3,700 |
| 14 | Heavy Load | Truck, dump truck | $8,500 | $7,500 |
| 15 | Lower the Bridge | Car, a moored ship and a checkpoint | $4,000 | $3,200 |
| 16 | Sandbox | Car and truck | No limit | |

## Make your own levels

Open the level menu and press **Make a level**. Set the gap, the height of each side and the water depth, pick the vehicles, a budget and the materials allowed, and tap the map to add anchors, rock pillars, towers and checkpoints. Tick the tall ship to make it a drawbridge level, and pick which world it's in.

**Share code** copies a code like `BB1-eyJ…`. A friend pastes it into **Load** in their level menu to play your level.

Bridge codes start with `BB2-` and go in the same **Load** box. They carry the level (even one you made) and the bridge on it. On the website, **Share bridge** copies a link instead, with the code after the `#`. Opening the link loads the bridge, even in a tab that already has the game open.

## Materials and vehicles

| Material | Cost | Max length | Breaks at |
| --- | --- | --- | --- |
| Road | $100/m | 2 m | 32 kN |
| Reinforced road | $180/m | 2 m | 64 kN |
| Wood | $50/m | 2.5 m | 18 kN |
| Steel | $150/m | 3 m | 55 kN |
| Rope | $25/m | 10 m | 20 kN, pulling only |
| Cable | $60/m | 10 m | 45 kN, pulling only |
| Spring | $80/m | 2.5 m | 30 kN, and very stretchy |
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
| `src/game.js` | Editor, select tool, drawing, replays and GIFs, level maker, sound and menus |
| `src/template.html` | Page layout and styles |
| `build.py` | Inlines everything in `src/` into `index.html` |
| `test.js` | Runs a working bridge for every level, plus lazy ones that should fail (spoilers!) |

## Making changes

1. Edit files in `src/`.
2. Rebuild the game: `python3 build.py`
3. Check every level is still beatable: `node test.js`

The tests build a known-good bridge for each level, run the physics without a screen, and check that it clears the level under budget. They also check that lazy designs still fail: a flat road with no supports, a drawbridge that can't open, or a full bridge on the jump level, which goes over budget. Run them after changing material strengths, vehicle weights or budgets.

### Adding a level

Add an entry to `src/levels.js` with the cliff edges and heights, water level, anchor points, budget, challenge price (`par`) and vehicles (plus optional `pillars`, `towers`, `boat`, `checkpoints`, `mats` and `world`). Then add a working design for it in `test.js` and run the tests. The reference design has to earn all three stars.

## How the physics works

- Every beam is a stiff spring between two pin joints. The solver uses XPBD with "small steps": 120 steps per second, each split into 16 substeps.
- Each beam knows the real force it carries, in newtons. When that force, smoothed over about 60 ms, passes the beam's strength, the beam snaps into two dangling halves.
- Cables and ropes only resist stretching, so they go slack instead of pushing. Springs are about 250 times softer than steel and keep most of their bounce. Pistons change their own length over 1.6 seconds, each phase on its own.
- A split joint becomes two pins in the same spot: one for the beams heading left, one for the beams heading right (straight up or down counts as left).
- Vehicles are soft bodies: wheel points and body points joined by stiff links and springy suspension. The wheels collide with road beams and the ground, and grip through friction to hold their driving speed. That's why a car going over a sharp crest in the road can catch a little air, and why its landing can break a weak bridge.
- Replays don't record what you saw. They record every step size and every Lift press, then run the same physics again from the start, so the replay comes out exactly the same. GIFs are filmed from a replay at 15 frames a second, with a palette built from the first frame plus the bridge's own colours, and only the part of each frame that changed is stored.
- The ship sails along the river toward the camera. As it passes the bridge, its outline has to miss every beam, so the bridge must be lifted out of its way.
