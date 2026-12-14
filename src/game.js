(() => {
'use strict';
const P = window.BridgePhysics, LEVELS = window.BridgeLevels;
const M = P.MATERIALS, VS = P.VEHICLES, GRID = P.GRID, RH = P.ROAD_HALF;
const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d'), stage = $('stage');
const KEY = 'bridge-builder:v1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const darkQ = matchMedia('(prefers-color-scheme: dark)');

const DAY = {
  skyTop: '#2f86d6', skyLow: '#a6d8f2', sun: '#fff3c2', glow: 'rgba(255,238,176,',
  far: '#eec3ab', mid: '#dda081', midLow: '#b8694a', cloud: 'rgba(255,255,255,0.92)',
  rock: '#c4623a', rockDark: '#9d4627', rockLite: '#e8996a', rockShade: '#7e3519',
  scrub: '#7f9c3d', scrubDark: '#5c7829', dirt: '#8d5a33',
  waterTop: '#2b96b8', waterLow: '#0e4a63', waterLite: '#d2f2fb',
  grid: 'rgba(255,255,255,0.62)', windows: '#cfe9f7', cable: '#26292e'
};
const NIGHT = {
  skyTop: '#07112a', skyLow: '#2b416b', sun: '#f4f1e2', glow: 'rgba(190,210,255,',
  far: '#3c4166', mid: '#33304c', midLow: '#231c2c', cloud: 'rgba(160,175,215,0.22)',
  rock: '#713625', rockDark: '#57281a', rockLite: '#9a573c', rockShade: '#3f1c0e',
  scrub: '#3e5427', scrubDark: '#2b3a1b', dirt: '#4a2f1c',
  waterTop: '#1a546f', waterLow: '#051b28', waterLite: '#7cc0db',
  grid: 'rgba(205,218,255,0.5)', windows: '#2b3b57', cable: '#d3d8e0'
};
const PAINT = '#ffc52e', RED = '#e5483b', GREEN = '#43d675';
const STYLE = {
  road:   { fill: '#3b3e45', edge: '#17191c', lite: '#5d626b', w: 0.26 },
  rroad:  { fill: '#34373e', edge: '#121417', lite: '#5d626b', w: 0.3, under: '#9bb0c4' },
  wood:   { fill: '#d39a5a', edge: '#6a3f1d', lite: '#f3c48d', w: 0.16 },
  steel:  { fill: '#a3b8cc', edge: '#3c4b5a', lite: '#eef5fb', w: 0.15 },
  rope:   { fill: '#c9a46a', edge: '#6b4a22', lite: '#ecd3a2', w: 0.07 },
  cable:  { fill: '#26292e', edge: '#26292e', lite: '#26292e', w: 0.055 },
  spring: { fill: '#9ad94a', edge: '#2f4a12', lite: '#d4f5a8', w: 0.2 },
  hydro:  { fill: '#c9452e', edge: '#4a1a10', lite: '#f19a86', w: 0.22, rod: '#dfe6ee' }
};
const MATS = ['road', 'rroad', 'wood', 'steel', 'rope', 'cable', 'spring', 'hydro'];
const TOOLS = MATS.concat(['split', 'erase']);
const PHASE_COL = ['#d0452e', '#2f7fe0', '#a05ad8'];     // piston phases 1-3
const TIPS = {
  rroad: 'Reinforced road: drivable like road, twice as strong, and pricier.',
  rope: 'Rope is cheap and reaches far, but it only pulls and snaps sooner than cable.',
  cable: 'Cable only pulls. It goes slack instead of pushing.',
  spring: 'Springs squash and stretch, then bounce back. Good for soaking up bumps.',
  hydro: 'Pistons push out when they work. Tap one to make it pull, or to put it in phase 2 or 3.',
  split: 'Tap a joint to split it. The beams to its left and right come apart there. Tap again to join.'
};
const VEH_KEYS = ['car', 'truck', 'bus', 'moto', 'dump'];
const DEPTH = 24;   // how far the camera sits from the bridge, for the ship's perspective (m)

const S = {
  li: 0, L: LEVELS[0], cid: null, design: { joints: [], beams: [] }, jm: new Map(), nid: 1,
  tool: 'road', mode: 'build', world: null, acc: 0,
  hist: [], fut: [], hover: null, drag: null, erasing: 0,
  stress: false, slow: false, paused: false, sound: true, mirror: false,
  save: { li: 0, cid: null, done: {}, stars: {}, designs: {}, custom: [], sound: true, mirror: false },
  parts: [], shake: 0, endAt: 0, shown: false, snap: null, pop: null, cpFlash: [],
  v: { s: 30, ox: 0, oy: 0, w: 1, h: 1, dpr: 1 }, base: null, scene: null, night: false,
  ptrs: new Map(), gesture: null, edit: null
};

/* ---------- small helpers ---------- */
const money = n => n === Infinity ? 'no limit' : '$' + Math.round(n).toLocaleString('en-US');
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const snap = v => Math.round(v / GRID) * GRID;
const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
function rng(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function seedOf(s) { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
const hex = c => { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
function mix(a, b, t) { const A = hex(a), B = hex(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ')'; }
function stressCol(t) {
  t = clamp(t, 0, 1);
  return t < 0.5 ? mix('#7ab6ec', PAINT, t / 0.5) : mix(PAINT, RED, (t - 0.5) / 0.5);
}
function show(id) { $(id).hidden = false; }
function hide(id) { $(id).hidden = true; }
let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 2600);
}
function vehName(k) { return VS[k] ? VS[k].name : k; }
function whoText(list) {
  return list.length > 2 ? 'All ' + list.length + ' vehicles' : list.length === 2 ? 'Both vehicles' : 'The ' + vehName(list[0]).toLowerCase();
}

/* ---------- saving ---------- */
function readSave() {
  try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return d && typeof d === 'object' ? d : null; }
  catch (e) { return null; }
}
function writeSave() { try { localStorage.setItem(KEY, JSON.stringify(S.save)); } catch (e) { /* storage unavailable */ } }
const allowed = (L, k) => !!M[k] && (!L.mats || L.mats.includes(k));
function cleanDesign(d, L) {
  if (!d || !Array.isArray(d.joints) || !Array.isArray(d.beams)) return null;
  const joints = d.joints
    .filter(j => j && /^J\d+$/.test(j.id) && isFinite(j.x) && isFinite(j.y))
    .map(j => { const o = { id: j.id, x: +j.x, y: +j.y }; if (j.split) o.split = true; return o; });
  const ids = new Set(joints.map(j => j.id));
  L.anchors.forEach((a, i) => ids.add('A' + i));
  const beams = d.beams
    .filter(b => b && /^B\d+$/.test(b.id) && ids.has(b.a) && ids.has(b.b) && b.a !== b.b && allowed(L, b.mat))
    .map(b => {
      const o = { id: b.id, a: b.a, b: b.b, mat: b.mat };
      if (b.mat === 'hydro') { if (b.mode === 'pull') o.mode = 'pull'; if (b.grp === 2 || b.grp === 3) o.grp = b.grp; }
      return o;
    });
  const used = new Set();
  beams.forEach(b => { used.add(b.a); used.add(b.b); });
  return { joints: joints.filter(j => used.has(j.id)), beams };
}

/* ---------- levels you make ---------- */
const newParams = () => ({ name: '', gap: 12, lh: 0, rh: 0, depth: 6, budget: null, veh: ['car'], ship: false, anchors: [], pillars: [], towers: [], cps: [], mats: null });
function cleanParams(p) {
  if (!p || typeof p !== 'object') return null;
  const num = (v, a, b, d) => { v = +v; return isFinite(v) ? clamp(v, a, b) : d; };
  const pts = (arr, max) => Array.isArray(arr)
    ? arr.filter(q => Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])).slice(0, max).map(q => [snap(clamp(+q[0], -40, 40)), snap(clamp(+q[1], -20, 20))])
    : [];
  const veh = Array.isArray(p.veh) ? p.veh.filter(k => VEH_KEYS.includes(k)).slice(0, 4) : [];
  let mats = Array.isArray(p.mats) ? MATS.filter(k => p.mats.includes(k)) : null;
  if (mats && !mats.includes('road') && !mats.includes('rroad')) mats.unshift('road');
  if (mats && mats.length === MATS.length) mats = null;
  const cps = Array.isArray(p.cps) ? [...new Set(p.cps.filter(x => isFinite(x)).map(x => snap(clamp(+x, -40, 40))))].sort((a, b) => a - b).slice(0, 3) : [];
  return {
    name: String(p.name == null ? '' : p.name).slice(0, 30),
    gap: Math.round(num(p.gap, 4, 30, 12)),
    lh: snap(num(p.lh, -3, 3, 0)), rh: snap(num(p.rh, -3, 3, 0)),
    depth: snap(num(p.depth, 3, 10, 6)),
    budget: p.budget == null || p.budget === '' ? null : Math.round(num(p.budget, 0, 1e6, 5000)),
    veh: veh.length ? veh : ['car'],
    ship: !!p.ship,
    anchors: pts(p.anchors, 40), pillars: pts(p.pillars, 4), towers: pts(p.towers, 4), cps, mats
  };
}
function compileLevel(p, id) {
  const le = -p.gap / 2, re = p.gap / 2, water = Math.min(p.lh, p.rh) - p.depth;
  const anchors = [[le, p.lh], [re, p.rh], [le, p.lh - 2], [re, p.rh - 2]];
  const add = (x, y) => { if (y > water + 0.25 && !anchors.some(a => same(a, [x, y]))) anchors.push([x, y]); };
  const pillars = p.pillars
    .filter(([x, top]) => x - 1 > le && x + 1 < re && top > water + 0.5 && top < Math.min(p.lh, p.rh))
    .map(([x, top]) => ({ x, hw: 1, top }));
  pillars.forEach(q => { add(q.x - 1, q.top); add(q.x + 1, q.top); });
  const towers = p.towers
    .filter(([x, top]) => (x <= le - 0.5 && top >= p.lh + 2) || (x >= re + 0.5 && top >= p.rh + 2))
    .map(([x, top]) => ({ x, top }));
  towers.forEach(t => add(t.x, t.top));
  p.anchors.forEach(([x, y]) => add(x, y));
  const L = {
    id, custom: true, name: p.name || 'My level',
    hint: 'A level you made. Build a bridge for it, or press Edit level to change it.',
    left: { edge: le, top: p.lh }, right: { edge: re, top: p.rh }, water, pillars, towers, anchors,
    budget: p.budget == null ? Infinity : p.budget, vehicles: p.veh.slice()
  };
  if (p.ship) L.boat = { mast: Math.max(5.2, Math.max(p.lh, p.rh) + 0.8 - water) };
  const cps = (p.cps || []).filter(x => x >= le - 6 && x <= re + 2.5);
  if (cps.length) L.checkpoints = cps;
  if (p.mats) L.mats = p.mats.slice();
  return L;
}
const b64e = s => { let bin = ''; new TextEncoder().encode(s).forEach(b => { bin += String.fromCharCode(b); }); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const levelCode = p => 'BB1-' + b64e(JSON.stringify(p));
function readCode(code) {
  try {
    const m = String(code).trim().match(/^BB1-([A-Za-z0-9_-]+)$/);
    return m ? cleanParams(JSON.parse(b64d(m[1]))) : null;
  } catch (e) { return null; }
}

/* ---------- design editing ---------- */
function reindex() {
  const jm = new Map();
  S.L.anchors.forEach((a, i) => jm.set('A' + i, { x: a[0], y: a[1], anchor: true }));
  let n = 0;
  for (const j of S.design.joints) { jm.set(j.id, j); n = Math.max(n, +j.id.slice(1)); }
  for (const b of S.design.beams) n = Math.max(n, +b.id.slice(1));
  S.jm = jm;
  S.nid = Math.max(S.nid, n + 1);
}
function commit() {
  S.save.designs[S.L.id] = S.design;
  S.snap = null;
  writeSave();
  reindex();
  refreshBudget();
  refreshButtons();
  if (S.pop) syncPop();
}
function change(fn, push = true) {
  if (push) {
    S.hist.push(JSON.stringify(S.design));
    if (S.hist.length > 200) S.hist.shift();
    S.fut = [];
  }
  fn();
  commit();
}
function undo() {
  if (S.mode !== 'build' || !S.hist.length) return;
  S.fut.push(JSON.stringify(S.design));
  S.design = JSON.parse(S.hist.pop());
  commit();
  sfx('erase');
}
function redo() {
  if (S.mode !== 'build' || !S.fut.length) return;
  S.hist.push(JSON.stringify(S.design));
  S.design = JSON.parse(S.fut.pop());
  commit();
  sfx('place');
}
function clearAll() {
  if (S.mode !== 'build' || !S.design.beams.length) return;
  change(() => { S.design = { joints: [], beams: [] }; });
  toast('Cleared. Undo brings it back.');
  sfx('erase');
}
const hasBeam = (a, b) => S.design.beams.some(x => (x.a === a && x.b === b) || (x.a === b && x.b === a));
const beamById = id => S.design.beams.find(b => b.id === id);
function jointAt(x, y) {
  for (const [id, j] of S.jm) if (Math.abs(j.x - x) < 1e-6 && Math.abs(j.y - y) < 1e-6) return id;
  return null;
}
function pickJoint(x, y, exclude) {
  let best = null, bd = Math.max(0.3, 14 / S.v.s);
  for (const [id, j] of S.jm) {
    if (id === exclude) continue;
    const d = Math.hypot(j.x - x, j.y - y);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}
function segDist(x, y, A, B) {
  const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1e-9;
  const t = clamp(((x - A.x) * dx + (y - A.y) * dy) / L2, 0, 1);
  return Math.hypot(x - A.x - dx * t, y - A.y - dy * t);
}
function pickBeam(x, y, only) {
  let best = null, bd = Math.max(0.2, 10 / S.v.s);
  for (const b of S.design.beams) {
    if (only && b.mat !== only) continue;
    const d = segDist(x, y, S.jm.get(b.a), S.jm.get(b.b));
    if (d < bd) { bd = d; best = b.id; }
  }
  return best;
}
function bounds(L) {
  let top = Math.max(L.left.top, L.right.top), x0 = L.left.edge - 7.5, x1 = L.right.edge + 6.5;
  for (const a of L.anchors) top = Math.max(top, a[1]);
  for (const t of L.towers || []) { x0 = Math.min(x0, t.x - 2); x1 = Math.max(x1, t.x + 2); }
  return { x0, x1, y0: L.water - 1.3, y1: top + 2.6 };
}
function blocked(x, y, b) {
  const L = S.L, e = 1e-6;
  b = b || bounds(L);
  if (y < L.water + 0.25 || y > b.y1 + 1 || x < b.x0 || x > b.x1) return true;
  if (x < L.left.edge - e && y < L.left.top + RH - e) return true;
  if (x > L.right.edge + e && y < L.right.top + RH - e) return true;
  for (const p of L.pillars || []) if (Math.abs(x - p.x) < p.hw - e && y < p.top - e) return true;
  return false;
}
/* Where a beam dragged from joint `from` towards (wx, wy) would end. */
function endPoint(from, wx, wy) {
  const A = S.jm.get(from), mat = M[S.tool];
  if (!A || !mat) return { ok: false };
  const max = mat.maxLen + 1e-6;
  const done = (id, x, y, len) => {
    if (id === from) return { ok: false };
    if (hasBeam(from, id)) return { ok: false, x, y, len, joint: id, why: 'Those two joints are already connected' };
    return { ok: true, x, y, len, joint: id };
  };
  const hit = pickJoint(wx, wy, from);
  if (hit) {
    const B = S.jm.get(hit), len = Math.hypot(B.x - A.x, B.y - A.y);
    if (len <= max) return done(hit, B.x, B.y, len);
  }
  let tx = wx, ty = wy;
  const dx = tx - A.x, dy = ty - A.y, d = Math.hypot(dx, dy);
  const clamped = d > mat.maxLen;
  if (clamped) { tx = A.x + dx / d * mat.maxLen; ty = A.y + dy / d * mat.maxLen; }
  let best = null, bd = Infinity;
  const gx = Math.round(tx / GRID), gy = Math.round(ty / GRID);
  for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) {
    const qx = (gx + i) * GRID, qy = (gy + k) * GRID;
    if (Math.hypot(qx - A.x, qy - A.y) > max) continue;
    const dd = Math.hypot(qx - tx, qy - ty);
    if (dd < bd) { bd = dd; best = [qx, qy]; }
  }
  if (!best) return { ok: false };
  const [x, y] = best, len = Math.hypot(x - A.x, y - A.y);
  if (len < GRID * 0.5) return { ok: false };
  const ex = jointAt(x, y);
  if (ex) return done(ex, x, y, len);
  if (blocked(x, y)) return { ok: false, x, y, len, why: 'Joints can’t go inside rock, water or off the map' };
  return { ok: true, x, y, len, joint: null, clamped };
}
/* ---------- mirror: whatever you build on one side appears on the other ---------- */
const axis = () => (S.L.left.edge + S.L.right.edge) / 2;
const onGrid = v => Math.abs(v / GRID - Math.round(v / GRID)) < 1e-6;
function jp(id) {
  if (id[0] === 'A') { const a = S.L.anchors[+id.slice(1)]; return a ? { x: a[0], y: a[1], anchor: true } : null; }
  return S.design.joints.find(j => j.id === id) || null;
}
function findJoint(x, y) {
  const i = S.L.anchors.findIndex(a => Math.abs(a[0] - x) < 1e-6 && Math.abs(a[1] - y) < 1e-6);
  if (i >= 0) return 'A' + i;
  const j = S.design.joints.find(q => Math.abs(q.x - x) < 1e-6 && Math.abs(q.y - y) < 1e-6);
  return j ? j.id : null;
}
const mirrorJoint = id => { const J = jp(id); return J ? findJoint(2 * axis() - J.x, J.y) : null; };
/* Adds the mirror image of beam a-b, making joints as needed. Returns false when it can't. */
function mirrorBeam(a, b, mat, extra) {
  const A = jp(a), B = jp(b), ax = axis();
  if (!A || !B) return false;
  const pa = [2 * ax - A.x, A.y], pb = [2 * ax - B.x, B.y];
  if (same(pa, [A.x, A.y]) && same(pb, [B.x, B.y])) return false;     // it sits on the middle line
  if (same(pa, [B.x, B.y]) && same(pb, [A.x, A.y])) return false;     // it is its own mirror image
  const bnd = bounds(S.L), ok = q => onGrid(q[0]) && onGrid(q[1]) && !blocked(q[0], q[1], bnd);
  let ma = findJoint(...pa), mb = findJoint(...pb);
  if ((!ma && !ok(pa)) || (!mb && !ok(pb))) return false;
  if (ma && mb && (ma === mb || hasBeam(ma, mb))) return false;
  if (!ma) { ma = 'J' + S.nid++; S.design.joints.push({ id: ma, x: pa[0], y: pa[1] }); }
  if (!mb) { mb = 'J' + S.nid++; S.design.joints.push({ id: mb, x: pb[0], y: pb[1] }); }
  S.design.beams.push(Object.assign({ id: 'B' + S.nid++, a: ma, b: mb, mat }, extra || {}));
  return true;
}
function mirrorOf(b) {
  const ma = mirrorJoint(b.a), mb = mirrorJoint(b.b);
  if (!ma || !mb) return null;
  return S.design.beams.find(q => q !== b && ((q.a === ma && q.b === mb) || (q.a === mb && q.b === ma))) || null;
}

function placeBeam(from, end) {
  change(() => {
    let to = end.joint;
    if (!to) { to = 'J' + S.nid++; S.design.joints.push({ id: to, x: end.x, y: end.y }); }
    S.design.beams.push({ id: 'B' + S.nid++, a: from, b: to, mat: S.tool });
    if (S.mirror) mirrorBeam(from, to, S.tool);
  });
  sfx('place');
}
function dropOrphans() {
  const used = new Set();
  for (const b of S.design.beams) { used.add(b.a); used.add(b.b); }
  S.design.joints = S.design.joints.filter(j => used.has(j.id));
}
function hitSomething(x, y) { const j = pickJoint(x, y); return (j && j[0] === 'J') || !!pickBeam(x, y); }
function eraseAt(x, y) {
  const j = pickJoint(x, y);
  if (j && j[0] === 'J') {
    const m = S.mirror ? mirrorJoint(j) : null, gone = new Set([j]);
    if (m && m[0] === 'J') gone.add(m);
    change(() => { S.design.beams = S.design.beams.filter(b => !gone.has(b.a) && !gone.has(b.b)); dropOrphans(); }, S.erasing === 1);
  } else {
    const b = pickBeam(x, y);
    if (!b) return;
    const m = S.mirror ? mirrorOf(beamById(b)) : null;
    change(() => { S.design.beams = S.design.beams.filter(q => q.id !== b && q !== m); dropOrphans(); }, S.erasing === 1);
  }
  S.erasing = 2;
  sfx('erase');
}
function toggleSplit(id) {
  if (!id) return;
  if (id[0] !== 'J') { toast('Anchors are bolted down, so there is nothing to split'); return; }
  let on = false;
  change(() => {
    const j = jp(id);
    on = !j.split;
    const set = q => { if (on) q.split = true; else delete q.split; };
    set(j);
    const m = S.mirror ? mirrorJoint(id) : null;
    if (m && m !== id && m[0] === 'J') set(jp(m));
  });
  toast(on ? 'Split! The beams to the left and the right of this joint can come apart now.' : 'Joined back together');
  sfx('place');
}

/* ---------- piston settings: push or pull, and which phase ---------- */
function openPop(id) {
  if (!beamById(id)) return;
  S.pop = id; S.drag = null;
  show('pop');
  syncPop();
  placePop();
}
function closePop() {
  if (!S.pop) return;
  S.pop = null;
  if ($('pop').contains(document.activeElement)) document.activeElement.blur();
  hide('pop');
}
function syncPop() {
  const b = S.pop && beamById(S.pop);
  if (!b || S.mode !== 'build') { closePop(); return; }
  const mode = b.mode || 'push', grp = b.grp || 1, L = S.L;
  document.querySelectorAll('#popMode button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.mode === mode)));
  document.querySelectorAll('#popGrp button').forEach(x => {
    x.setAttribute('aria-pressed', String(+x.dataset.grp === grp));
    x.querySelector('.dot').style.background = PHASE_COL[+x.dataset.grp - 1];
  });
  const cps = P.checkpoints(L), at = cps.findIndex(c => c.phase === grp - 1);
  $('popTip').textContent =
    (mode === 'pull' ? 'Pulls in to 0.6× its length' : 'Pushes out to 1.6× its length') + ' when phase ' + grp + ' works. ' +
    (L.boat && L.boat.auto !== false ? 'Here the ship works every phase as it comes and goes.'
      : at >= 0 ? 'That happens when traffic stops at checkpoint ' + (at + 1) + '.'
      : 'While testing, press Lift ' + grp + ' or the ' + grp + ' key.');
}
function placePop() {
  const b = S.pop && beamById(S.pop);
  if (!b) return;
  const A = S.jm.get(b.a), B = S.jm.get(b.b), el = $('pop');
  if (!A || !B) return;
  const mx = sx((A.x + B.x) / 2), my = sy((A.y + B.y) / 2), w = el.offsetWidth || 260, h = el.offsetHeight || 220;
  let x = mx + 26, y = my - h / 2;
  if (x + w > S.v.w - 8) x = mx - 26 - w;
  el.style.left = clamp(x, 8, Math.max(8, S.v.w - w - 8)) + 'px';
  el.style.top = clamp(y, 8, Math.max(8, S.v.h - h - 8)) + 'px';
}
function setPiston(patch) {
  if (!S.pop) return;
  change(() => {
    const b = beamById(S.pop);
    if (!b) return;
    if (patch.mode) { if (patch.mode === 'pull') b.mode = 'pull'; else delete b.mode; }
    if (patch.grp) { if (patch.grp > 1) b.grp = patch.grp; else delete b.grp; }
    const m = S.mirror ? mirrorOf(b) : null;
    if (m && m.mat === 'hydro') { if (b.mode) m.mode = b.mode; else delete m.mode; if (b.grp) m.grp = b.grp; else delete m.grp; }
  });
  sfx('place');
}

const tipped = new Set();
function setTool(t) {
  if (!TOOLS.includes(t) || S.mode !== 'build') return;
  if (MATS.includes(t) && !allowed(S.L, t)) { toast(M[t].name + ' isn’t allowed on this level'); return; }
  S.tool = t;
  S.drag = null;
  closePop();
  refreshButtons();
  if (TIPS[t] && !tipped.has(t)) { tipped.add(t); toast(TIPS[t]); }
}
function toggleMirror() {
  if (S.mode !== 'build') return;
  S.mirror = !S.mirror; S.save.mirror = S.mirror; writeSave();
  refreshButtons();
  toast(S.mirror ? 'Mirror on: what you build on one side appears on the other' : 'Mirror off');
}

/* ---------- levels ---------- */
function loadLevel(L, card = true) {
  if (S.mode === 'sim') stopTest();
  S.mode = 'build'; S.edit = null; hide('editor');
  S.L = L;
  S.design = cleanDesign(S.save.designs[L.id], L) || { joints: [], beams: [] };
  S.hist = []; S.fut = []; S.drag = null; S.hover = null; S.tool = 'road'; S.snap = null;
  closePop();
  reindex();
  fit();
  writeSave();
  $('lvlNo').textContent = L.custom ? 'Yours' : 'Level ' + (S.li + 1);
  $('lvlName').textContent = L.name;
  refreshBudget();
  refreshButtons();
  hide('result'); hide('picker');
  if (card) showHint(); else hide('card');
}
function setLevel(i, card = true) {
  S.li = clamp(i | 0, 0, LEVELS.length - 1);
  S.cid = null; S.save.li = S.li; S.save.cid = null;
  loadLevel(LEVELS[S.li], card);
}
function setCustom(id, card = true) {
  const c = S.save.custom.find(q => q.id === id);
  if (!c) { setLevel(S.li, card); return; }
  S.cid = id; S.save.cid = id;
  loadLevel(compileLevel(c.p, id), card);
}
/* ---------- stars: get across, nothing snaps, come in under the challenge price ---------- */
const STAR = { clear: 1, safe: 2, cheap: 4 };
function goalsOf(L) {
  if (L.budget === Infinity && !L.custom) return [];          // the sandbox has no goals
  const list = L.vehicles || ['car'], g = [['clear', 'Get ' + (list.length > 1 ? 'every vehicle' : 'the ' + vehName(list[0]).toLowerCase()) + ' across' + (L.budget === Infinity ? '' : ' under budget')], ['safe', 'Don’t let a single beam snap']];
  if (L.par != null && L.budget !== Infinity) g.push(['cheap', 'Spend ' + money(L.par) + ' or less']);
  return g;
}
const starsOf = id => (S.save.stars[id] | 0) | (S.save.done[id] != null ? STAR.clear : 0);
function starText(L, have) {
  const g = goalsOf(L);
  return g.map(([k]) => have & STAR[k] ? '★' : '☆').join('');
}
function showHint() {
  const L = S.L, best = S.save.done[L.id];
  $('cardNo').textContent = L.custom ? 'A level you made' : 'Level ' + (S.li + 1) + ' of ' + LEVELS.length;
  $('cardTitle').textContent = L.name;
  $('cardHint').textContent = L.hint;
  $('cardBudget').textContent = L.budget === Infinity ? 'No limit' : money(L.budget);
  $('cardVeh').textContent = (L.vehicles || ['car']).map(vehName).join(' + ') + (L.boat ? ' + ship' : '');
  $('cardBest').textContent = best != null ? 'Cleared for ' + money(best) : 'Not cleared yet';
  const ul = $('cardGoals'), have = starsOf(L.id), goals = goalsOf(L);
  ul.textContent = '';
  for (const [k, text] of goals) {
    const li = document.createElement('li'), i = document.createElement('i');
    const got = !!(have & STAR[k]);
    li.className = got ? 'got' : '';
    i.textContent = got ? '★' : '☆';
    li.append(i, text);
    ul.append(li);
  }
  ul.hidden = !goals.length;
  $('cardEdit').hidden = !L.custom;
  show('card');
}
function levelButton(name, sub, badge, cls, data, stars) {
  const b = document.createElement('button');
  b.className = 'lv ' + cls;
  Object.assign(b.dataset, data);
  const n = document.createElement('span'); n.className = 'n'; n.textContent = badge;
  const t = document.createElement('span'); t.className = 't';
  const nm = document.createElement('b'); nm.textContent = name;
  const sm = document.createElement('small'); sm.textContent = sub;
  t.append(nm, sm);
  if (stars) {
    const st = document.createElement('span'); st.className = 'st';
    st.setAttribute('aria-label', [...stars].filter(c => c === '★').length + ' of ' + stars.length + ' stars');
    for (const c of stars) { if (c === '★') st.append('★'); else { const e = document.createElement('em'); e.textContent = '★'; st.append(e); } }
    t.append(st);
  }
  b.append(n, t);
  return b;
}
function openPicker() {
  if (S.mode === 'sim') stopTest();
  closePop();
  const list = $('levels'), mine = $('mine');
  list.textContent = ''; mine.textContent = '';
  LEVELS.forEach((L, i) => {
    const best = S.save.done[L.id];
    const sub = best != null ? 'Cleared for ' + money(best) : L.budget === Infinity ? 'Free build' : 'Budget ' + money(L.budget);
    list.append(levelButton(L.name, sub, String(i + 1), (i === S.li && !S.cid ? 'cur' : '') + (best != null ? ' done' : ''), { i }, starText(L, starsOf(L.id))));
  });
  if (!S.save.custom.length) {
    const p = document.createElement('p'); p.className = 'none';
    p.textContent = 'Levels you make or load from a friend’s code show up here.';
    mine.append(p);
  }
  S.save.custom.forEach(c => {
    const L = compileLevel(c.p, c.id), best = S.save.done[c.id];
    const row = document.createElement('div'); row.className = 'mineRow';
    const sub = (best != null ? 'Cleared for ' + money(best) : L.budget === Infinity ? 'No budget' : 'Budget ' + money(L.budget)) + ' · ' + L.vehicles.map(vehName).join(', ');
    row.append(levelButton(L.name, sub, L.name.charAt(0).toUpperCase(), (S.cid === c.id ? 'cur' : '') + (best != null ? ' done' : ''), { c: c.id }, starText(L, starsOf(c.id))));
    const ed = document.createElement('button'); ed.className = 'ghost mini'; ed.dataset.edit = c.id; ed.textContent = 'Edit';
    const del = document.createElement('button'); del.className = 'ghost mini'; del.dataset.del = c.id; del.textContent = 'Delete';
    row.append(ed, del);
    mine.append(row);
  });
  show('picker');
  const cur = list.querySelector('.cur') || mine.querySelector('.cur');
  if (cur) cur.focus();
}

/* ---------- level editor ---------- */
function openEditor(id) {
  if (S.mode === 'sim') stopTest();
  closePop();
  hide('picker'); hide('card'); hide('result');
  const c = id ? S.save.custom.find(q => q.id === id) : null;
  S.edit = { id: c ? c.id : null, p: c ? JSON.parse(JSON.stringify(c.p)) : newParams(), tool: 'anchor', back: { li: S.li, cid: S.cid } };
  S.mode = 'edit';
  $('edCode').hidden = true;
  syncEditor();
  previewEdit(true);
  show('editor');
  refreshButtons();
}
function previewEdit(refit) {
  S.L = compileLevel(S.edit.p, 'edit-preview');
  S.design = { joints: [], beams: [] };
  reindex();
  if (refit) fit(); else S.scene = makeScene();
  $('lvlNo').textContent = 'Editor';
  $('lvlName').textContent = S.edit.p.name || 'New level';
  refreshBudget();
}
function syncEditor() {
  const p = S.edit.p;
  $('edName').value = p.name;
  [['edGap', p.gap, ' m'], ['edLh', p.lh, ' m'], ['edRh', p.rh, ' m'], ['edDepth', p.depth, ' m']].forEach(([id, v, u]) => {
    $(id).value = v; $(id + 'V').textContent = v + u;
  });
  $('edBudget').value = p.budget == null ? '' : p.budget;
  $('edShip').checked = p.ship;
  document.querySelectorAll('#edVeh button').forEach(b => {
    const i = p.veh.indexOf(b.dataset.veh);
    b.setAttribute('aria-pressed', String(i >= 0));
    b.querySelector('i').textContent = i >= 0 ? i + 1 : '';
  });
  document.querySelectorAll('#edTools button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.et === S.edit.tool)));
  document.querySelectorAll('#edMats button').forEach(b => b.setAttribute('aria-pressed', String(!p.mats || p.mats.includes(b.dataset.m))));
}
function closeEditor() {
  const back = S.edit ? S.edit.back : { li: S.li, cid: null };
  S.edit = null; S.mode = 'build'; hide('editor');
  if (back.cid && S.save.custom.some(c => c.id === back.cid)) setCustom(back.cid, false); else setLevel(back.li, false);
}
function editorPlay() {
  const e = S.edit, p = cleanParams(e.p);
  let id = e.id;
  if (!id) {
    id = 'c' + Date.now().toString(36);
    S.save.custom.push({ id, p });
  } else {
    const c = S.save.custom.find(q => q.id === id);
    const before = JSON.stringify(compileLevel(c.p, id).anchors);
    c.p = p;
    if (JSON.stringify(compileLevel(p, id).anchors) !== before) delete S.save.designs[id];
  }
  writeSave();
  S.edit = null; S.mode = 'build'; hide('editor');
  setCustom(id);
}
function editorShare() {
  const code = levelCode(cleanParams(S.edit.p)), el = $('edCode');
  el.textContent = code; el.hidden = false;
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
  try {
    navigator.clipboard.writeText(code).then(() => toast('Code copied. Send it to a friend.'), () => toast('Copy the code under the buttons and send it to a friend.'));
  } catch (err) { toast('Copy the code under the buttons and send it to a friend.'); }
}
function loadCode() {
  const p = readCode($('codeIn').value);
  if (!p) { toast('That code didn’t work. Check it was copied whole.'); return; }
  const id = 'c' + Date.now().toString(36);
  S.save.custom.push({ id, p });
  writeSave();
  $('codeIn').value = '';
  setCustom(id);
  toast('Loaded ' + (p.name || 'a new level'));
}
function deleteCustom(id, btn) {
  if (btn.dataset.sure !== '1') { btn.dataset.sure = '1'; btn.textContent = 'Sure?'; setTimeout(() => { btn.dataset.sure = ''; btn.textContent = 'Delete'; }, 2500); return; }
  S.save.custom = S.save.custom.filter(c => c.id !== id);
  delete S.save.designs[id]; delete S.save.done[id]; delete S.save.stars[id];
  writeSave();
  if (S.cid === id) setLevel(S.li, false);
  openPicker();
}
function editClick(x, y) {
  const p = S.edit.p, gx = snap(x), gy = snap(y), le = -p.gap / 2, re = p.gap / 2, water = Math.min(p.lh, p.rh) - p.depth;
  const tool = S.edit.tool;
  if (tool === 'anchor') {
    const i = p.anchors.findIndex(a => same(a, [gx, gy]));
    if (i >= 0) p.anchors.splice(i, 1);
    else if (S.L.anchors.some(a => same(a, [gx, gy]))) { toast('That anchor comes with the level'); return; }
    else if (gy <= water + 0.25) { toast('Anchors can’t go underwater'); return; }
    else if (p.anchors.length >= 40) { toast('That’s the most anchors a level can have'); return; }
    else p.anchors.push([gx, gy]);
  } else if (tool === 'pillar') {
    const i = p.pillars.findIndex(q => Math.abs(q[0] - gx) < 2);
    if (i >= 0) p.pillars.splice(i, 1);
    else if (gx - 1 <= le || gx + 1 >= re) { toast('Put rock pillars in the gap, away from the cliffs'); return; }
    else if (gy <= water + 0.5 || gy >= Math.min(p.lh, p.rh)) { toast('Click between the water and the road to set how tall the pillar is'); return; }
    else if (p.pillars.length >= 4) { toast('Four pillars at most'); return; }
    else p.pillars.push([gx, gy]);
  } else if (tool === 'checkpoint') {
    p.cps = p.cps || [];
    const i = p.cps.findIndex(c => Math.abs(c - gx) < 1);
    if (i >= 0) p.cps.splice(i, 1);
    else if (gx < le - 6 || gx > re + 2.5) { toast('Put checkpoints on the road, between the cars and the flag'); return; }
    else if (p.cps.length >= 3) { toast('Three checkpoints at most'); return; }
    else { p.cps.push(gx); p.cps.sort((a, b) => a - b); }
  } else {
    const i = p.towers.findIndex(q => Math.abs(q[0] - gx) < 1.5);
    const ground = gx < 0 ? p.lh : p.rh;
    if (i >= 0) p.towers.splice(i, 1);
    else if (!(gx <= le - 0.5 || gx >= re + 0.5)) { toast('Towers stand on the land at either side'); return; }
    else if (gy < ground + 2) { toast('Click higher up to set how tall the tower is'); return; }
    else if (p.towers.length >= 4) { toast('Four towers at most'); return; }
    else p.towers.push([gx, Math.min(gy, 12)]);
  }
  sfx('place');
  previewEdit(false);
}

/* ---------- test mode ---------- */
function startTest() {
  if (S.mode !== 'build') return;
  S.drag = null; S.hover = null; S.snap = null; S.paused = false;
  closePop();
  S.world = new P.World(S.L, S.design);
  S.mode = 'sim'; S.acc = 0; S.parts = []; S.rings = []; S.cpFlash = []; S.endAt = 0; S.shown = false;
  hide('card'); hide('result');
  refreshButtons();
  sfx('go');
}
function stopTest() {
  if (S.mode !== 'sim') return;
  const fb = S.world && S.world.firstBreak;
  S.snap = fb && fb.ref ? { id: fb.ref, key: fb.key } : null;      // show which beam gave way first
  S.mode = 'build'; S.world = null; S.parts = []; S.rings = []; S.paused = false;
  hide('result');
  refreshButtons();
}
function toggleLift(g) {
  if (S.mode !== 'sim' || !S.world || !S.world.pistons.length) return;
  S.world.toggleHydraulics(g);
}
function togglePause() {
  if (S.mode !== 'sim') return;
  S.paused = !S.paused;
  refreshButtons();
}
function simulate(dt) {
  const w = S.world;
  if (!S.paused) {
    const step = w.dt * (S.slow ? 0.25 : 1);
    S.acc += dt;
    let n = 0;
    while (S.acc >= w.dt && n < 8) { w.step(step); S.acc -= w.dt; n++; }
    if (n === 8) S.acc = 0;
  }
  let lift = false;
  for (const e of w.events) {
    if (e.type === 'lift') lift = true;
    else if (e.type === 'checkpoint') { S.cpFlash.push({ i: e.i, t: performance.now() }); sfx('ding'); }
    else if (e.type === 'go') sfx('go');
    if (e.type === 'break' && w.firstBreak && !S.rings.length) S.rings.push({ x: e.x, y: e.y, t: performance.now() });
    if (e.type === 'break' || e.type === 'ship') {
      const col = e.type === 'ship' ? '#8a5a2b' : STYLE[e.key].fill;
      for (let i = 0; i < (e.type === 'ship' ? 18 : 9); i++) S.parts.push({ k: 'chip', x: e.x + (Math.random() - 0.5), y: e.y, vx: (Math.random() - 0.5) * 6, vy: Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 20, l: 1.4, c: col });
      S.shake = Math.min(9, S.shake + 4);
      sfx('crack');
    } else if (e.type === 'splash') {
      for (let i = 0; i < 34; i++) S.parts.push({ k: 'drop', x: e.x + (Math.random() - 0.5) * 2.4, y: e.y, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 5, l: 1.6 });
      S.shake = Math.min(9, S.shake + 3);
      sfx('splash');
    }
  }
  if (lift) { sfx('lift'); refreshButtons(); }
  w.events.length = 0;
  if (w.status !== 'running' && !S.paused) {
    const now = performance.now();
    if (!S.endAt) S.endAt = now;
    else if (!S.shown && now - S.endAt > (w.status === 'success' ? 1200 : 1700)) showResult();
  }
}
function showResult() {
  S.shown = true;
  const w = S.world, L = S.L, cost = P.designCost(L, S.design);
  const list = L.vehicles || ['car'], who = whoText(list), one = list.length > 1 ? 'A vehicle' : who;
  let title, text, acts;
  const after = L.custom ? [['edit', 'Edit level'], ['build', 'Keep building']] : null;
  const goals = goalsOf(L), had = starsOf(L.id), stars = $('resStars');
  let got = 0;
  stars.textContent = '';
  if (w.status === 'success' && cost <= L.budget) {
    got = STAR.clear | (w.broke === 0 ? STAR.safe : 0) | (L.par != null && cost <= L.par ? STAR.cheap : 0);
    S.save.stars[L.id] = had | got;
    const prev = S.save.done[L.id], better = prev == null || cost < prev;
    if (better) S.save.done[L.id] = cost;
    writeSave();
    title = 'It holds!';
    text = L.budget === Infinity
      ? who + ' made it across. Total cost ' + money(cost) + '.'
      : who + ' made it across for ' + money(cost) + ' of your ' + money(L.budget) + ' budget.' + (better && prev != null ? ' New best!' : '');
    const miss = [];
    if (goals.length && !(got & STAR.safe)) miss.push(w.broke === 1 ? 'One beam snapped, so no star for that one' : w.broke + ' beams snapped, so no star for that one');
    if (goals.some(q => q[0] === 'cheap') && !(got & STAR.cheap)) miss.push('Spend ' + money(L.par) + ' or less for the challenge star');
    if (miss.length) text += ' ' + miss.join('. ') + '.';
    else if (goals.length === 3) text += ' All three stars!';
    goals.forEach(([k], i) => {
      const el = document.createElement('i');
      el.textContent = '★';
      if (got & STAR[k]) { el.className = 'on' + (had & STAR[k] ? '' : ' new'); el.style.animationDelay = (0.15 + i * 0.18) + 's'; }
      stars.append(el);
    });
    stars.setAttribute('aria-label', goals.filter(([k]) => got & STAR[k]).length + ' of ' + goals.length + ' stars');
    acts = after ? [['build', 'Keep building', 1], ['edit', 'Edit level']]
      : S.li < LEVELS.length - 1 ? [['next', 'Next level', 1], ['build', 'Keep building']] : [['levels', 'All levels', 1], ['build', 'Keep building']];
    sfx('win');
  } else if (w.status === 'success') {
    title = 'Made it, but over budget';
    text = 'It works, but it cost ' + money(cost) + '. Trim ' + money(cost - L.budget) + ' to clear the level.';
    acts = [['build', 'Back to building', 1], ['again', 'Watch again']];
    sfx('meh');
  } else {
    if (w.reason === 'ship' && L.boat && L.boat.auto === false) {
      title = 'Ship hit!';
      text = 'The ship is moored right where your bridge is. Build the bridge raised so it misses the dashed outline, then let pistons lower it when the car stops at the checkpoint.';
    } else if (w.reason === 'ship') {
      title = 'Ship hit!';
      text = 'The ship crashed into your bridge. Use hydraulic pistons to swing the middle up out of its way. The dashed outline shows the room it needs.';
    } else if (w.reason === 'splash' && w.broke) {
      title = 'Collapse!';
      text = 'A ' + w.firstBreak.mat.name.toLowerCase() + ' beam snapped first. Turn on Stress view and watch which beams turn red.';
    } else if (w.reason === 'splash') {
      title = 'Splash!';
      text = one + ' fell in. Make sure road beams run all the way from anchor to anchor' + (list.includes('moto') ? ', or that the jump is long enough.' : '.');
    } else {
      title = 'Stuck';
      text = one + ' couldn’t get across. Look for steep, broken or bumpy spots in the road.';
    }
    acts = [['build', 'Back to building', 1], ['again', 'Watch again']];
    sfx('fail');
  }
  stars.hidden = !stars.childElementCount;
  $('resTitle').textContent = title;
  $('resText').textContent = text;
  const row = $('resActs');
  row.textContent = '';
  for (const [k, label, primary] of acts) {
    const b = document.createElement('button');
    b.dataset.act = k; b.className = primary ? 'go' : 'ghost'; b.textContent = label;
    row.append(b);
  }
  show('result');
  row.firstChild.focus({ preventScroll: true });
}
function act(k) {
  if (k === 'next') setLevel(S.li + 1);
  else if (k === 'build') stopTest();
  else if (k === 'again') { stopTest(); startTest(); }
  else if (k === 'levels') openPicker();
  else if (k === 'edit') { stopTest(); openEditor(S.cid); }
}

/* ---------- UI state ---------- */
function refreshBudget() {
  const c = P.designCost(S.L, S.design), b = S.L.budget;
  $('cost').textContent = money(c);
  $('of').textContent = b === Infinity ? 'no budget' : 'of ' + money(b);
  $('fill').style.width = (b === Infinity ? 0 : Math.min(100, c / b * 100)) + '%';
  $('budget').classList.toggle('over', c > b);
}
function refreshButtons() {
  const sim = S.mode === 'sim', build = S.mode === 'build';
  if (MATS.includes(S.tool) && !allowed(S.L, S.tool)) S.tool = MATS.find(k => allowed(S.L, k)) || 'road';
  document.querySelectorAll('.mat').forEach(b => {
    const t = b.dataset.tool;
    b.hidden = MATS.includes(t) && !allowed(S.L, t);
    b.setAttribute('aria-pressed', String(t === S.tool));
    b.disabled = !build;
  });
  $('undo').disabled = !build || !S.hist.length;
  $('clear').disabled = !build || !S.design.beams.length;
  $('test').disabled = S.mode === 'edit';
  $('test').classList.toggle('stop', sim);
  $('testLabel').textContent = sim ? 'Stop' : 'Test';
  $('simbar').hidden = !sim;
  $('buildbar').hidden = !build;
  $('mirrorBtn').setAttribute('aria-pressed', String(S.mirror));
  $('stressBtn').setAttribute('aria-pressed', String(S.stress));
  $('slowBtn').setAttribute('aria-pressed', String(S.slow));
  $('pauseBtn').setAttribute('aria-pressed', String(S.paused));
  $('pauseBtn').textContent = S.paused ? 'Resume' : 'Pause';
  const w = sim && S.world, lifts = $('lifts');
  const used = w ? [0, 1, 2].filter(g => w.phases[g]) : [];
  const key = used.map(g => g + ':' + (w.hydTarget[g] > 0.5 ? 1 : 0)).join(',');
  if (lifts.dataset.key !== key) {
    lifts.dataset.key = key;
    lifts.textContent = '';
    for (const g of used) {
      const b = document.createElement('button');
      b.className = 'pill'; b.dataset.g = g;
      b.setAttribute('aria-pressed', String(w.hydTarget[g] > 0.5));
      b.title = 'Work phase ' + (g + 1) + ' pistons (' + (g + 1) + ')';
      const dot = document.createElement('i'); dot.className = 'dot'; dot.style.background = PHASE_COL[g];
      b.append(dot, used.length > 1 ? 'Lift ' + (g + 1) : 'Lift');
      lifts.append(b);
    }
  }
  $('snd').setAttribute('aria-pressed', String(S.sound));
  cv.style.cursor = sim ? 'grab' : 'crosshair';
}

/* ---------- view ---------- */
function fit(keep) {
  let z = 1, cx = 0, cy = 0;
  if (keep && S.base) { z = S.v.s / S.base.s; cx = wx(S.v.w / 2); cy = wy(S.v.h / 2); }
  const r = stage.getBoundingClientRect();
  const w = Math.max(1, r.width), h = Math.max(1, r.height), dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const b = bounds(S.L);
  if (w < h) { b.x0 = Math.max(b.x0, S.L.left.edge - 3.6); b.x1 = Math.min(b.x1, S.L.right.edge + 4.8); }
  const s = Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0));
  S.v = { s, w, h, dpr, ox: w / 2 - (b.x0 + b.x1) / 2 * s, oy: h / 2 + (b.y0 + b.y1) / 2 * s };
  S.base = { s, ox: S.v.ox, oy: S.v.oy };
  if (keep && Math.abs(z - 1) > 1e-3) { S.v.s = s * z; S.v.ox = w / 2 - cx * S.v.s; S.v.oy = h / 2 + cy * S.v.s; }
  S.scene = makeScene();
  refreshFit();
}
function refreshFit() {
  const b = S.base, v = S.v;
  $('fitBtn').hidden = !b || (Math.abs(v.s - b.s) < 0.5 && Math.abs(v.ox - b.ox) < 3 && Math.abs(v.oy - b.oy) < 3);
}
function zoomAt(x, y, k) {
  const s = clamp(S.v.s * k, S.base.s * 0.5, S.base.s * 5);
  k = s / S.v.s;
  S.v.ox = x - (x - S.v.ox) * k; S.v.oy = y - (y - S.v.oy) * k; S.v.s = s;
  refreshFit();
}
const wx = p => (p - S.v.ox) / S.v.s, wy = p => (S.v.oy - p) / S.v.s;
const sx = x => S.v.ox + x * S.v.s, sy = y => S.v.oy - y * S.v.s;
const px = n => n / S.v.s;
function worldT(dx = 0, dy = 0) { const v = S.v; ctx.setTransform(v.dpr * v.s, 0, 0, -v.dpr * v.s, v.dpr * (v.ox + dx), v.dpr * (v.oy + dy)); }
function screenT() { ctx.setTransform(S.v.dpr, 0, 0, S.v.dpr, 0, 0); }

function makeScene() {
  const L = S.L, R = rng(seedOf(L.id)), b = bounds(L);
  const horizon = Math.max(L.left.top, L.right.top) + 0.6, low = L.water - 3;
  const sky = Math.max(1.5, wy(0) - horizon);
  const layer = (amp, a, c, dip) => {
    const pts = [];
    let x = b.x0 - 90, y = horizon + amp * (0.4 + R() * 0.6);
    pts.push([x, low], [x, y]);
    while (x < b.x1 + 90) {
      x += a + R() * (c - a); pts.push([x, y]);
      const ny = R() < dip ? horizon + amp * 0.1 : horizon + amp * (0.4 + R() * 0.6);
      x += 0.3 + R() * 0.7; pts.push([x, ny]); y = ny;
    }
    pts.push([x, low]);
    return pts;
  };
  const bushes = [], flagX = L.right.edge + 4, lightX = L.left.edge - 1.6;
  for (let i = 0; i < 16; i++) {
    const left = i < 8, x = left ? L.left.edge - 1.2 - R() * 13 : L.right.edge + 1.2 + R() * 13;
    if (!left && Math.abs(x - flagX) < 1) continue;
    if (left && L.boat && Math.abs(x - lightX) < 1) continue;
    if ((L.towers || []).some(t => Math.abs(x - t.x) < 1.2)) continue;
    bushes.push({ x, top: left ? L.left.top : L.right.top, w: 0.4 + R() * 0.8, h: 0.25 + R() * 0.45 });
  }
  return {
    horizon,
    far: layer(sky * 0.42, 1.2, 4.5, 0.25),
    mid: layer(sky * 0.2, 1.6, 5.5, 0.45),
    clouds: Array.from({ length: 5 }, () => ({ x: R(), y: 0.1 + R() * 0.32, s: 0.7 + R() * 0.8, sp: 0.004 + R() * 0.006 })),
    stars: Array.from({ length: 90 }, () => ({ x: R(), y: R() * 0.7, r: 0.5 + R() * 1.1, a: 0.35 + R() * 0.65, p: R() * 6.3 })),
    bushes
  };
}

/* ---------- drawing ---------- */
function isNight() {
  const t = document.documentElement.getAttribute('data-theme');
  return t === 'dark' ? true : t === 'light' ? false : darkQ.matches;
}
function poly(pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); }
function line(ax, ay, bx, by) { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }

function drawSky(C, t) {
  const v = S.v, sc = S.scene, hy = sy(sc.horizon);
  const g = ctx.createLinearGradient(0, 0, 0, Math.max(10, hy));
  g.addColorStop(0, C.skyTop); g.addColorStop(1, C.skyLow);
  ctx.fillStyle = g; ctx.fillRect(0, 0, v.w, v.h);
  const r = clamp(Math.min(v.w, v.h) * 0.05, 14, 44), x = v.w * 0.82, y = clamp(hy * 0.3, r + 8, Math.max(r + 8, hy - r * 2));
  if (S.night) {
    for (const s of sc.stars) {
      const tw = reduced.matches ? 1 : 0.75 + 0.25 * Math.sin(t * 1.7 + s.p);
      ctx.globalAlpha = s.a * tw; ctx.fillStyle = '#fff';
      ctx.fillRect(s.x * v.w, s.y * hy, s.r, s.r);
    }
    ctx.globalAlpha = 1;
  }
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 5);
  glow.addColorStop(0, C.glow + (S.night ? '0.35)' : '0.6)')); glow.addColorStop(1, C.glow + '0)');
  ctx.fillStyle = glow; ctx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10);
  ctx.fillStyle = C.sun;
  if (S.night) {
    ctx.save(); circle(x, y, r); ctx.clip();
    const mx = x + r * 0.42, my = y - r * 0.22;
    ctx.beginPath(); ctx.rect(x - r, y - r, r * 2, r * 2); ctx.moveTo(mx + r * 0.86, my); ctx.arc(mx, my, r * 0.86, 0, 7);
    ctx.fill('evenodd'); ctx.restore();
  } else { circle(x, y, r); ctx.fill(); }
  ctx.fillStyle = C.cloud;
  for (const c of sc.clouds) {
    const cx = (((c.x + (reduced.matches ? 0 : t * c.sp)) % 1.3) - 0.15) * v.w, cy = c.y * hy, k = c.s * clamp(v.w / 1200, 0.45, 1.2) * 34;
    ctx.beginPath();
    for (const [ox, oy, rr] of [[0, 0, 1], [1.1, 0.15, 0.8], [-1.05, 0.25, 0.65], [0.4, -0.45, 0.7]]) {
      ctx.moveTo(cx + ox * k + rr * k, cy + oy * k); ctx.arc(cx + ox * k, cy + oy * k, rr * k, 0, 7);
    }
    ctx.rect(cx - k * 1.6, cy + k * 0.2, k * 3.4, k * 0.72);
    ctx.fill();
  }
}

function drawBackdrop(C) {
  const sc = S.scene, L = S.L;
  ctx.fillStyle = C.far; poly(sc.far); ctx.fill();
  const g = ctx.createLinearGradient(0, sc.horizon + 1.8, 0, L.water);
  g.addColorStop(0, C.mid); g.addColorStop(1, C.midLow);
  ctx.fillStyle = g; poly(sc.mid); ctx.fill();
  if (L.boat) {   // the river runs away from us to the horizon
    const cx = (L.left.edge + L.right.edge) / 2, rg = ctx.createLinearGradient(0, L.water, 0, sc.horizon);
    rg.addColorStop(0, C.waterTop); rg.addColorStop(1, C.waterLite);
    ctx.fillStyle = rg;
    poly([[L.left.edge, L.water], [L.right.edge, L.water], [cx + 0.2, sc.horizon], [cx - 0.2, sc.horizon]]); ctx.fill();
  }
}

function drawWater(C, t, front) {
  const L = S.L, x0 = wx(-20), x1 = wx(S.v.w + 20), yb = wy(S.v.h + 20), y0 = L.water;
  const g = ctx.createLinearGradient(0, y0, 0, Math.min(yb, y0 - 0.5));
  g.addColorStop(0, C.waterTop); g.addColorStop(1, C.waterLow);
  const amp = reduced.matches ? 0 : 0.05, tt = reduced.matches ? 0 : t, step = Math.max(0.2, (x1 - x0) / 240);
  ctx.globalAlpha = front ? 0.58 : 1;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x0, yb);
  for (let x = x0; x <= x1 + step; x += step) ctx.lineTo(x, y0 + Math.sin(x * 1.3 + tt * 1.6) * amp + Math.sin(x * 0.55 - tt * 0.9) * amp);
  ctx.lineTo(x1, yb); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  if (front) return;
  ctx.strokeStyle = C.waterLite; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(0.04, px(1.5));
  const R = rng(5);
  for (let i = 0; i < 26; i++) {
    const x = x0 + R() * (x1 - x0), y = y0 - 0.25 - R() * 1.4, len = 0.3 + R() * 0.9;
    const off = reduced.matches ? 0 : Math.sin(t * 0.8 + i) * 0.25;
    ctx.globalAlpha = 0.25 + 0.25 * R();
    ctx.beginPath(); ctx.moveTo(x + off, y); ctx.lineTo(x + off + len, y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function rockFace(x0, x1, top, yb, C, seed, lit, shade) {
  ctx.fillStyle = C.rock; ctx.fillRect(x0, yb, x1 - x0, top - yb);
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, yb, x1 - x0, top - yb); ctx.clip();
  for (let i = 0; i < 16; i++) {
    const y = top - 0.6 - i * 1.05 - (i % 3) * 0.12, th = i % 2 ? 0.34 : 0.2;
    ctx.globalAlpha = i % 2 ? 0.5 : 0.3;
    ctx.fillStyle = i % 2 ? C.rockDark : C.rockLite;
    ctx.fillRect(x0, y - th, x1 - x0, th);
  }
  const R = rng(seed);
  for (const [fx, dir, col, a] of [lit, shade]) {
    if (fx == null) continue;
    ctx.globalAlpha = a; ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(fx, top);
    let y = top;
    ctx.lineTo(fx + dir * 0.5, top - 0.15);
    while (y > yb) { y -= 0.45 + R() * 0.7; ctx.lineTo(fx + dir * (0.25 + R() * 0.55), y); }
    ctx.lineTo(fx, yb); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawGround(C) {
  const L = S.L, xl = wx(-30), xr = wx(S.v.w + 30), yb = wy(S.v.h + 30);
  rockFace(xl, L.left.edge, L.left.top + RH, yb, C, 11, [L.left.edge, -1, C.rockLite, 0.55], [null]);
  rockFace(L.right.edge, xr, L.right.top + RH, yb, C, 23, [null], [L.right.edge, 1, C.rockShade, 0.6]);
  for (const p of L.pillars || []) {
    rockFace(p.x - p.hw, p.x + p.hw, p.top + 0.05, yb, C, 41, [p.x + p.hw, -1, C.rockLite, 0.5], [p.x - p.hw, 1, C.rockShade, 0.55]);
    ctx.fillStyle = C.rockLite; ctx.fillRect(p.x - p.hw, p.top - 0.06, p.hw * 2, 0.11);
  }
  for (const b of S.scene.bushes) {
    const y = b.top + RH - 0.05;
    ctx.fillStyle = C.scrubDark;
    ctx.beginPath(); ctx.ellipse(b.x, y, b.w, b.h, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = C.scrub;
    ctx.beginPath(); ctx.ellipse(b.x + b.w * 0.15, y + b.h * 0.08, b.w * 0.7, b.h * 0.85, 0, 0, Math.PI); ctx.fill();
  }
  for (const [x0, x1, t] of [[xl, L.left.edge, L.left.top], [L.right.edge, xr, L.right.top]]) {
    ctx.fillStyle = C.dirt; ctx.fillRect(x0, t - RH - 0.22, x1 - x0, 0.22);
    ctx.fillStyle = STYLE.road.fill; ctx.fillRect(x0, t - RH, x1 - x0, RH * 2);
    ctx.fillStyle = STYLE.road.lite; ctx.fillRect(x0, t + RH - 0.04, x1 - x0, 0.04);
    ctx.strokeStyle = PAINT; ctx.lineWidth = Math.max(0.035, px(1.2)); ctx.setLineDash([0.45, 0.4]);
    ctx.beginPath(); ctx.moveTo(x0, t); ctx.lineTo(x1, t); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawTowers() {
  const st = STYLE.steel;
  for (const tw of S.L.towers || []) {
    const base = (tw.x < 0 ? S.L.left.top : S.L.right.top) + RH, x = tw.x, top = tw.top;
    const a = 0.6, b = 0.24, lw = 0.13;
    const at = y => a + (b - a) * (y - base) / Math.max(0.5, top - base);
    ctx.lineCap = 'round';
    ctx.strokeStyle = st.edge; ctx.lineWidth = 0.05;
    let y = base;
    while (y < top - 0.5) {
      const y2 = Math.min(top - 0.2, y + 1.15);
      ctx.beginPath();
      ctx.moveTo(x - at(y), y); ctx.lineTo(x + at(y2), y2);
      ctx.moveTo(x + at(y), y); ctx.lineTo(x - at(y2), y2);
      ctx.moveTo(x - at(y2), y2); ctx.lineTo(x + at(y2), y2);
      ctx.stroke();
      y = y2;
    }
    for (const s of [-1, 1]) {
      ctx.strokeStyle = st.edge; ctx.lineWidth = lw + 0.05;
      ctx.beginPath(); ctx.moveTo(x + s * a, base); ctx.lineTo(x + s * b, top); ctx.stroke();
      ctx.strokeStyle = s > 0 ? st.lite : st.fill; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x + s * a, base); ctx.lineTo(x + s * b, top); ctx.stroke();
    }
    ctx.fillStyle = st.edge; ctx.fillRect(x - b - 0.15, top - 0.15, (b + 0.15) * 2, 0.3);
  }
}

function drawGrid(C) {
  const L = S.L, b = bounds(L), r = px(1.25);
  const i0 = Math.ceil(Math.max(b.x0, wx(0)) / GRID), i1 = Math.floor(Math.min(b.x1, wx(S.v.w)) / GRID);
  const k0 = Math.ceil(Math.max(L.water + 0.25, wy(S.v.h)) / GRID), k1 = Math.floor(Math.min(b.y1 + 1, wy(0)) / GRID);
  if ((i1 - i0) * (k1 - k0) > 40000) return;
  ctx.fillStyle = C.grid;
  for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
    const x = i * GRID, y = k * GRID;
    if (blocked(x, y, b)) continue;
    const rr = (i % 2 === 0 && k % 2 === 0) ? r * 1.4 : r;
    ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
}

function drawFlag(t) {
  const L = S.L, x = L.right.edge + 4, base = L.right.top + RH, h = 2.6, q = 0.26;
  ctx.strokeStyle = '#1d1f23'; ctx.lineWidth = 0.1; ctx.lineCap = 'round';
  line(x, base, x, base + h);
  ctx.strokeStyle = '#eceae3'; ctx.lineWidth = 0.06;
  line(x, base, x, base + h);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) {
    const wave = reduced.matches ? 0 : Math.sin(t * 4 - c * 0.9) * 0.05 * c;
    ctx.fillStyle = (c + r) % 2 ? '#1d1f23' : '#f6f4ee';
    ctx.fillRect(x + 0.04 + c * q, base + h - 0.05 - (r + 1) * q + wave, q + 0.005, q + 0.005);
  }
}

function drawLight() {
  const L = S.L;
  if (!L.boat) return;
  const x = L.left.edge - 1.6, base = L.left.top + RH, h = 2.2;
  const go = S.mode === 'sim' && S.world && S.world.ship && S.world.ship.cleared;
  ctx.strokeStyle = '#1d1f23'; ctx.lineWidth = 0.1; ctx.lineCap = 'butt';
  line(x, base, x, base + h);
  ctx.fillStyle = '#1d1f23'; ctx.fillRect(x - 0.24, base + h, 0.48, 0.95);
  circle(x, base + h + 0.68, 0.15); ctx.fillStyle = go ? '#5a1a14' : RED; ctx.fill();
  circle(x, base + h + 0.27, 0.15); ctx.fillStyle = go ? GREEN : '#173d24'; ctx.fill();
}

function piston(ax, ay, bx, by, base, stress, mode, grp) {
  const st = STYLE.hydro, len = Math.hypot(bx - ax, by - ay) || 1e-6, ux = (bx - ax) / len, uy = (by - ay) / len;
  const cyl = Math.min(len, base * 0.55), cx = ax + ux * cyl, cy = ay + uy * cyl, col = PHASE_COL[grp || 0];
  let fill = col;
  if (S.mode === 'sim') {
    if (S.stress) fill = stressCol(stress);
    else if (stress > 0.4) fill = mix(col, RED, smooth(0.4, 1, stress) * 0.9);
  }
  const w = Math.max(st.w, px(4.2));
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#4c535c'; ctx.lineWidth = w * 0.45 + px(2); line(cx, cy, bx, by);
  ctx.strokeStyle = st.rod; ctx.lineWidth = w * 0.45; line(cx, cy, bx, by);
  ctx.strokeStyle = mix(col, '#000000', 0.62); ctx.lineWidth = w + Math.max(0.06, px(2.4)); line(ax, ay, cx, cy);
  ctx.strokeStyle = fill; ctx.lineWidth = w; line(ax, ay, cx, cy);
  if (!(S.mode === 'sim' && S.stress)) {
    ctx.strokeStyle = mix(col, '#ffffff', 0.45); ctx.globalAlpha = 0.6; ctx.lineWidth = w * 0.25;
    line(ax, ay + w * 0.18, cx, cy + w * 0.18); ctx.globalAlpha = 1;
  }
  if (S.mode !== 'sim' && S.phaseTags) S.labels.push({ x: ax + ux * cyl * 0.5, y: ay + uy * cyl * 0.5, text: String((grp || 0) + 1), col, small: true });
  if (S.mode !== 'sim') {
    const mx = ax + ux * len * 0.5, my = ay + uy * len * 0.5, a = Math.max(0.13, px(5)), dir = mode === 'pull' ? -1 : 1;
    ctx.fillStyle = '#fff';
    for (const sg of [-1, 1]) {
      const fx = ux * sg * dir, fy = uy * sg * dir, tx = mx + ux * sg * a * 1.7, ty = my + uy * sg * a * 1.7;
      ctx.beginPath();
      ctx.moveTo(tx + fx * a, ty + fy * a);
      ctx.lineTo(tx - fx * a * 0.6 - fy * a * 0.75, ty - fy * a * 0.6 + fx * a * 0.75);
      ctx.lineTo(tx - fx * a * 0.6 + fy * a * 0.75, ty - fy * a * 0.6 - fx * a * 0.75);
      ctx.closePath(); ctx.fill();
    }
  }
}

function coil(ax, ay, bx, by, stress, rest) {
  const st = STYLE.spring, len = Math.hypot(bx - ax, by - ay) || 1e-6, ux = (bx - ax) / len, uy = (by - ay) / len, nx = -uy, ny = ux;
  let col = st.fill;
  if (S.mode === 'sim') {
    if (S.stress) col = stressCol(stress);
    else if (stress > 0.4) col = mix(st.fill, RED, smooth(0.4, 1, stress) * 0.9);
  }
  const turns = Math.max(3, Math.round((rest || len) * 3)), cap = Math.min(0.22, len * 0.18), amp = Math.max(0.12, px(5)), run = len - cap * 2;
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + ux * cap, ay + uy * cap);
  for (let i = 0; i < turns * 2; i++) {
    const t = cap + run * (i + 0.5) / (turns * 2), sg = i % 2 ? -amp : amp;
    ctx.lineTo(ax + ux * t + nx * sg, ay + uy * t + ny * sg);
  }
  ctx.lineTo(bx - ux * cap, by - uy * cap); ctx.lineTo(bx, by);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const lw = Math.max(0.06, px(2.6));
  ctx.strokeStyle = st.edge; ctx.lineWidth = lw + Math.max(0.05, px(2)); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
  ctx.lineJoin = 'miter';
}

function beam(ax, ay, bx, by, key, stress, rest) {
  if (key === 'spring') { coil(ax, ay, bx, by, stress, rest); return; }
  const st = STYLE[key], C = S.night ? NIGHT : DAY, cable = key === 'cable', rope = key === 'rope', road = key === 'road' || key === 'rroad';
  const base = cable ? C.cable : st.fill, plain = !(S.mode === 'sim' && S.stress);
  let fill = base;
  if (S.mode === 'sim') {
    if (S.stress) fill = stressCol(stress);
    else if (stress > 0.4) fill = mix(base, RED, smooth(0.4, 1, stress) * 0.92);
  }
  const w = Math.max(st.w, px(cable ? 1.8 : rope ? 2.3 : 3.2));
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay);
  const len = Math.hypot(bx - ax, by - ay);
  if ((cable || rope) && rest && len < rest - 0.002) {
    const sag = Math.sqrt(rest * rest - len * len) * 0.45;
    ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 - sag, bx, by);
  } else ctx.lineTo(bx, by);
  if (!cable) { ctx.strokeStyle = st.edge; ctx.lineWidth = w + Math.max(rope ? 0.03 : 0.06, px(rope ? 1.4 : 2.4)); ctx.stroke(); }
  ctx.strokeStyle = fill; ctx.lineWidth = w; ctx.stroke();
  if (rope && plain) {      // twisted strands
    ctx.strokeStyle = st.lite; ctx.lineWidth = w * 0.42; ctx.lineCap = 'butt';
    ctx.setLineDash([w * 1.1, w * 1.2]); ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = 'round';
  }
  if (road) {
    if (key === 'rroad' && len > 1e-6) {      // steel plate under the deck
      let nx = -(by - ay) / len, ny = (bx - ax) / len;
      if (ny > 0) { nx = -nx; ny = -ny; }
      const o = w * 0.36;
      ctx.strokeStyle = plain ? st.under : fill; ctx.lineWidth = w * 0.26; ctx.lineCap = 'butt';
      line(ax + nx * o, ay + ny * o, bx + nx * o, by + ny * o);
      ctx.lineCap = 'round';
    }
    ctx.strokeStyle = PAINT; ctx.lineWidth = Math.max(0.035, px(1.2)); ctx.setLineDash(key === 'rroad' ? [0.16, 0.12] : [0.32, 0.28]);
    line(ax, ay, bx, by); ctx.setLineDash([]);
  } else if (!cable && !rope && plain) {
    const o = w * 0.2;
    ctx.strokeStyle = st.lite; ctx.globalAlpha = 0.7; ctx.lineWidth = w * 0.26;
    line(ax, ay + o, bx, by + o); ctx.globalAlpha = 1;
  }
}

function joint(x, y, anchor, ring, split) {
  const r = anchor ? Math.max(0.2, px(6)) : Math.max(0.11, px(4.2));
  if (split && !anchor) {        // two half pins with a gap: this joint comes apart
    const g = r * 0.38, R = r * 1.12;
    ctx.lineWidth = Math.max(0.035, px(1.6)); ctx.strokeStyle = '#202226'; ctx.fillStyle = '#f7f3e8';
    ctx.beginPath(); ctx.arc(x - g, y, R, Math.PI / 2, Math.PI * 1.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + g, y, R, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = PAINT; ctx.lineWidth = Math.max(0.03, px(1.4));
    line(x, y - R * 1.25, x, y + R * 1.25);
    if (ring) { circle(x, y, R + g + px(5)); ctx.strokeStyle = ring; ctx.lineWidth = px(2.5); ctx.stroke(); }
    return;
  }
  circle(x, y, r);
  ctx.fillStyle = anchor ? '#e2483d' : '#f7f3e8'; ctx.fill();
  ctx.lineWidth = Math.max(0.035, px(1.6)); ctx.strokeStyle = anchor ? '#7a1c14' : '#202226'; ctx.stroke();
  if (anchor) { circle(x, y, r * 0.36); ctx.fillStyle = '#ffd5cb'; ctx.fill(); }
  if (ring) { circle(x, y, r + px(5)); ctx.strokeStyle = ring; ctx.lineWidth = px(2.5); ctx.stroke(); }
}

function drawBridge(t) {
  const sim = S.mode === 'sim' && S.world;
  const del = !sim && S.mode === 'build' && S.tool === 'erase' && S.hover;
  const hotJ = del && S.hover.type === 'joint' ? S.hover.id : null;
  const hotB = del && S.hover.type === 'beam' ? S.hover.id : null;
  const hotP = !sim && S.hover && S.hover.type === 'beam' && S.tool !== 'erase' ? S.hover.id : null;
  const order = ['rope', 'cable', 'spring', 'wood', 'steel', 'hydro', 'road', 'rroad'];
  S.phaseTags = !sim && (P.checkpoints(S.L).length > 0 || S.design.beams.some(b => b.grp > 1));
  if (!sim && S.snap) {         // the beam that gave way first last time
    const b = beamById(S.snap.id), A = b && S.jm.get(b.a), B = b && S.jm.get(b.b);
    if (A && B) {
      const pulse = reduced.matches ? 0.6 : 0.45 + 0.3 * Math.sin(t * 5);
      ctx.strokeStyle = 'rgba(229,72,59,' + pulse.toFixed(3) + ')'; ctx.lineWidth = Math.max(0.42, px(13)); ctx.lineCap = 'round';
      line(A.x, A.y, B.x, B.y);
    } else S.snap = null;
  }
  for (const key of order) {
    if (sim) {
      for (const b of S.world.beams) {
        if (b.broken || b.key !== key) continue;
        if (key === 'hydro') piston(b.a.x, b.a.y, b.b.x, b.b.y, b.debris ? b.rest : b.base, b.stress, b.mode, b.grp);
        else beam(b.a.x, b.a.y, b.b.x, b.b.y, key, b.stress, key === 'cable' || key === 'rope' || key === 'spring' ? b.rest : 0);
      }
    } else {
      for (const b of S.design.beams) {
        if (b.mat !== key) continue;
        const A = S.jm.get(b.a), B = S.jm.get(b.b);
        if (key === 'hydro') piston(A.x, A.y, B.x, B.y, Math.hypot(B.x - A.x, B.y - A.y), 0, b.mode, (b.grp || 1) - 1);
        else beam(A.x, A.y, B.x, B.y, key, 0, 0);
        if (b.id === hotB || (hotJ && (b.a === hotJ || b.b === hotJ))) {
          ctx.strokeStyle = 'rgba(229,72,59,0.75)'; ctx.lineWidth = Math.max(0.3, px(8));
          line(A.x, A.y, B.x, B.y);
        } else if (b.id === hotP || b.id === S.pop) {
          ctx.strokeStyle = 'rgba(255,197,46,0.6)'; ctx.lineWidth = Math.max(0.34, px(9));
          line(A.x, A.y, B.x, B.y);
        }
      }
    }
  }
  if (sim) {
    for (const n of S.world.nodes) if (n.kind === 'joint' || n.kind === 'split') joint(n.x, n.y, false);
    S.L.anchors.forEach(a => joint(a[0], a[1], true));
  } else {
    const ring = id => {
      if (S.drag && S.drag.end && S.drag.end.joint === id) return PAINT;
      if (S.drag && S.drag.from === id) return PAINT;
      if (!S.drag && S.hover && S.hover.type === 'joint' && S.hover.id === id) return S.tool === 'erase' ? RED : PAINT;
      return null;
    };
    for (const [id, j] of S.jm) joint(j.x, j.y, !!j.anchor, S.mode === 'build' ? ring(id) : null, j.split);
  }
}

/* Checkpoint flags: traffic stops here while that phase of pistons works. */
function drawCheckpoints(t) {
  const L = S.L, cps = P.checkpoints(L);
  if (!cps.length) return;
  const w = S.mode === 'sim' && S.world, now = performance.now();
  cps.forEach((c, i) => {
    const x = c.x, top0 = x <= L.left.edge ? L.left.top : x >= L.right.edge ? L.right.top : Math.max(L.left.top, L.right.top);
    const base = top0 + RH, top = base + 2.3, done = w && w.cp > i, wait = w && w.hold && w.hold.i === i;
    const col = done ? GREEN : PHASE_COL[c.phase];
    ctx.save();
    ctx.setLineDash([0.18, 0.14]); ctx.lineCap = 'butt';
    ctx.strokeStyle = wait ? 'rgba(255,255,255,0.95)' : done ? 'rgba(67,214,117,0.5)' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(0.05, px(2)); line(x, base, x, top - 0.7);
    ctx.restore();
    ctx.strokeStyle = '#1d1f23'; ctx.lineWidth = 0.1; ctx.lineCap = 'round'; line(x, top - 0.8, x, top);
    ctx.strokeStyle = '#eceae3'; ctx.lineWidth = 0.055; line(x, top - 0.8, x, top);
    const wave = reduced.matches ? 0 : Math.sin(t * 4 + i) * 0.06;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(x + 0.03, top); ctx.lineTo(x + 1.05, top - 0.31 + wave); ctx.lineTo(x + 0.03, top - 0.66); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(0.025, px(1)); ctx.stroke();
    S.labels.push({ x: x + 0.36, y: top - 0.33, text: done ? '✓' : String(c.phase + 1), col: null });
    const f = S.cpFlash.find(q => q.i === i);
    if (f) {
      const a = (now - f.t) / 900;
      if (a < 1) { circle(x + 0.4, top - 0.33, 0.4 + a * 1.4); ctx.strokeStyle = 'rgba(255,255,255,' + (1 - a).toFixed(3) + ')'; ctx.lineWidth = px(3); ctx.stroke(); }
    }
  });
}

function drawMirrorLine() {
  if (S.mode !== 'build' || !S.mirror) return;
  const ax = axis(), b = bounds(S.L);
  ctx.save();
  ctx.setLineDash([0.3, 0.22]); ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(255,197,46,0.8)'; ctx.lineWidth = Math.max(0.04, px(2));
  line(ax, S.L.water + 0.1, ax, b.y1 + 1);
  ctx.restore();
}

function drawRings() {
  const now = performance.now();
  for (const r of S.rings || []) {
    const a = (now - r.t) / 1600;
    if (a >= 1) continue;
    for (const k of [0, 0.35]) {
      const q = a - k;
      if (q < 0) continue;
      circle(r.x, r.y, 0.25 + q * 1.6);
      ctx.strokeStyle = 'rgba(229,72,59,' + Math.max(0, 1 - q).toFixed(3) + ')'; ctx.lineWidth = px(3.5); ctx.stroke();
    }
  }
}

/* The tall ship, seen head-on as it sails toward the camera. */
function drawShip(z, ghost) {
  const L = S.L, sh = P.shipShapes(L, L.boat.mast || P.SHIP.mast), H = S.scene.horizon, cx = sh.x;
  const s = DEPTH / (DEPTH + z);
  const T = (x, y) => [cx + (x - cx) * s, H + (y - H) * s];
  const shape = pts => { ctx.beginPath(); pts.forEach((q, i) => { const [X, Y] = T(q[0], q[1]); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); }); ctx.closePath(); };
  const [hull, cabin, sail1, sail2] = sh.polys;
  const [m0x, m0y] = T(sh.mast[0][0], sh.mast[0][1]), [m1x, m1y] = T(sh.mast[1][0], sh.mast[1][1]);
  ctx.save();
  if (ghost) {
    ctx.globalAlpha = 0.85; ctx.strokeStyle = '#fff'; ctx.lineWidth = px(2); ctx.setLineDash([px(7), px(5)]);
    for (const p of sh.polys) { shape(p); ctx.stroke(); }
    line(m0x, m0y, m1x, m1y);
    ctx.restore();
    return;
  }
  if (z < -4) ctx.globalAlpha = clamp(1 - (-4 - z) / 6, 0, 1);
  ctx.strokeStyle = '#4a2f17'; ctx.lineWidth = Math.max(px(2), 0.16 * s); ctx.lineCap = 'butt';
  line(m0x, m0y, m1x, m1y);
  ctx.lineWidth = Math.max(px(1.5), 0.09 * s);
  line(...T(sh.x - 1.75, sh.y + 2.3), ...T(sh.x + 1.75, sh.y + 2.3));
  line(...T(sh.x - 1.35, sh.y + 4.0), ...T(sh.x + 1.35, sh.y + 4.0));
  for (const sail of [sail1, sail2]) {
    shape(sail); ctx.fillStyle = '#f4ead2'; ctx.fill();
    ctx.save(); shape(sail); ctx.clip();
    const yb = sail[0][1], yt = sail[2][1], ym = (yb + yt) / 2;
    shape([[sh.x - 2, ym - 0.18], [sh.x + 2, ym - 0.18], [sh.x + 2, ym + 0.18], [sh.x - 2, ym + 0.18]]);
    ctx.fillStyle = '#d6453a'; ctx.fill();
    ctx.restore();
  }
  shape(cabin); ctx.fillStyle = '#e9e2d0'; ctx.fill();
  shape(hull); ctx.fillStyle = '#5b3a1e'; ctx.fill();
  shape([[sh.x - 1.45, sh.y + 0.65], [sh.x + 1.45, sh.y + 0.65], [sh.x + 1.36, sh.y + 0.45], [sh.x - 1.36, sh.y + 0.45]]);
  ctx.fillStyle = '#e2b13c'; ctx.fill();
  shape([[sh.x, sh.y + L.boat.mast], [sh.x + 0.7, sh.y + L.boat.mast - 0.2], [sh.x, sh.y + L.boat.mast - 0.4]]);
  ctx.fillStyle = RED; ctx.fill();
  ctx.restore();
}

const CAR = new Path2D('M-1.95 -0.62 L1.92 -0.62 Q2.1 -0.6 2.1 -0.4 L2.08 -0.12 Q2.05 0 1.85 0.03 L1.15 0.1 Q0.95 0.14 0.8 0.3 L0.5 0.56 Q0.42 0.63 0.3 0.63 L-0.7 0.64 Q-0.86 0.64 -0.96 0.55 L-1.5 0.15 L-1.98 0.08 Q-2.08 0.05 -2.08 -0.08 L-2.05 -0.5 Q-2.03 -0.62 -1.95 -0.62 Z');
const CAB = new Path2D('M0.92 -0.36 L3.06 -0.36 L3.1 0.55 Q3.08 0.7 2.92 0.8 L2.52 1.38 Q2.44 1.46 2.3 1.46 L1.0 1.46 Q0.92 1.46 0.92 1.38 Z');
const BUS = new Path2D('M-3.75 -0.78 L3.55 -0.78 Q3.8 -0.78 3.82 -0.52 L3.84 1.22 Q3.82 1.56 3.46 1.6 L-3.5 1.6 Q-3.8 1.58 -3.8 1.3 L-3.8 -0.6 Q-3.8 -0.78 -3.75 -0.78 Z');
const DUMP_CAB = new Path2D('M1.0 -0.45 L3.3 -0.45 L3.32 0.55 Q3.3 0.72 3.1 0.82 L2.75 1.55 Q2.68 1.62 2.55 1.62 L1.05 1.62 Q1.0 1.62 1.0 1.55 Z');
const DUMP_BED = new Path2D('M-3.35 -0.25 L0.85 -0.25 L0.95 1.25 L-3.2 1.45 Z');

function carBody(C) {
  ctx.fillStyle = '#2f7fe0'; ctx.fill(CAR);
  ctx.save(); ctx.clip(CAR);
  ctx.fillStyle = '#1e5db8'; ctx.fillRect(-2.2, -0.7, 4.4, 0.32);
  ctx.fillStyle = '#7db7f6'; ctx.globalAlpha = 0.55; ctx.fillRect(-2.2, -0.02, 4.4, 0.07); ctx.globalAlpha = 1;
  ctx.fillStyle = '#121417';
  for (const x of [-1.15, 1.15]) { circle(x, -0.55, 0.47); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle = C.windows;
  ctx.beginPath(); ctx.moveTo(0.98, 0.14); ctx.lineTo(0.5, 0.53); ctx.lineTo(-0.08, 0.55); ctx.lineTo(-0.08, 0.14); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-0.22, 0.14); ctx.lineTo(-0.22, 0.55); ctx.lineTo(-0.72, 0.56); ctx.lineTo(-1.34, 0.15); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 0.05;
  line(0.62, 0.2, 0.36, 0.46);
  ctx.strokeStyle = '#1e5db8'; ctx.lineWidth = 0.03;
  line(-0.15, 0.13, -0.15, -0.42);
  ctx.fillStyle = '#1e5db8'; ctx.fillRect(0.12, -0.06, 0.22, 0.05); ctx.fillRect(-0.58, -0.06, 0.22, 0.05);
  ctx.fillStyle = '#fff4c2'; ctx.fillRect(1.94, -0.2, 0.15, 0.12);
  ctx.fillStyle = RED; ctx.fillRect(-2.08, -0.14, 0.1, 0.14);
  ctx.strokeStyle = '#163f7a'; ctx.lineWidth = 0.035; ctx.stroke(CAR);
}

function truckBody(C) {
  ctx.fillStyle = '#2a2c31'; ctx.fillRect(-3.25, -0.62, 6.35, 0.28);
  ctx.fillStyle = '#121417';
  for (const x of [-2.2, -1.05]) { circle(x, -0.75, 0.55); ctx.fill(); }
  ctx.fillStyle = '#efece3'; ctx.fillRect(-3.3, -0.36, 4.05, 1.95);
  ctx.strokeStyle = '#d2cdc2'; ctx.lineWidth = 0.04;
  for (let x = -2.95; x < 0.7; x += 0.45) line(x, -0.3, x, 1.53);
  ctx.fillStyle = '#2f7fe0'; ctx.fillRect(-3.3, -0.12, 4.05, 0.24);
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(-3.3, -0.36, 0.35, 1.95);
  ctx.strokeStyle = '#8f8a80'; ctx.lineWidth = 0.04; ctx.strokeRect(-3.3, -0.36, 4.05, 1.95);
  ctx.fillStyle = '#f2a516'; ctx.fill(CAB);
  ctx.save(); ctx.clip(CAB);
  ctx.fillStyle = '#c98410'; ctx.fillRect(0.8, -0.4, 2.5, 0.34);
  ctx.fillStyle = '#121417'; circle(2.2, -0.75, 0.56); ctx.fill();
  ctx.restore();
  ctx.fillStyle = C.windows;
  ctx.beginPath(); ctx.moveTo(1.75, 0.72); ctx.lineTo(2.8, 0.72); ctx.lineTo(2.4, 1.3); ctx.lineTo(1.75, 1.3); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.05;
  line(2.45, 0.8, 2.22, 1.15);
  ctx.fillStyle = '#2a2c31'; ctx.fillRect(2.98, -0.56, 0.24, 0.32);
  ctx.fillStyle = '#fff4c2'; ctx.fillRect(3.0, 0.1, 0.1, 0.22);
  ctx.fillStyle = '#5d626b'; ctx.fillRect(0.8, 0.95, 0.09, 0.95);
  ctx.strokeStyle = '#8a5d06'; ctx.lineWidth = 0.035; ctx.stroke(CAB);
}

function busBody(C) {
  ctx.fillStyle = '#f5b50f'; ctx.fill(BUS);
  ctx.save(); ctx.clip(BUS);
  ctx.fillStyle = '#d29507'; ctx.fillRect(-4, -0.8, 8, 0.3);
  ctx.fillStyle = '#1d1f23'; ctx.fillRect(-4, -0.2, 8, 0.07); ctx.fillRect(-4, 0.04, 8, 0.07);
  ctx.fillStyle = '#121417';
  for (const x of [-2.4, 2.4]) { circle(x, -0.95, 0.6); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle = C.windows;
  for (let x = -3.45; x < 2.0; x += 0.78) ctx.fillRect(x, 0.42, 0.62, 0.74);
  ctx.fillRect(3.05, 0.32, 0.66, 0.96);
  ctx.fillStyle = '#1d1f23'; ctx.fillRect(2.3, -0.62, 0.56, 1.86);
  ctx.fillStyle = C.windows; ctx.fillRect(2.38, 0.42, 0.4, 0.74);
  ctx.fillStyle = '#fff4c2'; ctx.fillRect(3.74, -0.46, 0.1, 0.2);
  ctx.fillStyle = RED; ctx.fillRect(-3.82, -0.46, 0.08, 0.22); ctx.fillRect(-3.55, 1.44, 0.28, 0.1); ctx.fillRect(3.2, 1.44, 0.28, 0.1);
  ctx.strokeStyle = '#9a6a06'; ctx.lineWidth = 0.035; ctx.stroke(BUS);
}

function motoBody() {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#2a2c31'; ctx.lineWidth = 0.09;
  line(-0.72, -0.5, -0.12, -0.18); line(-0.12, -0.18, 0.45, 0.04); line(0.45, 0.04, 0.72, -0.5);
  ctx.fillStyle = '#5d626b'; ctx.fillRect(-0.3, -0.44, 0.52, 0.32);
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.moveTo(-0.06, -0.08); ctx.quadraticCurveTo(0.24, 0.2, 0.52, 0.06); ctx.lineTo(0.44, -0.12); ctx.lineTo(-0.06, -0.14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1d1f23'; ctx.fillRect(-0.58, -0.1, 0.56, 0.1);
  ctx.strokeStyle = '#2a2c31'; ctx.lineWidth = 0.06;
  line(0.45, 0.04, 0.4, 0.33); line(0.4, 0.33, 0.26, 0.36);
  ctx.strokeStyle = '#1d1f23'; ctx.lineWidth = 0.13;
  line(-0.26, -0.02, 0.06, -0.22); line(0.06, -0.22, 0.02, -0.44);
  ctx.fillStyle = '#2f7fe0';
  ctx.beginPath(); ctx.moveTo(-0.36, -0.02); ctx.lineTo(-0.16, 0.54); ctx.lineTo(0.1, 0.62); ctx.lineTo(0.3, 0.36); ctx.lineTo(0.06, 0.04); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2f7fe0'; ctx.lineWidth = 0.1; line(0.06, 0.5, 0.3, 0.32);
  circle(0.08, 0.78, 0.17); ctx.fillStyle = PAINT; ctx.fill();
  ctx.fillStyle = '#1d1f23'; ctx.fillRect(0.12, 0.74, 0.14, 0.08);
  circle(0.56, 0.1, 0.05); ctx.fillStyle = '#fff4c2'; ctx.fill();
}

function dumpBody(C) {
  ctx.fillStyle = '#2a2c31'; ctx.fillRect(-3.2, -0.7, 6.55, 0.3);
  ctx.fillStyle = '#121417';
  for (const x of [-2.1, -0.9]) { circle(x, -0.85, 0.64); ctx.fill(); }
  for (const [x, y, r] of [[-2.6, 1.45, 0.4], [-1.8, 1.6, 0.45], [-0.9, 1.5, 0.42], [-0.1, 1.38, 0.35], [-1.3, 1.85, 0.32]]) {
    circle(x, y, r); ctx.fillStyle = '#8b6a4f'; ctx.fill();
    circle(x - r * 0.25, y + r * 0.25, r * 0.4); ctx.fillStyle = '#a5846a'; ctx.fill();
  }
  ctx.fillStyle = '#9aa3ad'; ctx.fill(DUMP_BED);
  ctx.save(); ctx.clip(DUMP_BED);
  ctx.fillStyle = '#7d8691';
  for (let x = -3; x < 1; x += 0.6) ctx.fillRect(x, -0.3, 0.08, 1.8);
  ctx.restore();
  ctx.strokeStyle = '#4b535c'; ctx.lineWidth = 0.04; ctx.stroke(DUMP_BED);
  ctx.fillStyle = '#f0a020'; ctx.fill(DUMP_CAB);
  ctx.save(); ctx.clip(DUMP_CAB);
  ctx.fillStyle = '#c98410'; ctx.fillRect(0.9, -0.5, 2.5, 0.35);
  ctx.fillStyle = '#121417'; circle(2.1, -0.85, 0.64); ctx.fill();
  ctx.restore();
  ctx.fillStyle = C.windows;
  ctx.beginPath(); ctx.moveTo(1.8, 0.8); ctx.lineTo(2.95, 0.8); ctx.lineTo(2.55, 1.4); ctx.lineTo(1.8, 1.4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2a2c31'; ctx.fillRect(3.2, -0.62, 0.22, 0.34);
  ctx.fillStyle = '#fff4c2'; ctx.fillRect(3.22, 0.12, 0.1, 0.22);
  ctx.strokeStyle = '#8a5d06'; ctx.lineWidth = 0.035; ctx.stroke(DUMP_CAB);
}

function wheel(x, y, r, rot) {
  circle(x, y, r); ctx.fillStyle = '#1b1d21'; ctx.fill();
  circle(x, y, r * 0.56); ctx.fillStyle = '#cdd2da'; ctx.fill();
  ctx.strokeStyle = '#6b7078'; ctx.lineWidth = r * 0.1; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = rot + i * 1.2566;
    line(x + Math.cos(a) * r * 0.16, y + Math.sin(a) * r * 0.16, x + Math.cos(a) * r * 0.46, y + Math.sin(a) * r * 0.46);
  }
  circle(x, y, r * 0.15); ctx.fillStyle = '#6b7078'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r * 0.84, 0.35, 1.35); ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = r * 0.08; ctx.stroke();
}

const LAMP = { car: [2.05, -0.14], truck: [3.05, 0.2], bus: [3.8, -0.36], moto: [0.58, 0.1], dump: [3.3, 0.22] };
function vehicle(v, C) {
  const sp = v.spec, W = v.wheels, B = v.bodies, b0 = B[0], b1 = B[B.length - 1];
  let dx = b1.x - b0.x, dy = b1.y - b0.y;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  const mx = (b0.x + b1.x) / 2, my = (b0.y + b1.y) / 2;
  for (const w of W) {
    if (w.lx != null) w.rot = (w.rot || 0) - ((w.x - w.lx) * dx + (w.y - w.ly) * dy) / sp.radius;
    w.lx = w.x; w.ly = w.y;
  }
  if (W.some(w => w.touch !== false)) {
    let gy = Infinity;
    for (const w of W) gy = Math.min(gy, w.y - sp.radius);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(mx - dy * 0.1, gy + 0.03, sp.length / 2, 0.13, Math.atan2(dy, dx), 0, 7); ctx.fill();
  }
  ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.atan2(dy, dx));
  if (S.night) {
    const [fx, fy] = LAMP[sp.key] || LAMP.car;
    const g = ctx.createLinearGradient(fx, 0, fx + 5, 0);
    g.addColorStop(0, 'rgba(255,240,190,0.45)'); g.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(fx, fy + 0.08); ctx.lineTo(fx + 5, fy + 0.9); ctx.lineTo(fx + 5, fy - 1.1); ctx.lineTo(fx, fy - 0.08); ctx.closePath(); ctx.fill();
  }
  ({ car: carBody, truck: truckBody, bus: busBody, moto: motoBody, dump: dumpBody }[sp.key] || carBody)(C);
  ctx.restore();
  for (const w of W) wheel(w.x, w.y, sp.radius, w.rot || 0);
}

let parked = null;
function parkedVehicles() {
  const L = S.L;
  if (parked && parked.L === L) return parked.list;
  let cx = null, prev = 0;
  const list = (L.vehicles || ['car']).filter(k => VS[k]).map(k => {
    const spec = VS[k];
    cx = cx === null ? L.left.edge - Math.max(5, spec.length / 2 + 1.5) : cx - (prev / 2 + spec.length / 2 + 3);
    prev = spec.length;
    const y = L.left.top + RH + spec.radius;
    return { spec, wheels: spec.wheelX.map(o => ({ x: cx + o, y, rot: 0 })), bodies: spec.wheelX.map(o => ({ x: cx + o, y: y + spec.bodyH })) };
  });
  parked = { L, list };
  return list;
}
function drawVehicles(C) {
  const list = S.mode === 'sim' && S.world ? S.world.vehicles : parkedVehicles();
  for (const v of list) vehicle(v, C);
}

function drawParticles(dt) {
  const g = 9.81 * (S.slow ? 0.25 : 1), k = S.slow ? 0.25 : 1, water = S.L.water;
  S.parts = S.parts.filter(p => {
    p.vy -= g * dt; p.x += p.vx * dt * k; p.y += p.vy * dt * k; p.l -= dt;
    if (p.k === 'drop' && p.y < water - 0.1 && p.vy < 0) return false;
    return p.l > 0;
  });
  for (const p of S.parts) {
    ctx.globalAlpha = clamp(p.l, 0, 1);
    if (p.k === 'chip') {
      p.r += p.vr * dt * k;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c; ctx.fillRect(-0.12, -0.03, 0.24, 0.06);
      ctx.restore();
    } else {
      ctx.fillStyle = S.night ? NIGHT.waterLite : DAY.waterLite;
      circle(p.x, p.y, 0.07); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawEditor() {
  const d = S.drag;
  if (!d || !d.end || d.end.x == null) return;
  const A = S.jm.get(d.from), E = d.end, mat = M[S.tool];
  ctx.setLineDash([0.16, 0.13]);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = px(1.6);
  circle(A.x, A.y, mat.maxLen); ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.85;
  if (S.tool === 'hydro') piston(A.x, A.y, E.x, E.y, Math.hypot(E.x - A.x, E.y - A.y), 0, 'push', 0);
  else beam(A.x, A.y, E.x, E.y, S.tool, 0, 0);
  if (S.mirror) {          // a faint preview of the mirrored beam
    const ax = axis();
    ctx.globalAlpha = 0.35;
    if (S.tool === 'hydro') piston(2 * ax - A.x, A.y, 2 * ax - E.x, E.y, Math.hypot(E.x - A.x, E.y - A.y), 0, 'push', 0);
    else beam(2 * ax - A.x, A.y, 2 * ax - E.x, E.y, S.tool, 0, 0);
  }
  ctx.globalAlpha = 1;
  if (!E.ok) {
    ctx.strokeStyle = 'rgba(229,72,59,0.85)'; ctx.lineWidth = Math.max(0.22, px(6));
    line(A.x, A.y, E.x, E.y);
  }
  if (!E.joint) joint(E.x, E.y, false, E.ok ? PAINT : RED);
}

function pill(text, x, y, bad) {
  ctx.font = '600 14px Overpass, system-ui, sans-serif';
  const w = ctx.measureText(text).width + 20;
  x = clamp(x, 8, S.v.w - w - 8); y = clamp(y, 8, S.v.h - 36);
  ctx.fillStyle = bad ? 'rgba(150,30,22,0.95)' : 'rgba(30,32,36,0.92)';
  ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, 28, 14); else ctx.rect(x, y, w, 28); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 10, y + 14.5);
}
function drawLabels() {
  const L = S.L;
  ctx.font = '800 12px Overpass, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const q of S.labels) {
    const X = sx(q.x), Y = sy(q.y);
    if (q.small) {
      const r = 8;
      ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = q.col; ctx.stroke();
      ctx.fillStyle = '#1b1c1f'; ctx.fillText(q.text, X, Y + 0.5);
    } else { ctx.fillStyle = '#fff'; ctx.font = '800 13px Overpass, system-ui, sans-serif'; ctx.fillText(q.text, X, Y + 0.5); }
  }
  ctx.textAlign = 'left';
  if (L.boat && S.mode !== 'sim') {
    const sh = P.shipShapes(L, L.boat.mast || P.SHIP.mast);
    pill(L.boat.auto === false ? 'The ship is moored here' : 'The ship needs this space', sx(sh.x) - 95, sy(sh.y + L.boat.mast) - 40);
  }
  if (S.snap && S.mode === 'build' && !S.drag) {
    const b = beamById(S.snap.id), A = b && S.jm.get(b.a), B = b && S.jm.get(b.b);
    if (A && B) pill('This ' + (M[b.mat] ? M[b.mat].name.toLowerCase() : 'beam') + ' snapped first', sx((A.x + B.x) / 2) + 14, sy((A.y + B.y) / 2) - 44, true);
  }
  const d = S.drag;
  if (!d || !d.end || d.end.x == null || d.end.len == null) return;
  const E = d.end, mat = M[S.tool];
  const text = E.ok
    ? E.len.toFixed(1) + ' m · ' + money(E.len * mat.cost) + (E.clamped ? ' · max length' : '')
    : (E.why || 'Can’t build here');
  pill(text, sx(E.x) + 16, sy(E.y) - 40, !E.ok);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  S.labels = [];
  if (S.mode === 'sim' && S.world) simulate(dt);
  const t = now / 1000, C = (S.night = isNight()) ? NIGHT : DAY;
  screenT();
  ctx.clearRect(0, 0, S.v.w, S.v.h);
  drawSky(C, t);
  const sh = S.shake > 0.05 && !reduced.matches ? S.shake : 0;
  S.shake *= 0.86;
  worldT((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  drawBackdrop(C);
  drawWater(C, t, false);
  const ship = S.mode === 'sim' && S.world && S.world.ship;
  if (ship && ship.z > 0) drawShip(ship.z, false);
  drawTowers();
  drawGround(C);
  if (S.mode !== 'sim') drawGrid(C);
  drawMirrorLine();
  drawFlag(t);
  drawLight();
  drawCheckpoints(t);
  drawBridge(t);
  drawVehicles(C);
  if (ship && ship.z <= 0) drawShip(ship.z, false);
  if (S.L.boat && S.mode !== 'sim') drawShip(0, true);
  drawWater(C, t, true);
  drawParticles(S.paused && S.mode === 'sim' ? 0 : dt);
  drawRings();
  if (S.mode === 'build') drawEditor();
  screenT();
  drawLabels();
  if (S.pop) placePop();
  requestAnimationFrame(frame);
}

/* ---------- sound ---------- */
let AC = null, noiseBuf = null, lastCrack = 0;
function audio() {
  if (!S.sound) return;
  try {
    if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
  } catch (e) { AC = null; }
}
function tone(f, d, type, vol, at = 0, f2) {
  const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.03);
}
function noise(d, vol, f1, f2) {
  const t = AC.currentTime;
  if (!noiseBuf) {
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 0.8 | 0, AC.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  }
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf; f.type = 'lowpass';
  f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f).connect(g).connect(AC.destination); s.start(t); s.stop(t + d + 0.03);
}
function sfx(n) {
  if (!S.sound || !AC || AC.state !== 'running') return;
  try {
    if (n === 'place') { tone(660, 0.06, 'triangle', 0.06); tone(990, 0.05, 'triangle', 0.04, 0.03); }
    else if (n === 'erase') tone(330, 0.09, 'triangle', 0.06, 0, 200);
    else if (n === 'go') { tone(392, 0.09, 'square', 0.03); tone(523, 0.13, 'square', 0.03, 0.08); }
    else if (n === 'lift') { tone(140, 0.5, 'sawtooth', 0.025, 0, 220); noise(0.5, 0.05, 900, 400); }
    else if (n === 'crack') {
      const now = performance.now();
      if (now - lastCrack < 80) return;
      lastCrack = now; noise(0.25, 0.35, 3000, 300); tone(110, 0.14, 'square', 0.04, 0, 55);
    }
    else if (n === 'splash') noise(0.8, 0.32, 1600, 160);
    else if (n === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.24, 'triangle', 0.07, i * 0.09));
    else if (n === 'fail') { tone(392, 0.2, 'triangle', 0.06); tone(277, 0.36, 'triangle', 0.06, 0.16); }
    else if (n === 'meh') { tone(523, 0.16, 'triangle', 0.06); tone(494, 0.28, 'triangle', 0.06, 0.13); }
    else if (n === 'ding') { tone(1175, 0.35, 'sine', 0.06); tone(1568, 0.5, 'sine', 0.05, 0.12); }
    else if (n === 'split') { tone(880, 0.05, 'square', 0.03); tone(660, 0.07, 'square', 0.03, 0.05); }
  } catch (e) { /* audio refused */ }
}

/* ---------- input ---------- */
function local(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
function hoverAt(x, y) {
  if (S.mode !== 'build' || S.drag) { S.hover = null; return; }
  const j = pickJoint(x, y);
  if (S.tool === 'erase') {
    if (j && j[0] === 'J') S.hover = { type: 'joint', id: j };
    else { const b = pickBeam(x, y); S.hover = b ? { type: 'beam', id: b } : null; }
  } else if (S.tool === 'split') S.hover = j && j[0] === 'J' ? { type: 'joint', id: j } : null;
  else if (j) S.hover = { type: 'joint', id: j };
  else { const b = pickBeam(x, y, 'hydro'); S.hover = b ? { type: 'beam', id: b } : null; }   // tap a piston to set it up
  cv.style.cursor = S.hover ? 'pointer' : 'crosshair';
}
function pinchInfo() {
  const [a, b] = [...S.ptrs.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
}
function tapEmpty(x, y) {
  if (S.mode === 'edit') { editClick(x, y); return; }
  if (S.mode !== 'build') return;
  if (S.pop) { closePop(); return; }
  const pb = S.tool !== 'erase' && pickBeam(x, y, 'hydro');
  if (pb) openPop(pb);
  else if (S.tool === 'split') toast('Tap a white joint to split it');
  else if (S.tool !== 'erase') toast('Start from a joint: a red anchor or a white dot. Drag empty space to look around.');
}
cv.addEventListener('pointerdown', e => {
  audio();
  const [lx, ly] = local(e);
  S.ptrs.set(e.pointerId, { x: lx, y: ly });
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (S.ptrs.size === 2) {
    S.drag = null; S.erasing = 0;
    const i = pinchInfo();
    S.gesture = { type: 'pinch', d: i.d, cx: i.cx, cy: i.cy, s: S.v.s, ox: S.v.ox, oy: S.v.oy };
    return;
  }
  if (S.ptrs.size > 2) return;
  const x = wx(lx), y = wy(ly);
  if (S.mode === 'build') {
    if (e.button === 2 || (e.button === 0 && S.tool === 'erase')) {
      if (hitSomething(x, y)) { S.erasing = 1; S.hover = null; eraseAt(x, y); return; }
      if (e.button === 2) return;
    } else if (e.button === 0) {
      const j = pickJoint(x, y);
      if (S.tool === 'split') { if (j) { toggleSplit(j); hide('card'); return; } }
      else if (j) { closePop(); S.drag = { from: j, end: endPoint(j, x, y) }; S.hover = null; hide('card'); return; }
      else if (S.tool === 'hydro') { const b = pickBeam(x, y, 'hydro'); if (b) { openPop(b); return; } }
    }
  }
  if (e.button === 0 || e.pointerType !== 'mouse') S.gesture = { type: 'pan', sx: lx, sy: ly, ox: S.v.ox, oy: S.v.oy, moved: false };
});
cv.addEventListener('pointermove', e => {
  const [lx, ly] = local(e);
  if (S.ptrs.has(e.pointerId)) S.ptrs.set(e.pointerId, { x: lx, y: ly });
  const g = S.gesture;
  if (g && g.type === 'pinch') {
    if (S.ptrs.size < 2) return;
    const i = pinchInfo(), s = clamp(g.s * i.d / g.d, S.base.s * 0.5, S.base.s * 5), k = s / g.s;
    S.v.s = s; S.v.ox = i.cx - (g.cx - g.ox) * k; S.v.oy = i.cy - (g.cy - g.oy) * k;
    refreshFit();
    return;
  }
  if (g && g.type === 'pan') {
    const dx = lx - g.sx, dy = ly - g.sy;
    if (!g.moved && Math.hypot(dx, dy) > 5) { g.moved = true; cv.style.cursor = 'grabbing'; }
    if (g.moved) { S.v.ox = g.ox + dx; S.v.oy = g.oy + dy; refreshFit(); }
    return;
  }
  if (S.mode !== 'build') return;
  const x = wx(lx), y = wy(ly);
  if (S.drag) S.drag.end = endPoint(S.drag.from, x, y);
  else if (S.erasing && e.buttons) eraseAt(x, y);
  hoverAt(x, y);
});
function endPointer(e) {
  const [lx, ly] = local(e);
  S.ptrs.delete(e.pointerId);
  const g = S.gesture;
  if (g && g.type === 'pinch') { if (S.ptrs.size === 0) S.gesture = null; return; }
  if (g && g.type === 'pan') {
    S.gesture = null;
    refreshButtons();
    if (!g.moved && e.type === 'pointerup') tapEmpty(wx(lx), wy(ly));
    return;
  }
  if (S.erasing) { S.erasing = 0; return; }
  const d = S.drag;
  if (!d) return;
  S.drag = null;
  if (e.type !== 'pointerup') return;
  const end = endPoint(d.from, wx(lx), wy(ly));
  if (end.ok) placeBeam(d.from, end);
  else if (end.why) toast(end.why);
  hoverAt(wx(lx), wy(ly));
}
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', endPointer);
cv.addEventListener('pointerleave', () => { if (!S.drag) S.hover = null; });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const [lx, ly] = local(e);
  zoomAt(lx, ly, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)));
}, { passive: false });

document.querySelectorAll('.mat').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
document.querySelectorAll('.mat small').forEach(el => {
  const m = M[el.dataset.info];
  if (m) el.textContent = '$' + m.cost + '/m';
});
$('undo').addEventListener('click', undo);
document.querySelectorAll('.mat small[data-info]').forEach(el => { const m = M[el.dataset.info]; if (m) el.closest('.mat').title += ' · $' + m.cost + '/m, up to ' + m.maxLen + ' m'; });
$('clear').addEventListener('click', clearAll);
$('test').addEventListener('click', () => { audio(); S.mode === 'sim' ? stopTest() : startTest(); });
$('lvl').addEventListener('click', openPicker);
$('help').addEventListener('click', () => { if (S.mode === 'edit') return; if (S.mode === 'sim') stopTest(); showHint(); });
$('snd').addEventListener('click', () => {
  S.sound = !S.sound; S.save.sound = S.sound; writeSave();
  if (S.sound) { audio(); sfx('place'); }
  refreshButtons();
});
$('stressBtn').addEventListener('click', () => { S.stress = !S.stress; refreshButtons(); });
$('slowBtn').addEventListener('click', () => { S.slow = !S.slow; refreshButtons(); });
$('pauseBtn').addEventListener('click', togglePause);
$('lifts').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) toggleLift(+b.dataset.g); });
$('mirrorBtn').addEventListener('click', toggleMirror);
$('popClose').addEventListener('click', closePop);
$('popMode').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) setPiston({ mode: b.dataset.mode }); });
$('popGrp').addEventListener('click', e => { const b = e.target.closest('[data-grp]'); if (b) setPiston({ grp: +b.dataset.grp }); });
$('fitBtn').addEventListener('click', () => fit());
$('go').addEventListener('click', () => hide('card'));
$('cardEdit').addEventListener('click', () => openEditor(S.cid));
$('closePicker').addEventListener('click', () => hide('picker'));
$('picker').addEventListener('click', e => {
  const t = e.target.closest('button');
  if (e.target.id === 'picker') { hide('picker'); return; }
  if (!t) return;
  if (t.dataset.i != null) setLevel(+t.dataset.i);
  else if (t.dataset.c) setCustom(t.dataset.c);
  else if (t.dataset.edit) openEditor(t.dataset.edit);
  else if (t.dataset.del) deleteCustom(t.dataset.del, t);
});
$('newLevel').addEventListener('click', () => openEditor(null));
$('codeGo').addEventListener('click', loadCode);
$('codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') loadCode(); });
$('resActs').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });

$('edClose').addEventListener('click', closeEditor);
$('edPlay').addEventListener('click', editorPlay);
$('edShare').addEventListener('click', editorShare);
$('edName').addEventListener('input', e => { S.edit.p.name = e.target.value.slice(0, 30); $('lvlName').textContent = S.edit.p.name || 'New level'; });
[['edGap', 'gap'], ['edLh', 'lh'], ['edRh', 'rh'], ['edDepth', 'depth']].forEach(([id, key]) => {
  $(id).addEventListener('input', e => {
    S.edit.p[key] = +e.target.value;
    $(id + 'V').textContent = e.target.value + ' m';
    previewEdit(true);
  });
});
$('edBudget').addEventListener('input', e => {
  const v = e.target.value.trim();
  S.edit.p.budget = v === '' || !isFinite(+v) ? null : Math.max(0, Math.round(+v));
  refreshBudget();
});
$('edShip').addEventListener('change', e => { S.edit.p.ship = e.target.checked; previewEdit(true); });
$('edVeh').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const p = S.edit.p, k = b.dataset.veh, i = p.veh.indexOf(k);
  if (i >= 0) { if (p.veh.length > 1) p.veh.splice(i, 1); else toast('A level needs at least one vehicle'); }
  else if (p.veh.length < 4) p.veh.push(k);
  else toast('Four vehicles at most');
  syncEditor(); previewEdit(false); parked = null;
});
$('edTools').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  S.edit.tool = b.dataset.et;
  syncEditor();
  toast({ anchor: 'Click the map to add or remove an anchor', pillar: 'Click in the gap to add or remove a rock pillar. Where you click sets its height.', tower: 'Click above the land to add or remove a tower. Where you click sets its height.', checkpoint: 'Click to add or remove a checkpoint. Traffic stops there while that phase of pistons works: the first checkpoint works phase 1, the next phase 2.' }[S.edit.tool]);
});
$('edMats').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const p = S.edit.p, k = b.dataset.m;
  let list = p.mats ? p.mats.slice() : MATS.slice();
  if (list.includes(k)) {
    const left = list.filter(m => m !== k);
    if (!left.some(m => M[m].drivable)) { toast('Keep a road material, or the cars have nothing to drive on'); return; }
    list = left;
  } else list.push(k);
  p.mats = list.length === MATS.length ? null : MATS.filter(m => list.includes(m));
  syncEditor(); previewEdit(false);
});

addEventListener('keydown', e => {
  const k = e.key, mod = e.ctrlKey || e.metaKey;
  if (e.target.closest && e.target.closest('input, textarea')) return;
  if (mod && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (mod || e.altKey) return;
  if (k === 'Escape') {
    if (S.drag) S.drag = null;
    else if (S.pop) closePop();
    else if (!$('picker').hidden) hide('picker');
    else if (S.mode === 'edit') closeEditor();
    else if (!$('result').hidden) stopTest();
    else if (!$('card').hidden) hide('card');
    return;
  }
  if (!$('picker').hidden || S.mode === 'edit') return;
  if (k === '0') { fit(); return; }
  const focusKey = e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible');
  if (k === ' ' && !focusKey) { e.preventDefault(); audio(); S.mode === 'sim' ? stopTest() : startTest(); return; }
  if (S.mode === 'build') {
    const i = '123456789'.indexOf(k);
    if (i >= 0) setTool(TOOLS[i]);
    else if (k === 'x' || k === 'Delete' || k === 'Backspace') setTool('erase');
    else if (k === 'm') toggleMirror();
  } else if (k === 's') { S.stress = !S.stress; refreshButtons(); }
  else if (k === 'm') { S.slow = !S.slow; refreshButtons(); }
  else if (k === 'p') togglePause();
  else if (k === 'l') toggleLift();
  else if (k === '1' || k === '2' || k === '3') toggleLift(+k - 1);
});

/* ---------- boot ---------- */
function start(data) {
  const saved = readSave(), base = data && data.designs ? data : (saved || {});
  S.save = {
    li: +base.li || 0,
    cid: typeof base.cid === 'string' ? base.cid : null,
    done: base.done && typeof base.done === 'object' ? base.done : {},
    stars: base.stars && typeof base.stars === 'object' ? base.stars : {},
    designs: base.designs && typeof base.designs === 'object' ? base.designs : {},
    custom: Array.isArray(base.custom) ? base.custom.map(c => c && typeof c.id === 'string' && /^c[0-9a-z]+$/.test(c.id) ? { id: c.id, p: cleanParams(c.p) } : null).filter(c => c && c.p) : [],
    sound: base.sound !== false,
    mirror: base.mirror === true
  };
  S.sound = S.save.sound;
  S.mirror = S.save.mirror;
  S.li = clamp(S.save.li | 0, 0, LEVELS.length - 1);
  const ro = new ResizeObserver(() => fit(true));
  ro.observe(stage);
  if (S.save.cid && S.save.custom.some(c => c.id === S.save.cid)) setCustom(S.save.cid, true); else setLevel(S.li, true);
  requestAnimationFrame(t => { last = t; frame(t); });
}
if (/[?&]debug\b/.test(location.search)) window.__bb = { S, P, LEVELS, setLevel, setCustom, startTest, stopTest, commit, reindex, openPicker, openEditor, showHint, refreshButtons, fit, sx, sy };
try { window.claude?.hot?.snapshot?.(() => S.save); } catch (e) { /* no hot reload */ }
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
})();
