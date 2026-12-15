/* Bridge Builder levels. Coordinates in metres, y up. Anchors are the fixed red bolts.
   par is the challenge price for the third star. mats limits the materials a level allows.
   checkpoints are x positions where traffic stops while a phase of pistons works.
   boat.start puts the ship somewhere else on the river; boat.auto false means it won't work your pistons.
   world picks the scenery: Red Canyon (the default), Pine Valley or Snowy Peaks. */
(function (root) {
  'use strict';
  var LEVELS = [
    {
      id: 'creek', name: 'Creek Crossing',
      hint: 'Drag from a red anchor to lay road all the way across. A flat road sags and snaps, so brace it with triangles underneath.',
      left: { edge: -4, top: 0 }, right: { edge: 4, top: 0 }, water: -5,
      anchors: [[-4, 0], [4, 0], [-4, -2], [4, -2]],
      budget: 2250, par: 1850, vehicles: ['car']
    },
    {
      id: 'ravine', name: 'Wide Ravine',
      hint: 'A longer gap and a tighter budget. Deeper triangles carry more load for the same wood.',
      left: { edge: -6, top: 0 }, right: { edge: 6, top: 0 }, water: -6,
      anchors: [[-6, 0], [6, 0], [-6, -2], [6, -2], [-6, -4], [6, -4]],
      budget: 3500, par: 2900, vehicles: ['car']
    },
    {
      id: 'hauler', name: 'Heavy Hauler',
      hint: 'This truck weighs over three times as much as the car. Steel costs more but holds far more, so use it where the stress runs red.',
      left: { edge: -5, top: 0 }, right: { edge: 5, top: 0 }, water: -6,
      anchors: [[-5, 0], [5, 0], [-5, -2], [5, -2], [-5, -4], [5, -4]],
      budget: 4500, par: 3750, vehicles: ['truck']
    },
    {
      id: 'hill', name: 'Up the Hill',
      hint: 'The far side sits 2 m higher. Climb in small steps and keep the slope gentle.',
      left: { edge: -6, top: -1 }, right: { edge: 6, top: 1 }, water: -6,
      anchors: [[-6, -1], [6, 1], [-6, -3], [6, -1]],
      budget: 3750, par: 3200, vehicles: ['car']
    },
    {
      id: 'island', name: 'Island Hop',
      hint: 'Build down to the rock in the middle and let it carry part of the load.',
      left: { edge: -9, top: 0 }, right: { edge: 9, top: 0 }, water: -6,
      pillars: [{ x: 0, hw: 1, top: -2 }],
      anchors: [[-9, 0], [9, 0], [-9, -2], [9, -2], [-1, -2], [1, -2]],
      budget: 5000, par: 4300, vehicles: ['car']
    },
    {
      id: 'school', name: 'School Run', world: 'pine',
      hint: 'A school bus is long and heavy. Lean on the rock in the middle, and use steel where the wood turns red.',
      left: { edge: -7, top: 0 }, right: { edge: 7, top: 0 }, water: -6,
      pillars: [{ x: 0, hw: 1, top: -3 }],
      anchors: [[-7, 0], [7, 0], [-7, -2], [7, -2], [-1, -3], [1, -3]],
      budget: 7000, par: 6250, vehicles: ['car', 'bus']
    },
    {
      id: 'jump', name: 'Jump!', world: 'pine',
      hint: 'There’s no money for a whole bridge. The motorcycle is fast, so build a ramp and let it fly across.',
      left: { edge: -6, top: 1 }, right: { edge: 6, top: -1 }, water: -6,
      anchors: [[-6, 1], [6, -1], [-6, -1], [-6, -3], [6, -3]],
      budget: 2250, par: 1950, vehicles: ['moto']
    },
    {
      id: 'draw', name: 'Drawbridge', world: 'pine',
      hint: 'A tall ship is coming down the river. Hydraulic pistons push when it gets close and pull back once it has passed, so build halves that swing up out of its way.',
      left: { edge: -4, top: 0 }, right: { edge: 4, top: 0 }, water: -5,
      anchors: [[-4, 0], [4, 0], [-4, -2], [4, -2], [-4, -4], [4, -4]],
      budget: 5000, par: 4600, vehicles: ['car'], boat: { mast: 5.8 }
    },
    {
      id: 'quarry', name: 'Rock Quarry', world: 'pine',
      hint: 'Six tonnes of rock in one truck. Go deep, go steel, and use every anchor you have.',
      left: { edge: -5, top: 0 }, right: { edge: 5, top: 0 }, water: -6,
      anchors: [[-5, 0], [5, 0], [-5, -2], [5, -2], [-5, -4], [5, -4]],
      budget: 7500, par: 6550, vehicles: ['dump']
    },
    {
      id: 'gap', name: 'The Big Gap', world: 'pine',
      hint: 'Too far for wood alone. Hang the road from the tower tops with cables. Cables can pull but never push.',
      left: { edge: -11, top: 0 }, right: { edge: 11, top: 0 }, water: -7,
      towers: [{ x: -12, top: 6 }, { x: 12, top: 6 }],
      anchors: [[-11, 0], [11, 0], [-11, -2], [11, -2], [-12, 6], [12, 6]],
      budget: 9500, par: 8150, vehicles: ['car']
    },
    {
      id: 'convoy', name: 'Convoy', world: 'snow',
      hint: 'A car, a bus and a truck, one after another. Every bit of the bridge gets tested, so plan for the heaviest.',
      left: { edge: -9, top: 0 }, right: { edge: 9, top: 0 }, water: -7,
      pillars: [{ x: 0, hw: 1, top: -3 }],
      towers: [{ x: -10, top: 6 }, { x: 10, top: 6 }],
      anchors: [[-9, 0], [9, 0], [-9, -2], [9, -2], [-1, -3], [1, -3], [-10, 6], [10, 6]],
      budget: 12000, par: 10800, vehicles: ['car', 'bus', 'truck']
    },
    {
      id: 'rope', name: 'Rope Bridge', world: 'snow',
      hint: 'Rope is cheap and long, but it can only pull and it snaps under big loads. String a rope between the towers and hang the road from it, like a real suspension bridge.',
      left: { edge: -8, top: 0 }, right: { edge: 8, top: 0 }, water: -7,
      towers: [{ x: -9, top: 5 }, { x: 9, top: 5 }],
      anchors: [[-8, 0], [8, 0], [-8, -2], [8, -2], [-9, 5], [9, 5]],
      budget: 3000, par: 2450, vehicles: ['moto', 'car'], mats: ['road', 'wood', 'rope']
    },
    {
      id: 'twin', name: 'Twin Leaf', world: 'snow',
      hint: 'Two halves that meet in the middle. Pick the Split tool and tap the middle joint, so the halves can part for the ship and then meet again flush for the car.',
      left: { edge: -5, top: 0 }, right: { edge: 5, top: 0 }, water: -5,
      anchors: [[-5, 0], [5, 0], [-5, -2], [5, -2], [-5, -4], [5, -4]],
      budget: 4500, par: 3700, vehicles: ['car'], boat: { mast: 5.8 }
    },
    {
      id: 'heavy', name: 'Heavy Load', world: 'snow',
      hint: 'The river is too shallow for a deep truss, so hang the road from the towers. Plain road crumples under a dump truck. Reinforced road costs more, but it holds twice as much.',
      left: { edge: -7, top: 0 }, right: { edge: 7, top: 0 }, water: -2,
      towers: [{ x: -8, top: 6 }, { x: 8, top: 6 }],
      anchors: [[-7, 0], [7, 0], [-7, -1.5], [7, -1.5], [-8, 6], [8, 6], [-8, 3], [8, 3]],
      budget: 8500, par: 7500, vehicles: ['truck', 'dump']
    },
    {
      id: 'lower', name: 'Lower the Bridge', world: 'snow',
      hint: 'A ship is moored right where the bridge goes, and it sails off when you press Test. Build the bridge raised so it misses the ship. The car stops at the checkpoint flag, and that is when phase 1 pistons work, so use them to lower the bridge. Try pull pistons from the cliff.',
      left: { edge: -4, top: 0 }, right: { edge: 4, top: 0 }, water: -5,
      anchors: [[-4, 0], [4, 0], [-4, -1.5], [4, -1.5], [-4, -3], [4, -3]],
      budget: 4000, par: 3200, vehicles: ['car'], boat: { mast: 5.8, start: 0, auto: false }, checkpoints: [-4.5]
    },
    {
      id: 'sandbox', name: 'Sandbox',
      hint: 'No budget, no rules. Build something wild for the car and the truck. Every material is here. Press Lift while testing to work the pistons, one phase at a time if you like.',
      left: { edge: -8, top: 0 }, right: { edge: 8, top: 0 }, water: -7,
      towers: [{ x: -9, top: 5 }, { x: 9, top: 5 }],
      anchors: [[-8, 0], [8, 0], [-8, -2], [8, -2], [-8, -4], [8, -4], [-9, 5], [9, 5]],
      budget: Infinity, vehicles: ['car', 'truck']
    }
  ];
  root.BridgeLevels = LEVELS;
  if (typeof module === 'object' && module.exports) module.exports = LEVELS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
