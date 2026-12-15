// Headless tests: reference designs must clear every level (with all three stars); lazy designs must not.
const P = require('./src/physics.js');
const LEVELS = require('./src/levels.js');
const byId = Object.fromEntries(LEVELS.map(l => [l.id, l]));

function Design(level) {
  const d = { joints: [], beams: [] };
  const map = new Map();
  let n = 0;
  const onGrid = v => Math.abs(v / P.GRID - Math.round(v / P.GRID)) < 1e-9;
  function J(x, y) {
    const ai = level.anchors.findIndex(a => Math.abs(a[0] - x) < 1e-9 && Math.abs(a[1] - y) < 1e-9);
    if (ai >= 0) return 'A' + ai;
    if (!onGrid(x) || !onGrid(y)) throw new Error(`off-grid joint ${x},${y}`);
    const k = x.toFixed(3) + ',' + y.toFixed(3);
    if (!map.has(k)) { const id = 'J' + (++n); map.set(k, id); d.joints.push({ id, x, y }); }
    return map.get(k);
  }
  const api = {
    beam(x1, y1, x2, y2, mat, mode, grp) {
      const L = Math.hypot(x2 - x1, y2 - y1);
      if (L > P.MATERIALS[mat].maxLen + 1e-9) throw new Error(`${mat} too long ${L.toFixed(2)} (${x1},${y1})-(${x2},${y2})`);
      if (level.mats && !level.mats.includes(mat)) throw new Error(`${mat} isn't allowed on ${level.id}`);
      const b = { id: 'B' + d.beams.length, a: J(x1, y1), b: J(x2, y2), mat };
      if (mode) b.mode = mode;
      if (grp > 1) b.grp = grp;
      d.beams.push(b);
    },
    path(pts, mat) { for (let i = 0; i + 1 < pts.length; i++) api.beam(...pts[i], ...pts[i + 1], mat); },
    split(x, y) { const id = J(x, y); d.joints.find(j => j.id === id).split = true; },
    design: d
  };
  return api;
}

// Warren truss under a straight road
function warren(D, x0, x1, y, dep, web, chord, road = 'road') {
  const xs = [];
  for (let x = x0; x <= x1 + 1e-9; x += 2) xs.push(x);
  D.path(xs.map(x => [x, y]), road);
  const bot = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const bx = (xs[i] + xs[i + 1]) / 2, by = y - dep;
    bot.push([bx, by]);
    D.beam(xs[i], y, bx, by, web);
    D.beam(bx, by, xs[i + 1], y, web);
  }
  D.path(bot, chord);
  return bot;
}

// One leaf of a drawbridge: hinged at (x0, 0), tip at xTip, lifted by a piston from (x0, -4)
function leaf(D, x0, xTip, s) {
  const R = [[x0, 0], [x0 + 2 * s, 0], [xTip, 0]];
  const B = [[x0 + s, -1.5], [x0 + 3 * s, -1.5]];
  D.path(R, 'road');
  D.beam(...R[0], ...B[0], 'steel'); D.beam(...B[0], ...R[1], 'steel');
  D.beam(...R[1], ...B[1], 'steel'); D.beam(...B[1], ...R[2], 'steel');
  D.beam(...B[0], ...B[1], 'steel');
  D.beam(x0, -4, ...B[0], 'hydro', 'push');
}

const solutions = {
  creek(L) {
    const D = Design(L);
    const b = warren(D, -4, 4, 0, 1, 'wood', 'wood');
    D.beam(...b[0], -4, -2, 'wood'); D.beam(...b[b.length - 1], 4, -2, 'wood');
    return D.design;
  },
  ravine(L) {
    const D = Design(L);
    const b = warren(D, -6, 6, 0, 1.5, 'wood', 'wood');
    D.beam(...b[0], -6, -2, 'wood'); D.beam(...b[b.length - 1], 6, -2, 'wood');
    return D.design;
  },
  hauler(L) {
    const D = Design(L);
    D.path([[-5, 0], [-3, 0], [-1, 0], [1, 0], [3, 0], [5, 0]], 'road');
    const bot = [[-4, -2], [-2, -2], [0, -2], [2, -2], [4, -2]];
    const top = [-5, -3, -1, 1, 3, 5];
    bot.forEach(([bx, by], i) => {
      const end = i === 0 || i === bot.length - 1;
      D.beam(top[i], 0, bx, by, end ? 'steel' : 'wood');
      D.beam(bx, by, top[i + 1], 0, end ? 'steel' : 'wood');
    });
    D.path(bot, 'wood');
    D.beam(-4, -2, -5, -2, 'wood'); D.beam(4, -2, 5, -2, 'wood');
    D.beam(-4, -2, -5, -4, 'wood'); D.beam(4, -2, 5, -4, 'wood');
    return D.design;
  },
  hill(L) {
    const D = Design(L);
    const R = [[-6, -1], [-4.5, -0.5], [-3, 0], [-1.5, 0.5], [0, 1], [2, 1], [4, 1], [6, 1]];
    const Bt = [[-5, -2.5], [-3.5, -2], [-2, -1.5], [-0.5, -1], [1, -0.5], [3, -0.5], [5, -0.5]];
    D.path(R, 'road');
    for (let i = 0; i < Bt.length; i++) { D.beam(...R[i], ...Bt[i], 'wood'); D.beam(...Bt[i], ...R[i + 1], 'wood'); }
    D.path(Bt, 'wood');
    D.beam(...Bt[0], -6, -3, 'wood'); D.beam(...Bt[Bt.length - 1], 6, -1, 'wood');
    return D.design;
  },
  island(L) {
    const D = Design(L);
    const l = warren(D, -9, -1, 0, 1.5, 'wood', 'wood');
    const r = warren(D, 1, 9, 0, 1.5, 'wood', 'wood');
    D.beam(-1, 0, 1, 0, 'road');
    D.beam(...l[0], -9, -2, 'wood'); D.beam(...l[l.length - 1], -1, -2, 'wood');
    D.beam(...r[0], 1, -2, 'wood'); D.beam(...r[r.length - 1], 9, -2, 'wood');
    D.beam(-1, -2, -1, 0, 'wood'); D.beam(1, -2, 1, 0, 'wood');
    return D.design;
  },
  school(L) {
    const D = Design(L);
    const l = warren(D, -7, -1, 0, 1.5, 'steel', 'wood');
    const r = warren(D, 1, 7, 0, 1.5, 'steel', 'wood');
    D.beam(-1, 0, 1, 0, 'road');
    D.beam(...l[0], -7, -2, 'wood'); D.beam(...l[l.length - 1], -1, -3, 'wood');
    D.beam(...r[0], 1, -3, 'wood'); D.beam(...r[r.length - 1], 7, -2, 'wood');
    D.beam(-1, -3, -1, 0, 'steel'); D.beam(1, -3, 1, 0, 'steel');
    return D.design;
  },
  jump(L) {
    const D = Design(L);
    const R = [[-6, 1], [-4.5, 1.5], [-3, 2], [-1.5, 2.5]];
    D.path(R, 'road');
    D.path([[-6, -1], [-4.5, -0.5], [-3, 0]], 'wood');
    D.beam(-6, 1, -4.5, -0.5, 'wood'); D.beam(-4.5, -0.5, -4.5, 1.5, 'wood');
    D.beam(-4.5, 1.5, -3, 0, 'wood'); D.beam(-3, 0, -3, 2, 'wood');
    D.beam(-3, 0, -1.5, 2.5, 'steel');
    D.beam(-6, -3, -4.5, -0.5, 'steel');
    return D.design;
  },
  draw(L) {
    const D = Design(L);
    leaf(D, -4, -0.5, 1);
    leaf(D, 4, 0, -1);
    return D.design;
  },
  quarry(L) {
    const D = Design(L);
    D.path([[-5, 0], [-3, 0], [-1, 0], [1, 0], [3, 0], [5, 0]], 'road');
    const bot = [[-4, -2], [-2, -2], [0, -2], [2, -2], [4, -2]];
    const top = [-5, -3, -1, 1, 3, 5];
    bot.forEach(([bx, by], i) => { D.beam(top[i], 0, bx, by, 'steel'); D.beam(bx, by, top[i + 1], 0, 'steel'); });
    D.path(bot, 'steel');
    D.beam(-4, -2, -5, -2, 'steel'); D.beam(4, -2, 5, -2, 'steel');
    D.beam(-4, -2, -5, -4, 'steel'); D.beam(4, -2, 5, -4, 'steel');
    return D.design;
  },
  gap(L) {
    const D = Design(L);
    const b = warren(D, -11, 11, 0, 1.5, 'wood', 'wood');
    D.beam(...b[0], -11, -2, 'wood'); D.beam(...b[b.length - 1], 11, -2, 'wood');
    for (const x of [-9, -7, -5]) D.beam(-12, 6, x, 0, 'cable');
    for (const x of [9, 7, 5]) D.beam(12, 6, x, 0, 'cable');
    return D.design;
  },
  convoy(L) {
    const D = Design(L);
    const l = warren(D, -9, -1, 0, 1.5, 'steel', 'wood');
    const r = warren(D, 1, 9, 0, 1.5, 'steel', 'wood');
    D.beam(-1, 0, 1, 0, 'road');
    D.beam(...l[0], -9, -2, 'wood'); D.beam(...l[l.length - 1], -1, -3, 'wood');
    D.beam(...r[0], 1, -3, 'wood'); D.beam(...r[r.length - 1], 9, -2, 'wood');
    D.beam(-1, -3, -1, 0, 'steel'); D.beam(1, -3, 1, 0, 'steel');
    for (const x of [-7, -5, -3]) D.beam(-10, 6, x, 0, 'cable');
    for (const x of [7, 5, 3]) D.beam(10, 6, x, 0, 'cable');
    return D.design;
  },
  rope(L) {
    // a rope strung between the tower tops, with the road hung from it
    const D = Design(L);
    D.path([-8, -6, -4, -2, 0, 2, 4, 6, 8].map(x => [x, 0]), 'road');
    const top = [[-6, 3], [-4, 2], [-2, 1.5], [0, 1], [2, 1.5], [4, 2], [6, 3]];
    D.path([[-9, 5], ...top, [9, 5]], 'rope');
    for (const [x, y] of top) D.beam(x, y, x, 0, 'rope');
    return D.design;
  },
  twin(L) {
    const D = Design(L);
    twinLeaf(D, 1); twinLeaf(D, -1);
    D.split(0, 0);
    return D.design;
  },
  heavy(L) {
    const D = Design(L);
    stayed(D, 'rroad');
    return D.design;
  },
  lower(L) {
    const D = Design(L);
    raisedLeaf(D, 1); raisedLeaf(D, -1);
    return D.design;
  }
};

// Twin Leaf: one half of the bridge, hinged at the cliff, lifted by a piston from below; s = 1 left, -1 right
function twinLeaf(D, s, road = 'road') {
  const p = (x, y) => [s * x, y];
  const R = [p(-5, 0), p(-3, 0), p(-1, 0), p(0, 0)], B = [p(-4, -1.5), p(-2, -1.5)];
  D.path(R, road);
  D.beam(...R[0], ...B[0], 'wood'); D.beam(...B[0], ...R[1], 'wood'); D.beam(...R[1], ...B[1], 'wood'); D.beam(...B[1], ...R[2], 'wood');
  D.beam(...B[1], ...R[3], 'wood');
  D.path(B, 'steel');
  D.beam(...p(-5, -4), ...p(-4, -1.5), 'hydro');
}
// Heavy Load: road hung from both levels of each tower
function stayed(D, road) {
  const xs = [-7, -5, -3, -1, 1, 3, 5, 7];
  D.path(xs.map(x => [x, 0]), road);
  for (const x of xs.slice(1, -1)) {
    const tx = x < 0 ? -8 : 8;
    D.beam(tx, 6, x, 0, 'cable');
    if (Math.abs(x) < 6) D.beam(tx, 3, x, 0, 'cable');
  }
}
// Lower the Bridge: half a bridge built raised at 45 degrees, lowered by a pull piston at the checkpoint
function raisedLeaf(D, s, piston = true) {
  const p = (x, y) => [s * x, y];
  const R = [p(-4, 0), p(-3, 1), p(-2, 2), p(-1, 3)], B = [p(-3, 0), p(-2, 1), p(-1, 2)];
  D.path(R, 'road');
  D.beam(...R[0], ...B[0], 'wood'); D.beam(...B[0], ...R[1], 'wood'); D.beam(...R[1], ...B[1], 'wood');
  D.beam(...B[1], ...R[2], 'wood'); D.beam(...R[2], ...B[2], 'wood'); D.beam(...B[2], ...R[3], 'wood');
  D.path(B, 'steel');
  if (piston) D.beam(...p(-4, -1.5), ...B[0], 'hydro', 'pull');
}

const lazy = {
  'creek: flat road only'(L) { const D = Design(L); D.path([[-4, 0], [-2, 0], [0, 0], [2, 0], [4, 0]], 'road'); return D.design; },
  'hauler: all wood'(L) {
    const D = Design(L); const b = warren(D, -5, 5, 0, 2, 'wood', 'wood');
    D.beam(...b[0], -5, -2, 'wood'); D.beam(...b[b.length - 1], 5, -2, 'wood'); return D.design;
  },
  'gap: truss without cables'(L) {
    const D = Design(L); const b = warren(D, -11, 11, 0, 1.5, 'wood', 'wood');
    D.beam(...b[0], -11, -2, 'wood'); D.beam(...b[b.length - 1], 11, -2, 'wood'); return D.design;
  },
  'creek: nothing built'(L) { return Design(L).design; },
  'school: all-wood island design'(L) {
    const D = Design(L);
    const l = warren(D, -7, -1, 0, 1.5, 'wood', 'wood'), r = warren(D, 1, 7, 0, 1.5, 'wood', 'wood');
    D.beam(-1, 0, 1, 0, 'road');
    D.beam(...l[0], -7, -2, 'wood'); D.beam(...l[l.length - 1], -1, -3, 'wood');
    D.beam(...r[0], 1, -3, 'wood'); D.beam(...r[r.length - 1], 7, -2, 'wood');
    D.beam(-1, -3, -1, 0, 'steel'); D.beam(1, -3, 1, 0, 'steel');
    return D.design;
  },
  'jump: a whole bridge (over budget)'(L) {
    const D = Design(L);
    const R = [[-6, 1], [-4, 1], [-2, 1], [-0.5, 0.5], [1, 0], [2.5, -0.5], [4, -1], [6, -1]];
    D.path(R, 'road');
    const B = [[-5, -0.5], [-3, -0.5], [-1, -1], [1, -1.5], [3, -2], [5, -2.5]];
    D.beam(...R[0], ...B[0], 'wood'); D.beam(...B[0], ...R[1], 'wood'); D.beam(...R[1], ...B[1], 'wood'); D.beam(...B[1], ...R[2], 'wood');
    D.beam(...R[2], ...B[2], 'wood'); D.beam(...B[2], ...R[3], 'wood'); D.beam(...R[3], ...B[3], 'wood'); D.beam(...B[3], ...R[4], 'wood');
    D.beam(...R[5], ...B[4], 'wood'); D.beam(...B[3], ...R[5], 'wood'); D.beam(...B[4], ...R[6], 'wood'); D.beam(...R[6], ...B[5], 'wood'); D.beam(...B[5], ...R[7], 'wood');
    D.path(B, 'wood'); D.beam(...B[0], -6, -1, 'wood'); D.beam(...B[5], 6, -3, 'wood');
    return D.design;
  },
  'draw: fixed bridge, no hydraulics'(L) {
    const D = Design(L); const b = warren(D, -4, 4, 0, 1, 'wood', 'wood');
    D.beam(...b[0], -4, -2, 'wood'); D.beam(...b[b.length - 1], 4, -2, 'wood'); return D.design;
  },
  'quarry: the truck-level bridge'(L) { return solutions.hauler(L); },
  'rope: wood truss, no ropes'(L) {
    const D = Design(L); const b = warren(D, -8, 8, 0, 1.5, 'wood', 'wood');
    D.beam(...b[0], -8, -2, 'wood'); D.beam(...b[b.length - 1], 8, -2, 'wood'); return D.design;
  },
  'twin: halves joined in the middle'(L) { const D = Design(L); twinLeaf(D, 1); twinLeaf(D, -1); return D.design; },
  'heavy: plain road'(L) { const D = Design(L); stayed(D, 'road'); return D.design; },
  'lower: built flat'(L) { return solutions.creek({ ...L, anchors: L.anchors }); },
  'lower: raised, no pistons'(L) { const D = Design(L); raisedLeaf(D, 1, false); raisedLeaf(D, -1, false); return D.design; }
};

function run(level, design) {
  const w = new P.World(level, design);
  const t0 = Date.now();
  while (w.status === 'running') w.step();
  const after = w.time + 1.5;               // keep going a little: does it stay up?
  while (w.time < after) w.step();
  const mb = w.maxBeam;
  return {
    status: w.status, reason: w.reason, t: w.endTime.toFixed(1),
    peak: w.maxStress.toFixed(2), peakMat: mb ? mb.key : '-', broke: w.broke,
    cost: P.designCost(level, design), budget: level.budget, ms: Date.now() - t0
  };
}

const only = process.argv[2];
let bad = 0;
console.log('--- reference designs (must clear the level) ---');
for (const [id, fn] of Object.entries(solutions)) {
  if (only && !id.includes(only)) continue;
  const L = byId[id], r = run(L, fn(L));
  // every star must be within reach: across, under budget, under the challenge price, nothing broken
  const ok = r.status === 'success' && r.cost <= L.budget && (L.par == null || r.cost <= L.par) && r.broke === 0;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id.padEnd(8)} ${r.status}${r.reason ? '/' + r.reason : ''} t=${r.t}s peak=${r.peak} (${r.peakMat}) broke=${r.broke} cost=$${r.cost}/${r.budget} par=${L.par} sim=${r.ms}ms`);
}
console.log('--- lazy designs (must not clear the level) ---');
for (const [name, fn] of Object.entries(lazy)) {
  const id = name.split(':')[0];
  if (only && !id.includes(only)) continue;
  const L = byId[id], r = run(L, fn(L));
  const ok = r.status !== 'success' || r.cost > L.budget;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name.padEnd(36)} ${r.status}${r.reason ? '/' + r.reason : ''} t=${r.t}s peak=${r.peak} (${r.peakMat}) broke=${r.broke} cost=$${r.cost}`);
}
console.log('--- replays (running the same steps again must give the same run) ---');
// The game records each step size (slow motion takes smaller steps) and when Lift was pressed, then replays them.
for (const id of ['draw', 'convoy', 'lower']) {
  if (only && !id.includes(only)) continue;
  const L = byId[id], design = solutions[id](L), steps = [], presses = [];
  const live = new P.World(L, design);
  for (let n = 0; live.status === 'running' || live.time < live.endTime + 1; n++) {
    const d = live.dt * (n % 700 < 200 ? 0.25 : 1);          // a stretch of slow motion now and then
    if (n === 900) { live.toggleHydraulics(); presses.push([n, -1]); }
    live.step(d); steps.push(d);
  }
  const again = new P.World(L, design);
  let k = 0;
  steps.forEach((d, n) => { while (k < presses.length && presses[k][0] <= n) { again.toggleHydraulics(presses[k][1] < 0 ? undefined : presses[k][1]); k++; } again.step(d); });
  const same = live.status === again.status && live.endTime === again.endTime && live.broke === again.broke &&
    live.nodes.every((q, i) => q.x === again.nodes[i].x && q.y === again.nodes[i].y);
  if (!same) bad++;
  console.log(`${same ? 'PASS' : 'FAIL'} ${id.padEnd(8)} ${steps.length} steps, ${live.status} at t=${live.endTime.toFixed(2)}s, replayed exactly: ${same}`);
}
console.log(bad ? `${bad} problem(s)` : 'all good');
process.exitCode = bad ? 1 : 0;
