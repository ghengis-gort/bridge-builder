/* Bridge Builder physics.
   XPBD "small steps" solver: pin-jointed beams with real axial forces,
   tension-only cables, beams that snap when overloaded, and soft-body
   vehicles whose wheels drive on road beams. Units: metres, kg, N, seconds (y up). */
(function (root) {
  'use strict';

  var G = 9.81;
  var ROAD_HALF = 0.12;   // half thickness of the road deck and the ground skin (m)
  var GRID = 0.5;         // build grid (m)

  var MATERIALS = {
    road:  { key: 'road',  name: 'Road',  cost: 100, maxLen: 2.0, density: 60, compliance: 2.5e-7, strength: 32000, tensionOnly: false, drivable: true },
    wood:  { key: 'wood',  name: 'Wood',  cost: 50,  maxLen: 2.5, density: 15, compliance: 5e-7,   strength: 18000, tensionOnly: false, drivable: false },
    steel: { key: 'steel', name: 'Steel', cost: 150, maxLen: 3.0, density: 30, compliance: 1.2e-7, strength: 55000, tensionOnly: false, drivable: false },
    cable: { key: 'cable', name: 'Cable', cost: 60,  maxLen: 10,  density: 4,  compliance: 2.5e-7, strength: 45000, tensionOnly: true,  drivable: false }
  };

  var VEHICLES = {
    car:   { key: 'car',   name: 'Car',   wheelX: [-1.15, 1.15],      radius: 0.36, bodyH: 0.55, wheelMass: 100, bodyMass: 250, speed: 3.4, mu: 1.0,  suspension: 3e-5 },
    truck: { key: 'truck', name: 'Truck', wheelX: [-2.3, -1.15, 2.1], radius: 0.46, bodyH: 0.75, wheelMass: 220, bodyMass: 580, speed: 2.8, mu: 0.95, suspension: 1.5e-5 }
  };

  function dist(ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }

  /* ---------- design helpers (shared by the editor and the tests) ---------- */

  function jointPos(level, design, id) {
    if (id.charAt(0) === 'A') {
      var a = level.anchors[+id.slice(1)];
      return a ? { x: a[0], y: a[1] } : null;
    }
    for (var i = 0; i < design.joints.length; i++) if (design.joints[i].id === id) return design.joints[i];
    return null;
  }

  function beamLength(level, design, b) {
    var A = jointPos(level, design, b.a), B = jointPos(level, design, b.b);
    return A && B ? dist(A.x, A.y, B.x, B.y) : 0;
  }

  function designCost(level, design) {
    var total = 0;
    for (var i = 0; i < design.beams.length; i++) {
      var b = design.beams[i];
      total += beamLength(level, design, b) * MATERIALS[b.mat].cost;
    }
    return Math.round(total);
  }

  /* ---------- the world ---------- */

  function World(level, design, opts) {
    opts = opts || {};
    this.level = level;
    this.nodes = [];
    this.beams = [];
    this.links = [];
    this.surfaces = [];
    this.vehicles = [];
    this.events = [];
    this.time = 0;
    this.dt = 1 / 120;
    this.substeps = opts.substeps || 16;
    this.beamDamping = opts.beamDamping != null ? opts.beamDamping : 60;
    this.linkDamping = 25;
    this.status = 'running';
    this.reason = '';
    this.endTime = 0;
    this.maxStress = 0;
    this.maxBeam = null;
    this.broke = 0;
    this.firstBreak = null;
    this.finishX = level.right.edge + 3.5;
    this.build(design);
  }

  World.prototype.addNode = function (x, y, m, kind) {
    var n = { x: x, y: y, px: x, py: y, vx: 0, vy: 0, m: m, w: m > 0 ? 1 / m : 0, kind: kind, veh: null };
    this.nodes.push(n);
    return n;
  };

  World.prototype.addBeam = function (A, B, key, rest, debris) {
    var mat = MATERIALS[key];
    var len = rest != null ? rest : dist(A.x, A.y, B.x, B.y);
    var b = {
      a: A, b: B, mat: mat, key: key, rest: len, comp: mat.compliance * len,
      strength: debris ? Infinity : mat.strength,
      force: 0, fs: 0, stress: 0, peak: 0, broken: false, debris: !!debris, ref: null
    };
    this.beams.push(b);
    return b;
  };

  World.prototype.addLink = function (A, B, compliance) {
    this.links.push({ a: A, b: B, rest: dist(A.x, A.y, B.x, B.y), comp: compliance, broken: false });
  };

  World.prototype.addSurface = function (x1, y1, x2, y2) {
    this.surfaces.push({
      a: { x: x1, y: y1, px: x1, py: y1, w: 0 },
      b: { x: x2, y: y2, px: x2, py: y2, w: 0 }
    });
  };

  World.prototype.build = function (design) {
    var lv = this.level, self = this, map = {};
    lv.anchors.forEach(function (a, i) { map['A' + i] = self.addNode(a[0], a[1], 0, 'anchor'); });
    design.joints.forEach(function (j) { if (!map[j.id]) map[j.id] = self.addNode(j.x, j.y, 0, 'joint'); });
    design.beams.forEach(function (d) {
      var A = map[d.a], B = map[d.b];
      if (!A || !B || A === B || !MATERIALS[d.mat]) return;
      var b = self.addBeam(A, B, d.mat);
      b.ref = d.id;
      var m = MATERIALS[d.mat].density * b.rest;
      A.m += m / 2; B.m += m / 2;
    });
    this.nodes.forEach(function (n) {
      if (n.kind === 'anchor') { n.w = 0; return; }
      n.m = Math.max(n.m, 12);
      n.w = 1 / n.m;
    });

    var L = lv.left, R = lv.right, low = lv.water - 4, far = 80;
    this.addSurface(L.edge - far, L.top, L.edge, L.top);
    this.addSurface(L.edge, L.top, L.edge, low);
    this.addSurface(R.edge, R.top, R.edge + far, R.top);
    this.addSurface(R.edge, low, R.edge, R.top);
    (lv.pillars || []).forEach(function (p) {
      self.addSurface(p.x - p.hw, p.top, p.x + p.hw, p.top);
      self.addSurface(p.x - p.hw, low, p.x - p.hw, p.top);
      self.addSurface(p.x + p.hw, p.top, p.x + p.hw, low);
    });

    var back = 0;
    (lv.vehicles || ['car']).forEach(function (type) {
      self.addVehicle(type, L.edge - 5 - back);
      back += 9;
    });
  };

  World.prototype.addVehicle = function (type, cx) {
    var spec = VEHICLES[type], lv = this.level, self = this;
    var v = { type: type, spec: spec, wheels: [], bodies: [], driving: false, done: false, best: -1e9, bestTime: 0 };
    var wy = lv.left.top + ROAD_HALF + spec.radius + 0.01;
    spec.wheelX.forEach(function (ox) {
      var w = self.addNode(cx + ox, wy, spec.wheelMass, 'wheel');
      w.r = spec.radius; w.veh = v; w.rot = 0;
      var b = self.addNode(cx + ox, wy + spec.bodyH, spec.bodyMass, 'body');
      b.veh = v;
      v.wheels.push(w); v.bodies.push(b);
    });
    var W = v.wheels, B = v.bodies, s = spec.suspension;
    for (var i = 0; i < W.length; i++) {
      this.addLink(W[i], B[i], s);
      if (i + 1 < W.length) {
        this.addLink(W[i], W[i + 1], 0);
        this.addLink(B[i], B[i + 1], 0);
        this.addLink(W[i], B[i + 1], s);
        this.addLink(B[i], W[i + 1], s);
      }
    }
    this.vehicles.push(v);
  };

  /* Wheel against a segment A-B (A, B may be movable bridge nodes or static ground). */
  World.prototype.contact = function (wh, v, A, B, h) {
    var abx = B.x - A.x, aby = B.y - A.y;
    var L2 = abx * abx + aby * aby;
    if (L2 < 1e-12) return;
    var t = ((wh.x - A.x) * abx + (wh.y - A.y) * aby) / L2;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    var dx = wh.x - (A.x + abx * t), dy = wh.y - (A.y + aby * t);
    var R = wh.r + ROAD_HALF;
    var d2 = dx * dx + dy * dy;
    if (d2 >= R * R || d2 < 1e-12) return;
    var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = R - d;
    var ua = 1 - t, ub = t, wA = A.w * ua, wB = B.w * ub;
    var ws = wh.w + A.w * ua * ua + B.w * ub * ub;
    var dl = pen / ws;
    wh.x += wh.w * dl * nx; wh.y += wh.w * dl * ny;
    A.x -= wA * dl * nx; A.y -= wA * dl * ny;
    B.x -= wB * dl * nx; B.y -= wB * dl * ny;
    wh.touch = true;
    if (ny < 0.35) return;               // walls and undersides: no traction
    // traction: drive towards the target speed, limited by the friction cone
    var tx = ny, ty = -nx;
    var cmx = ua * (A.x - A.px) + ub * (B.x - B.px);
    var cmy = ua * (A.y - A.py) + ub * (B.y - B.py);
    var rel = (wh.x - wh.px - cmx) * tx + (wh.y - wh.py - cmy) * ty;
    var corr = (v.driving ? v.spec.speed * h : 0) - rel;
    var lim = v.spec.mu * pen;
    if (corr > lim) corr = lim; else if (corr < -lim) corr = -lim;
    var dt = corr / ws;
    wh.x += wh.w * dt * tx; wh.y += wh.w * dt * ty;
    A.x -= wA * dt * tx; A.y -= wA * dt * ty;
    B.x -= wB * dt * tx; B.y -= wB * dt * ty;
  };

  World.prototype.dampAxial = function (list, d, beams) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.broken) continue;
      if (beams && c.mat.tensionOnly && c.force <= 0) continue;
      var A = c.a, B = c.b, ws = A.w + B.w;
      if (ws === 0) continue;
      var dx = B.x - A.x, dy = B.y - A.y, len = Math.sqrt(dx * dx + dy * dy);
      if (len < 1e-9) continue;
      dx /= len; dy /= len;
      var J = ((B.vx - A.vx) * dx + (B.vy - A.vy) * dy) * d / ws;
      A.vx += A.w * J * dx; A.vy += A.w * J * dy;
      B.vx -= B.w * J * dx; B.vy -= B.w * J * dy;
    }
  };

  World.prototype.breakBeam = function (b) {
    b.broken = true;
    var A = b.a, B = b.b;
    var len = dist(A.x, A.y, B.x, B.y) || 1e-6;
    var ux = (B.x - A.x) / len, uy = (B.y - A.y) / len, part = len * 0.46;
    var m = Math.max(5, b.mat.density * part * 0.5);
    var vx = (A.vx + B.vx) / 2, vy = (A.vy + B.vy) / 2;
    var n1 = this.addNode(A.x + ux * part, A.y + uy * part, m, 'debris');
    var n2 = this.addNode(B.x - ux * part, B.y - uy * part, m, 'debris');
    n1.vx = n2.vx = vx; n1.vy = n2.vy = vy;
    this.addBeam(A, n1, b.key, part, true);
    this.addBeam(n2, B, b.key, part, true);
    this.broke++;
    if (!this.firstBreak) this.firstBreak = b;
    this.events.push({ type: 'break', x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, key: b.key });
  };

  World.prototype.substep = function (h) {
    var nodes = this.nodes, beams = this.beams, links = this.links;
    var h2 = h * h, i, n, b, A, B, dx, dy, len, ws, C, dl, nx, ny;
    var r = Math.min(1, this.time / 0.6), gBridge = G * r * r * (3 - 2 * r);

    for (i = 0; i < nodes.length; i++) {
      n = nodes[i];
      n.px = n.x; n.py = n.y;
      if (n.w === 0) continue;
      n.vy -= (n.veh ? G : gBridge) * h;
      n.x += n.vx * h; n.y += n.vy * h;
    }

    for (i = 0; i < beams.length; i++) {
      b = beams[i];
      if (b.broken) continue;
      A = b.a; B = b.b;
      dx = B.x - A.x; dy = B.y - A.y; len = Math.sqrt(dx * dx + dy * dy); ws = A.w + B.w;
      if (len < 1e-9 || ws === 0) { b.force = 0; continue; }
      C = len - b.rest;
      if (b.mat.tensionOnly && C <= 0) { b.force = 0; continue; }
      dl = -C / (ws + b.comp / h2);
      nx = dx / len; ny = dy / len;
      A.x -= A.w * dl * nx; A.y -= A.w * dl * ny;
      B.x += B.w * dl * nx; B.y += B.w * dl * ny;
      b.force = -dl / h2;                          // + tension, - compression (N)
    }

    for (i = 0; i < links.length; i++) {
      b = links[i];
      A = b.a; B = b.b;
      dx = B.x - A.x; dy = B.y - A.y; len = Math.sqrt(dx * dx + dy * dy); ws = A.w + B.w;
      if (len < 1e-9 || ws === 0) continue;
      dl = -(len - b.rest) / (ws + b.comp / h2);
      nx = dx / len; ny = dy / len;
      A.x -= A.w * dl * nx; A.y -= A.w * dl * ny;
      B.x += B.w * dl * nx; B.y += B.w * dl * ny;
    }

    for (var vi = 0; vi < this.vehicles.length; vi++) {
      var v = this.vehicles[vi];
      for (var wi = 0; wi < v.wheels.length; wi++) {
        var wh = v.wheels[wi];
        wh.touch = false;
        for (var si = 0; si < this.surfaces.length; si++) this.contact(wh, v, this.surfaces[si].a, this.surfaces[si].b, h);
        for (i = 0; i < beams.length; i++) {
          b = beams[i];
          if (!b.broken && b.mat.drivable) this.contact(wh, v, b.a, b.b, h);
        }
      }
    }

    var inv = 1 / h;
    for (i = 0; i < nodes.length; i++) {
      n = nodes[i];
      if (n.w === 0) continue;
      n.vx = (n.x - n.px) * inv; n.vy = (n.y - n.py) * inv;
    }
    this.dampAxial(beams, Math.min(1, this.beamDamping * h), true);
    this.dampAxial(links, Math.min(1, this.linkDamping * h), false);

    var k = Math.min(1, h / 0.06), count = beams.length;
    for (i = 0; i < count; i++) {
      b = beams[i];
      if (b.broken) continue;
      b.fs += (b.force - b.fs) * k;
      b.stress = Math.abs(b.fs) / b.strength;
      if (b.stress > b.peak) b.peak = b.stress;
      if (!b.debris && b.stress > this.maxStress) { this.maxStress = b.stress; this.maxBeam = b; }
      if (b.stress > 1) this.breakBeam(b);
    }
  };

  World.prototype.fail = function (reason, v) {
    if (this.status !== 'running') return;
    this.status = 'fail';
    this.reason = reason;
    this.endTime = this.time;
    if (reason === 'splash' && v) {
      var x = 0;
      for (var i = 0; i < v.wheels.length; i++) x += v.wheels[i].x / v.wheels.length;
      this.events.push({ type: 'splash', x: x, y: this.level.water });
    }
  };

  World.prototype.checkVehicles = function () {
    var lv = this.level, t = this.time, all = true;
    for (var i = 0; i < this.vehicles.length; i++) {
      var v = this.vehicles[i], parts = v.wheels.concat(v.bodies);
      var minX = Infinity, maxX = -Infinity, minY = Infinity;
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j];
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
      }
      v.driving = t > 0.8;
      if (minY < lv.water + 0.1 && !v.splashed) {
        v.splashed = true;
        if (this.status === 'running') this.fail('splash', v);
        else this.events.push({ type: 'splash', x: (minX + maxX) / 2, y: lv.water });
      }
      if (!v.done && minX > this.finishX) v.done = true;
      if (!v.done) all = false;
      if (v.driving && !v.done) {
        if (maxX > v.best + 0.25) { v.best = maxX; v.bestTime = t; }
        else if (t - v.bestTime > 4) this.fail('stuck', v);
      }
    }
    if (all && this.status === 'running') { this.status = 'success'; this.endTime = t; }
    if (t > 60) this.fail('timeout');
  };

  World.prototype.step = function (dt) {
    var h = (dt || this.dt) / this.substeps;
    for (var s = 0; s < this.substeps; s++) { this.substep(h); this.time += h; }
    this.checkVehicles();
  };

  var api = {
    World: World, MATERIALS: MATERIALS, VEHICLES: VEHICLES, GRID: GRID, ROAD_HALF: ROAD_HALF, G: G,
    jointPos: jointPos, beamLength: beamLength, designCost: designCost, dist: dist
  };
  root.BridgePhysics = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
