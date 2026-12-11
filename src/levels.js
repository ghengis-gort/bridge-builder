/* Bridge Builder levels. Coordinates in metres, y up. Anchors are the fixed red bolts. */
(function (root) {
  'use strict';
  var LEVELS = [
    {
      id: 'creek', name: 'Creek Crossing',
      hint: 'Drag from a red anchor to lay road all the way across. A flat road sags and snaps, so brace it with triangles underneath.',
      left: { edge: -4, top: 0 }, right: { edge: 4, top: 0 }, water: -5,
      anchors: [[-4, 0], [4, 0], [-4, -2], [4, -2]],
      budget: 2250, vehicles: ['car']
    },
    {
      id: 'ravine', name: 'Wide Ravine',
      hint: 'A longer gap and a tighter budget. Deeper triangles carry more load for the same wood.',
      left: { edge: -6, top: 0 }, right: { edge: 6, top: 0 }, water: -6,
      anchors: [[-6, 0], [6, 0], [-6, -2], [6, -2], [-6, -4], [6, -4]],
      budget: 3500, vehicles: ['car']
    },
    {
      id: 'hauler', name: 'Heavy Hauler',
      hint: 'This truck weighs over three times as much as the car. Steel costs more but holds far more, so use it where the stress runs red.',
      left: { edge: -5, top: 0 }, right: { edge: 5, top: 0 }, water: -6,
      anchors: [[-5, 0], [5, 0], [-5, -2], [5, -2], [-5, -4], [5, -4]],
      budget: 4500, vehicles: ['truck']
    },
    {
      id: 'hill', name: 'Up the Hill',
      hint: 'The far side sits 2 m higher. Climb in small steps and keep the slope gentle.',
      left: { edge: -6, top: -1 }, right: { edge: 6, top: 1 }, water: -6,
      anchors: [[-6, -1], [6, 1], [-6, -3], [6, -1]],
      budget: 3750, vehicles: ['car']
    },
    {
      id: 'island', name: 'Island Hop',
      hint: 'Build down to the rock in the middle and let it carry part of the load.',
      left: { edge: -9, top: 0 }, right: { edge: 9, top: 0 }, water: -6,
      pillars: [{ x: 0, hw: 1, top: -2 }],
      anchors: [[-9, 0], [9, 0], [-9, -2], [9, -2], [-1, -2], [1, -2]],
      budget: 5000, vehicles: ['car']
    },
    {
      id: 'gap', name: 'The Big Gap',
      hint: 'Too far for wood alone. Hang the road from the tower tops with cables. Cables can pull but never push.',
      left: { edge: -11, top: 0 }, right: { edge: 11, top: 0 }, water: -7,
      towers: [{ x: -12, top: 6 }, { x: 12, top: 6 }],
      anchors: [[-11, 0], [11, 0], [-11, -2], [11, -2], [-12, 6], [12, 6]],
      budget: 9500, vehicles: ['car']
    },
    {
      id: 'sandbox', name: 'Sandbox',
      hint: 'No budget, no rules. Build something wild for the car and the truck.',
      left: { edge: -8, top: 0 }, right: { edge: 8, top: 0 }, water: -7,
      towers: [{ x: -9, top: 5 }, { x: 9, top: 5 }],
      anchors: [[-8, 0], [8, 0], [-8, -2], [8, -2], [-8, -4], [8, -4], [-9, 5], [9, 5]],
      budget: Infinity, vehicles: ['car', 'truck']
    }
  ];
  root.BridgeLevels = LEVELS;
  if (typeof module === 'object' && module.exports) module.exports = LEVELS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
