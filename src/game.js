(() => {
'use strict';
const P = window.BridgePhysics, LEVELS = window.BridgeLevels;
const M = P.MATERIALS, GRID = P.GRID, RH = P.ROAD_HALF;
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
const PAINT = '#ffc52e', RED = '#e5483b';
const STYLE = {
  road:  { fill: '#3b3e45', edge: '#17191c', lite: '#5d626b', w: 0.26 },
  wood:  { fill: '#d39a5a', edge: '#6a3f1d', lite: '#f3c48d', w: 0.16 },
  steel: { fill: '#a3b8cc', edge: '#3c4b5a', lite: '#eef5fb', w: 0.15 },
  cable: { fill: '#26292e', edge: '#26292e', lite: '#26292e', w: 0.055 }
};
const TOOLS = ['road', 'wood', 'steel', 'cable', 'erase'];

const S = {
  li: 0, L: LEVELS[0], design: { joints: [], beams: [] }, jm: new Map(), nid: 1,
  tool: 'road', mode: 'build', world: null, acc: 0,
  hist: [], fut: [], hover: null, drag: null, ptr: null, erasing: 0,
  stress: false, slow: false, sound: true,
  save: { li: 0, done: {}, designs: {}, sound: true },
  parts: [], shake: 0, endAt: 0, shown: false,
  v: { s: 30, ox: 0, oy: 0, w: 1, h: 1, dpr: 1 }, scene: null, night: false
};

/* ---------- small helpers ---------- */
const money = n => n === Infinity ? 'no limit' : '$' + Math.round(n).toLocaleString('en-US');
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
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
  toastTimer = setTimeout(() => el.classList.remove('on'), 2400);
}

/* ---------- saving ---------- */
function readSave() {
  try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return d && typeof d === 'object' ? d : null; }
  catch (e) { return null; }
}
function writeSave() { try { localStorage.setItem(KEY, JSON.stringify(S.save)); } catch (e) { /* storage unavailable */ } }
function cleanDesign(d, L) {
  if (!d || !Array.isArray(d.joints) || !Array.isArray(d.beams)) return null;
  const joints = d.joints
    .filter(j => j && /^J\d+$/.test(j.id) && isFinite(j.x) && isFinite(j.y))
    .map(j => ({ id: j.id, x: +j.x, y: +j.y }));
  const ids = new Set(joints.map(j => j.id));
  L.anchors.forEach((a, i) => ids.add('A' + i));
  const beams = d.beams
    .filter(b => b && /^B\d+$/.test(b.id) && ids.has(b.a) && ids.has(b.b) && b.a !== b.b && M[b.mat])
    .map(b => ({ id: b.id, a: b.a, b: b.b, mat: b.mat }));
  return { joints, beams };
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
  writeSave();
  reindex();
  refreshBudget();
  refreshButtons();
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
function pickBeam(x, y) {
  let best = null, bd = Math.max(0.2, 10 / S.v.s);
  for (const b of S.design.beams) {
    const d = segDist(x, y, S.jm.get(b.a), S.jm.get(b.b));
    if (d < bd) { bd = d; best = b.id; }
  }
  return best;
}
function bounds(L) {
  let top = Math.max(L.left.top, L.right.top);
  for (const a of L.anchors) top = Math.max(top, a[1]);
  return { x0: L.left.edge - 7.5, x1: L.right.edge + 6.5, y0: L.water - 1.3, y1: top + 2.6 };
}
function blocked(x, y) {
  const L = S.L, e = 1e-6, b = bounds(L);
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
function placeBeam(from, end) {
  change(() => {
    let to = end.joint;
    if (!to) { to = 'J' + S.nid++; S.design.joints.push({ id: to, x: end.x, y: end.y }); }
    S.design.beams.push({ id: 'B' + S.nid++, a: from, b: to, mat: S.tool });
  });
  sfx('place');
}
function dropOrphans() {
  const used = new Set();
  for (const b of S.design.beams) { used.add(b.a); used.add(b.b); }
  S.design.joints = S.design.joints.filter(j => used.has(j.id));
}
function eraseAt(x, y) {
  const j = pickJoint(x, y);
  if (j && j[0] === 'J') {
    change(() => { S.design.beams = S.design.beams.filter(b => b.a !== j && b.b !== j); dropOrphans(); }, S.erasing === 1);
  } else {
    const b = pickBeam(x, y);
    if (!b) return;
    change(() => { S.design.beams = S.design.beams.filter(q => q.id !== b); dropOrphans(); }, S.erasing === 1);
  }
  S.erasing = 2;
  sfx('erase');
}
function setTool(t) {
  if (!TOOLS.includes(t) || S.mode !== 'build') return;
  S.tool = t;
  S.drag = null;
  refreshButtons();
}

/* ---------- levels ---------- */
function setLevel(i, card = true) {
  if (S.mode === 'sim') stopTest();
  S.li = clamp(i | 0, 0, LEVELS.length - 1);
  S.L = LEVELS[S.li];
  S.save.li = S.li;
  S.design = cleanDesign(S.save.designs[S.L.id], S.L) || { joints: [], beams: [] };
  S.hist = []; S.fut = []; S.drag = null; S.hover = null; S.tool = 'road';
  reindex();
  fit();
  writeSave();
  $('lvlNo').textContent = 'Level ' + (S.li + 1);
  $('lvlName').textContent = S.L.name;
  refreshBudget();
  refreshButtons();
  hide('result'); hide('picker');
  if (card) showHint(); else hide('card');
}
function showHint() {
  const L = S.L, best = S.save.done[L.id];
  $('cardNo').textContent = 'Level ' + (S.li + 1) + ' of ' + LEVELS.length;
  $('cardTitle').textContent = L.name;
  $('cardHint').textContent = L.hint;
  $('cardBudget').textContent = L.budget === Infinity ? 'No limit' : money(L.budget);
  $('cardVeh').textContent = (L.vehicles || ['car']).map(k => P.VEHICLES[k].name).join(' + ');
  $('cardBest').textContent = best != null ? 'Cleared for ' + money(best) : 'Not cleared yet';
  show('card');
}
function openPicker() {
  if (S.mode === 'sim') stopTest();
  const list = $('levels');
  list.textContent = '';
  LEVELS.forEach((L, i) => {
    const best = S.save.done[L.id];
    const b = document.createElement('button');
    b.className = 'lv' + (i === S.li ? ' cur' : '') + (best != null ? ' done' : '');
    b.dataset.i = i;
    const n = document.createElement('span'); n.className = 'n'; n.textContent = i + 1;
    const t = document.createElement('span'); t.className = 't';
    const name = document.createElement('b'); name.textContent = L.name;
    const sub = document.createElement('small');
    sub.textContent = best != null ? 'Cleared for ' + money(best) : L.budget === Infinity ? 'Free build' : 'Budget ' + money(L.budget);
    t.append(name, sub);
    b.append(n, t);
    list.append(b);
  });
  show('picker');
  const cur = list.querySelector('.cur');
  if (cur) cur.focus();
}

/* ---------- test mode ---------- */
function startTest() {
  if (S.mode === 'sim') return;
  S.drag = null; S.hover = null;
  S.world = new P.World(S.L, S.design);
  S.mode = 'sim'; S.acc = 0; S.parts = []; S.endAt = 0; S.shown = false;
  hide('card'); hide('result');
  refreshButtons();
  sfx('go');
}
function stopTest() {
  if (S.mode !== 'sim') return;
  S.mode = 'build'; S.world = null; S.parts = [];
  hide('result');
  refreshButtons();
}
function simulate(dt) {
  const w = S.world, step = w.dt * (S.slow ? 0.25 : 1);
  S.acc += dt;
  let n = 0;
  while (S.acc >= w.dt && n < 8) { w.step(step); S.acc -= w.dt; n++; }
  if (n === 8) S.acc = 0;
  for (const e of w.events) {
    if (e.type === 'break') {
      const col = STYLE[e.key].fill;
      for (let i = 0; i < 9; i++) S.parts.push({ k: 'chip', x: e.x, y: e.y, vx: (Math.random() - 0.5) * 6, vy: Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 20, l: 1.4, c: col });
      S.shake = Math.min(9, S.shake + 4);
      sfx('crack');
    } else if (e.type === 'splash') {
      for (let i = 0; i < 34; i++) S.parts.push({ k: 'drop', x: e.x + (Math.random() - 0.5) * 2.4, y: e.y, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 5, l: 1.6 });
      S.shake = Math.min(9, S.shake + 3);
      sfx('splash');
    }
  }
  w.events.length = 0;
  if (w.status !== 'running') {
    const now = performance.now();
    if (!S.endAt) S.endAt = now;
    else if (!S.shown && now - S.endAt > (w.status === 'success' ? 1200 : 1700)) showResult();
  }
}
function showResult() {
  S.shown = true;
  const w = S.world, L = S.L, cost = P.designCost(L, S.design);
  const names = (L.vehicles || ['car']).map(k => P.VEHICLES[k].name.toLowerCase());
  const who = names.length > 1 ? 'Both vehicles' : 'The ' + names[0];
  let title, text, acts;
  if (w.status === 'success' && cost <= L.budget) {
    const prev = S.save.done[L.id], better = prev == null || cost < prev;
    if (better) { S.save.done[L.id] = cost; writeSave(); }
    title = 'It holds!';
    text = L.budget === Infinity
      ? who + ' made it across. Total cost ' + money(cost) + '.'
      : who + ' made it across for ' + money(cost) + ' of your ' + money(L.budget) + ' budget.' + (better && prev != null ? ' New best!' : '');
    acts = S.li < LEVELS.length - 1 ? [['next', 'Next level', 1], ['build', 'Keep building']] : [['levels', 'All levels', 1], ['build', 'Keep building']];
    sfx('win');
  } else if (w.status === 'success') {
    title = 'Made it, but over budget';
    text = 'It works, but it cost ' + money(cost) + '. Trim ' + money(cost - L.budget) + ' to clear the level.';
    acts = [['build', 'Back to building', 1], ['again', 'Watch again']];
    sfx('meh');
  } else {
    if (w.reason === 'splash' && w.broke) {
      title = 'Collapse!';
      text = 'A ' + w.firstBreak.mat.name.toLowerCase() + ' beam snapped first. Turn on Stress view and watch which beams turn red.';
    } else if (w.reason === 'splash') {
      title = 'Splash!';
      text = (names.length > 1 ? 'A vehicle' : who) + ' fell in. Make sure road beams run all the way from anchor to anchor.';
    } else {
      title = 'Stuck';
      text = (names.length > 1 ? 'A vehicle' : who) + ' couldn’t get across. Look for steep, broken or bumpy spots in the road.';
    }
    acts = [['build', 'Back to building', 1], ['again', 'Watch again']];
    sfx('fail');
  }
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
  const sim = S.mode === 'sim';
  document.querySelectorAll('.mat').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.tool === S.tool));
    b.disabled = sim;
  });
  $('undo').disabled = sim || !S.hist.length;
  $('clear').disabled = sim || !S.design.beams.length;
  $('test').classList.toggle('stop', sim);
  $('testLabel').textContent = sim ? 'Stop' : 'Test';
  $('simbar').hidden = !sim;
  $('stressBtn').setAttribute('aria-pressed', String(S.stress));
  $('slowBtn').setAttribute('aria-pressed', String(S.slow));
  $('snd').setAttribute('aria-pressed', String(S.sound));
  cv.style.cursor = sim ? 'default' : 'crosshair';
}

/* ---------- view ---------- */
function fit() {
  const r = stage.getBoundingClientRect();
  const w = Math.max(1, r.width), h = Math.max(1, r.height), dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const b = bounds(S.L);
  if (w < h) { b.x0 = S.L.left.edge - 3.6; b.x1 = S.L.right.edge + 4.8; }
  const s = Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0));
  S.v = { s, w, h, dpr, ox: w / 2 - (b.x0 + b.x1) / 2 * s, oy: h / 2 + (b.y0 + b.y1) / 2 * s };
  S.scene = makeScene();
}
const wx = p => (p - S.v.ox) / S.v.s, wy = p => (S.v.oy - p) / S.v.s;
const sx = x => S.v.ox + x * S.v.s, sy = y => S.v.oy - y * S.v.s;
const px = n => n / S.v.s;
function worldT(dx = 0, dy = 0) { const v = S.v; ctx.setTransform(v.dpr * v.s, 0, 0, -v.dpr * v.s, v.dpr * (v.ox + dx), v.dpr * (v.oy + dy)); }
function screenT() { ctx.setTransform(S.v.dpr, 0, 0, S.v.dpr, 0, 0); }

function makeScene() {
  const L = S.L, R = rng(17 + S.li * 131), horizon = Math.max(L.left.top, L.right.top) + 0.6, low = L.water - 3;
  const sky = Math.max(1.5, wy(0) - horizon);
  const layer = (amp, a, b, dip) => {
    const pts = [];
    let x = wx(-60), y = horizon + amp * (0.4 + R() * 0.6);
    const end = wx(S.v.w + 60);
    pts.push([x, low], [x, y]);
    while (x < end) {
      x += a + R() * (b - a); pts.push([x, y]);
      const ny = R() < dip ? horizon + amp * 0.1 : horizon + amp * (0.4 + R() * 0.6);
      x += 0.3 + R() * 0.7; pts.push([x, ny]); y = ny;
    }
    pts.push([x, low]);
    return pts;
  };
  const bushes = [];
  const flagX = L.right.edge + 4;
  for (let i = 0; i < 16; i++) {
    const left = i < 8, x = left ? L.left.edge - 1.2 - R() * 13 : L.right.edge + 1.2 + R() * 13;
    if (!left && Math.abs(x - flagX) < 1) continue;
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
}

function drawWater(C, t, front) {
  const L = S.L, x0 = wx(-20), x1 = wx(S.v.w + 20), yb = wy(S.v.h + 20), y0 = L.water;
  const g = ctx.createLinearGradient(0, y0, 0, Math.min(yb, y0 - 0.5));
  g.addColorStop(0, C.waterTop); g.addColorStop(1, C.waterLow);
  const amp = reduced.matches ? 0 : 0.05, tt = reduced.matches ? 0 : t;
  ctx.globalAlpha = front ? 0.58 : 1;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x0, yb);
  for (let x = x0; x <= x1 + 0.4; x += 0.4) ctx.lineTo(x, y0 + Math.sin(x * 1.3 + tt * 1.6) * amp + Math.sin(x * 0.55 - tt * 0.9) * amp);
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
  const lt = L.left.top + RH, rt = L.right.top + RH;
  rockFace(xl, L.left.edge, lt, yb, C, 11, [L.left.edge, -1, C.rockLite, 0.55], [null]);
  rockFace(L.right.edge, xr, rt, yb, C, 23, [null], [L.right.edge, 1, C.rockShade, 0.6]);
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
    const at = y => a + (b - a) * (y - base) / (top - base);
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
    for (const [s, col] of [[-1, st.edge], [1, st.lite]]) {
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
  const k0 = Math.ceil((L.water + 0.25) / GRID), k1 = Math.floor(Math.min(b.y1 + 1, wy(0)) / GRID);
  ctx.fillStyle = C.grid;
  for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
    const x = i * GRID, y = k * GRID;
    if (blocked(x, y)) continue;
    const rr = (i % 2 === 0 && k % 2 === 0) ? r * 1.4 : r;
    ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
}

function drawFlag(t) {
  const L = S.L, x = L.right.edge + 4, base = L.right.top + RH, h = 2.6, q = 0.26;
  ctx.strokeStyle = '#1d1f23'; ctx.lineWidth = 0.1; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x, base + h); ctx.stroke();
  ctx.strokeStyle = '#eceae3'; ctx.lineWidth = 0.06;
  ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x, base + h); ctx.stroke();
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) {
    const wave = reduced.matches ? 0 : Math.sin(t * 4 - c * 0.9) * 0.05 * c;
    ctx.fillStyle = (c + r) % 2 ? '#1d1f23' : '#f6f4ee';
    ctx.fillRect(x + 0.04 + c * q, base + h - 0.05 - (r + 1) * q + wave, q + 0.005, q + 0.005);
  }
}

function beam(ax, ay, bx, by, key, stress, rest) {
  const st = STYLE[key], C = S.night ? NIGHT : DAY, cable = key === 'cable';
  const base = cable ? C.cable : st.fill;
  let fill = base;
  if (S.mode === 'sim') {
    if (S.stress) fill = stressCol(stress);
    else if (stress > 0.4) fill = mix(base, RED, smooth(0.4, 1, stress) * 0.92);
  }
  const w = Math.max(st.w, px(cable ? 1.8 : 3.2));
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay);
  const len = Math.hypot(bx - ax, by - ay);
  if (cable && rest && len < rest - 0.002) {
    const sag = Math.sqrt(rest * rest - len * len) * 0.45;
    ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 - sag, bx, by);
  } else ctx.lineTo(bx, by);
  if (!cable) { ctx.strokeStyle = st.edge; ctx.lineWidth = w + Math.max(0.06, px(2.4)); ctx.stroke(); }
  ctx.strokeStyle = fill; ctx.lineWidth = w; ctx.stroke();
  if (key === 'road') {
    ctx.strokeStyle = PAINT; ctx.lineWidth = Math.max(0.035, px(1.2)); ctx.setLineDash([0.32, 0.28]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
  } else if (!cable && !(S.mode === 'sim' && S.stress)) {
    const o = w * 0.2;
    ctx.strokeStyle = st.lite; ctx.globalAlpha = 0.7; ctx.lineWidth = w * 0.26;
    ctx.beginPath(); ctx.moveTo(ax, ay + o); ctx.lineTo(bx, by + o); ctx.stroke(); ctx.globalAlpha = 1;
  }
}

function joint(x, y, anchor, ring) {
  const r = anchor ? Math.max(0.2, px(6)) : Math.max(0.11, px(4.2));
  circle(x, y, r);
  ctx.fillStyle = anchor ? '#e2483d' : '#f7f3e8'; ctx.fill();
  ctx.lineWidth = Math.max(0.035, px(1.6)); ctx.strokeStyle = anchor ? '#7a1c14' : '#202226'; ctx.stroke();
  if (anchor) { circle(x, y, r * 0.36); ctx.fillStyle = '#ffd5cb'; ctx.fill(); }
  if (ring) { circle(x, y, r + px(5)); ctx.strokeStyle = ring; ctx.lineWidth = px(2.5); ctx.stroke(); }
}

function drawBridge() {
  const sim = S.mode === 'sim' && S.world;
  const del = !sim && S.tool === 'erase' && S.hover;
  const hotJ = del && S.hover.type === 'joint' ? S.hover.id : null;
  const hotB = del && S.hover.type === 'beam' ? S.hover.id : null;
  for (const pass of [0, 1]) {
    if (sim) {
      for (const b of S.world.beams) {
        if (b.broken || (b.key === 'road') !== !!pass) continue;
        beam(b.a.x, b.a.y, b.b.x, b.b.y, b.key, b.stress, b.key === 'cable' ? b.rest : 0);
      }
    } else {
      for (const b of S.design.beams) {
        if ((b.mat === 'road') !== !!pass) continue;
        const A = S.jm.get(b.a), B = S.jm.get(b.b);
        beam(A.x, A.y, B.x, B.y, b.mat, 0, 0);
        if (b.id === hotB || (hotJ && (b.a === hotJ || b.b === hotJ))) {
          ctx.strokeStyle = 'rgba(229,72,59,0.75)'; ctx.lineWidth = Math.max(0.3, px(8));
          ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
        }
      }
    }
  }
  if (sim) {
    for (const n of S.world.nodes) if (n.kind === 'joint') joint(n.x, n.y, false);
    S.L.anchors.forEach(a => joint(a[0], a[1], true));
  } else {
    const ring = id => {
      if (S.drag && S.drag.end && S.drag.end.joint === id) return PAINT;
      if (S.drag && S.drag.from === id) return PAINT;
      if (!S.drag && S.hover && S.hover.type === 'joint' && S.hover.id === id) return S.tool === 'erase' ? RED : PAINT;
      return null;
    };
    for (const [id, j] of S.jm) joint(j.x, j.y, !!j.anchor, ring(id));
  }
}

const CAR = new Path2D('M-1.95 -0.62 L1.92 -0.62 Q2.1 -0.6 2.1 -0.4 L2.08 -0.12 Q2.05 0 1.85 0.03 L1.15 0.1 Q0.95 0.14 0.8 0.3 L0.5 0.56 Q0.42 0.63 0.3 0.63 L-0.7 0.64 Q-0.86 0.64 -0.96 0.55 L-1.5 0.15 L-1.98 0.08 Q-2.08 0.05 -2.08 -0.08 L-2.05 -0.5 Q-2.03 -0.62 -1.95 -0.62 Z');
const CAB = new Path2D('M0.92 -0.36 L3.06 -0.36 L3.1 0.55 Q3.08 0.7 2.92 0.8 L2.52 1.38 Q2.44 1.46 2.3 1.46 L1.0 1.46 Q0.92 1.46 0.92 1.38 Z');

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
  ctx.beginPath(); ctx.moveTo(0.62, 0.2); ctx.lineTo(0.36, 0.46); ctx.stroke();
  ctx.strokeStyle = '#1e5db8'; ctx.lineWidth = 0.03;
  ctx.beginPath(); ctx.moveTo(-0.15, 0.13); ctx.lineTo(-0.15, -0.42); ctx.stroke();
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
  for (let x = -2.95; x < 0.7; x += 0.45) { ctx.beginPath(); ctx.moveTo(x, -0.3); ctx.lineTo(x, 1.53); ctx.stroke(); }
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
  ctx.beginPath(); ctx.moveTo(2.45, 0.8); ctx.lineTo(2.22, 1.15); ctx.stroke();
  ctx.fillStyle = '#2a2c31'; ctx.fillRect(2.98, -0.56, 0.24, 0.32);
  ctx.fillStyle = '#fff4c2'; ctx.fillRect(3.0, 0.1, 0.1, 0.22);
  ctx.fillStyle = '#5d626b'; ctx.fillRect(0.8, 0.95, 0.09, 0.95);
  ctx.strokeStyle = '#8a5d06'; ctx.lineWidth = 0.035; ctx.stroke(CAB);
}

function wheel(x, y, r, rot) {
  circle(x, y, r); ctx.fillStyle = '#1b1d21'; ctx.fill();
  circle(x, y, r * 0.56); ctx.fillStyle = '#cdd2da'; ctx.fill();
  ctx.strokeStyle = '#6b7078'; ctx.lineWidth = r * 0.1; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = rot + i * 1.2566;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.16, y + Math.sin(a) * r * 0.16); ctx.lineTo(x + Math.cos(a) * r * 0.46, y + Math.sin(a) * r * 0.46); ctx.stroke();
  }
  circle(x, y, r * 0.15); ctx.fillStyle = '#6b7078'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r * 0.84, 0.35, 1.35); ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = r * 0.08; ctx.stroke();
}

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
    ctx.beginPath(); ctx.ellipse(mx - dy * 0.1, gy + 0.03, sp.key === 'car' ? 2.1 : 3.3, 0.13, Math.atan2(dy, dx), 0, 7); ctx.fill();
  }
  ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.atan2(dy, dx));
  if (S.night) {
    const fx = sp.key === 'car' ? 2.05 : 3.05, fy = sp.key === 'car' ? -0.14 : 0.2;
    const g = ctx.createLinearGradient(fx, 0, fx + 5, 0);
    g.addColorStop(0, 'rgba(255,240,190,0.45)'); g.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(fx, fy + 0.08); ctx.lineTo(fx + 5, fy + 0.9); ctx.lineTo(fx + 5, fy - 1.1); ctx.lineTo(fx, fy - 0.08); ctx.closePath(); ctx.fill();
  }
  if (sp.key === 'car') carBody(C); else truckBody(C);
  ctx.restore();
  for (const w of W) wheel(w.x, w.y, sp.radius, w.rot || 0);
}

let parked = null;
function parkedVehicles() {
  const L = S.L;
  if (parked && parked.L === L) return parked.list;
  const list = (L.vehicles || ['car']).map((k, i) => {
    const spec = P.VEHICLES[k], cx = L.left.edge - 5 - 9 * i, y = L.left.top + RH + spec.radius;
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
  beam(A.x, A.y, E.x, E.y, S.tool, 0, 0);
  ctx.globalAlpha = 1;
  if (!E.ok) {
    ctx.strokeStyle = 'rgba(229,72,59,0.85)'; ctx.lineWidth = Math.max(0.22, px(6));
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(E.x, E.y); ctx.stroke();
  }
  if (!E.joint) joint(E.x, E.y, false, E.ok ? PAINT : RED);
}

function drawLabels() {
  const d = S.drag;
  if (!d || !d.end || d.end.x == null || d.end.len == null) return;
  const E = d.end, mat = M[S.tool];
  const text = E.ok
    ? E.len.toFixed(1) + ' m · ' + money(E.len * mat.cost) + (E.clamped ? ' · max length' : '')
    : (E.why || 'Can’t build here');
  ctx.font = '600 14px Overpass, system-ui, sans-serif';
  const w = ctx.measureText(text).width + 20, x = clamp(sx(E.x) + 16, 8, S.v.w - w - 8), y = clamp(sy(E.y) - 40, 8, S.v.h - 36);
  ctx.fillStyle = E.ok ? 'rgba(30,32,36,0.92)' : 'rgba(150,30,22,0.95)';
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, 28, 14) : ctx.rect(x, y, w, 28); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 10, y + 14.5);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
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
  drawTowers();
  drawGround(C);
  if (S.mode === 'build') drawGrid(C);
  drawFlag(t);
  drawBridge();
  drawVehicles(C);
  drawWater(C, t, true);
  drawParticles(dt);
  if (S.mode === 'build') drawEditor();
  screenT();
  if (S.mode === 'build') drawLabels();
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
    else if (n === 'crack') {
      const now = performance.now();
      if (now - lastCrack < 80) return;
      lastCrack = now; noise(0.25, 0.35, 3000, 300); tone(110, 0.14, 'square', 0.04, 0, 55);
    }
    else if (n === 'splash') noise(0.8, 0.32, 1600, 160);
    else if (n === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.24, 'triangle', 0.07, i * 0.09));
    else if (n === 'fail') { tone(392, 0.2, 'triangle', 0.06); tone(277, 0.36, 'triangle', 0.06, 0.16); }
    else if (n === 'meh') { tone(523, 0.16, 'triangle', 0.06); tone(494, 0.28, 'triangle', 0.06, 0.13); }
  } catch (e) { /* audio refused */ }
}

/* ---------- input ---------- */
function toWorld(e) { const r = cv.getBoundingClientRect(); return [wx(e.clientX - r.left), wy(e.clientY - r.top)]; }
function hoverAt(x, y) {
  if (S.mode !== 'build' || S.drag) { S.hover = null; return; }
  const j = pickJoint(x, y);
  if (S.tool === 'erase') {
    if (j && j[0] === 'J') S.hover = { type: 'joint', id: j };
    else { const b = pickBeam(x, y); S.hover = b ? { type: 'beam', id: b } : null; }
  } else S.hover = j ? { type: 'joint', id: j } : null;
  cv.style.cursor = S.hover ? 'pointer' : 'crosshair';
}
cv.addEventListener('pointerdown', e => {
  audio();
  if (S.mode !== 'build') return;
  const [x, y] = toWorld(e);
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (e.button === 2 || (e.button === 0 && S.tool === 'erase')) {
    S.erasing = 1; S.hover = null; eraseAt(x, y); return;
  }
  if (e.button !== 0) return;
  const j = pickJoint(x, y);
  if (j) { S.drag = { from: j, end: endPoint(j, x, y) }; S.hover = null; hide('card'); }
  else toast('Start from a joint: a red anchor or a white dot');
});
cv.addEventListener('pointermove', e => {
  const [x, y] = toWorld(e);
  if (S.mode !== 'build') return;
  if (S.drag) S.drag.end = endPoint(S.drag.from, x, y);
  else if (S.erasing && e.buttons) eraseAt(x, y);
  hoverAt(x, y);
});
cv.addEventListener('pointerup', e => {
  if (S.erasing) { S.erasing = 0; return; }
  const d = S.drag;
  if (!d) return;
  S.drag = null;
  const [x, y] = toWorld(e);
  const end = endPoint(d.from, x, y);
  if (end.ok) placeBeam(d.from, end);
  else if (end.why) toast(end.why);
  hoverAt(x, y);
});
cv.addEventListener('pointercancel', () => { S.drag = null; S.erasing = 0; });
cv.addEventListener('pointerleave', () => { if (!S.drag) S.hover = null; });
cv.addEventListener('contextmenu', e => e.preventDefault());

document.querySelectorAll('.mat').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
document.querySelectorAll('.mat small').forEach(el => {
  const m = M[el.dataset.info];
  if (m) el.textContent = '$' + m.cost + '/m · ' + m.maxLen + ' m';
});
$('undo').addEventListener('click', undo);
$('clear').addEventListener('click', clearAll);
$('test').addEventListener('click', () => { audio(); S.mode === 'sim' ? stopTest() : startTest(); });
$('lvl').addEventListener('click', openPicker);
$('help').addEventListener('click', () => { if (S.mode === 'sim') stopTest(); showHint(); });
$('snd').addEventListener('click', () => {
  S.sound = !S.sound; S.save.sound = S.sound; writeSave();
  if (S.sound) { audio(); sfx('place'); }
  refreshButtons();
});
$('stressBtn').addEventListener('click', () => { S.stress = !S.stress; refreshButtons(); });
$('slowBtn').addEventListener('click', () => { S.slow = !S.slow; refreshButtons(); });
$('go').addEventListener('click', () => hide('card'));
$('closePicker').addEventListener('click', () => hide('picker'));
$('picker').addEventListener('click', e => {
  const b = e.target.closest('[data-i]');
  if (b) setLevel(+b.dataset.i);
  else if (e.target.id === 'picker') hide('picker');
});
$('resActs').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });

addEventListener('keydown', e => {
  const k = e.key, mod = e.ctrlKey || e.metaKey;
  if (mod && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (mod || e.altKey) return;
  if (k === 'Escape') {
    if (S.drag) S.drag = null;
    else if (!$('picker').hidden) hide('picker');
    else if (!$('result').hidden) stopTest();
    else if (!$('card').hidden) hide('card');
    return;
  }
  if (!$('picker').hidden) return;
  const focusKey = e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible');
  if (k === ' ' && !focusKey) { e.preventDefault(); audio(); S.mode === 'sim' ? stopTest() : startTest(); return; }
  if (S.mode === 'build') {
    const i = '12345'.indexOf(k);
    if (i >= 0) setTool(TOOLS[i]);
    else if (k === 'x' || k === 'Delete' || k === 'Backspace') setTool('erase');
  } else if (k === 's') { S.stress = !S.stress; refreshButtons(); }
  else if (k === 'm') { S.slow = !S.slow; refreshButtons(); }
});

/* ---------- boot ---------- */
function start(data) {
  const saved = readSave(), base = data && data.designs ? data : (saved || {});
  S.save = {
    li: +base.li || 0,
    done: base.done && typeof base.done === 'object' ? base.done : {},
    designs: base.designs && typeof base.designs === 'object' ? base.designs : {},
    sound: base.sound !== false
  };
  S.sound = S.save.sound;
  const ro = new ResizeObserver(() => fit());
  ro.observe(stage);
  setLevel(S.save.li, true);
  requestAnimationFrame(t => { last = t; frame(t); });
}
try { window.claude?.hot?.snapshot?.(() => S.save); } catch (e) { /* no hot reload */ }
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
})();
