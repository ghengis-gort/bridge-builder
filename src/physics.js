/* Bridge Builder physics.
   XPBD "small steps" solver: pin-jointed beams with real axial forces,
   tension-only cables and ropes, springs, hydraulic pistons in up to three
   phases, split joints, beams that snap when overloaded, soft-body vehicles
   whose wheels drive on road beams, checkpoint gates where traffic waits for
   the hydraulics, and a tall ship that needs the bridge out of its way.
   Units: metres, kg, N, seconds (y up). */
(function (root) {
  'use strict';

  var G = 9.81;
  var ROAD_HALF = 0.12;   // half thickness of the road deck and the ground skin (m)
  var GRID = 0.5;         // build grid (m)
  var PUSH = 1.6, PULL = 0.6, STROKE_TIME = 1.6;   // hydraulic stroke and its duration (s)
  var PHASES = 3;         // hydraulic phases (piston groups)

  /* damp scales the axial damping: springs keep most of their bounce. */
  var MATERIALS = {
    road:   { key: 'road',   name: 'Road',            cost: 100, maxLen: 2.0, density: 60, compliance: 2.5e-7, strength: 32000, tensionOnly: false, drivable: true },
    rroad:  { key: 'rroad',  name: 'Reinforced road', cost: 180, maxLen: 2.0, density: 80, compliance: 1.3e-7, strength: 64000, tensionOnly: false, drivable: true },
    wood:   { key: 'wood',   name: 'Wood',            cost: 50,  maxLen: 2.5, density: 15, compliance: 5e-7,   strength: 18000, tensionOnly: false, drivable: false },
    steel:  { key: 'steel',  name: 'Steel',           cost: 150, maxLen: 3.0, density: 30, compliance: 1.2e-7, strength: 55000, tensionOnly: false, drivable: false },
    rope:   { key: 'rope',   name: 'Rope',            cost: 25,  maxLen: 10,  density: 2.5, compliance: 7e-7,  strength: 20000, tensionOnly: true,  drivable: false },
    cable:  { key: 'cable',  name: 'Cable',           cost: 60,  maxLen: 10,  density: 4,  compliance: 2.5e-7, strength: 45000, tensionOnly: true,  drivable: false },
    spring: { key: 'spring', name: 'Spring',          cost: 80,  maxLen: 2.5, density: 18, compliance: 3e-5,   strength: 30000, tensionOnly: false, drivable: false, spring: true, damp: 0.1 },
    hydro:  { key: 'hydro',  name: 'Hydraulic',       cost: 200, maxLen: 3.0, density: 40, compliance: 1.2e-7, strength: 50000, tensionOnly: false, drivable: false, piston: true }
  };

  var VEHICLES = {
    car:   { key: 'car',   name: 'Car',        wheelX: [-1.15, 1.15],      radius: 0.36, bodyH: 0.55, wheelMass: 100, bodyMass: 250,  speed: 3.4, mu: 1.0,  suspension: 3e-5,   length: 4.2 },
    truck: { key: 'truck', name: 'Truck',      wheelX: [-2.3, -1.15, 2.1], radius: 0.46, bodyH: 0.75, wheelMass: 220, bodyMass: 580,  speed: 2.8, mu: 0.95, suspension: 1.5e-5, length: 6.4 },
    bus:   { key: 'bus',   name: 'Bus',        wheelX: [-2.5, 2.3],        radius: 0.48, bodyH: 0.95, wheelMass: 250, bodyMass: 1600, speed: 3.0, mu: 0.95, suspension: 1.2e-5, length: 7.4 },
    moto:  { key: 'moto',  name: 'Motorcycle', wheelX: [-0.72, 0.72],      radius: 0.34, bodyH: 0.5,  wheelMass: 45,  bodyMass: 85,   speed: 8.5, mu: 1.1,  suspension: 6e-5,   length: 2.2 },
    dump:  { key: 'dump',  name: 'Dump truck', wheelX: [-2.1, -0.9, 2.1],  radius: 0.56, bodyH: 0.85, wheelMass: 350, bodyMass: 1650, speed: 2.4, mu: 0.95, suspension: 5e-6,   length: 6.6 }
  };

  /* The ship sails along the river, which runs into the screen: it comes from far
     behind the bridge (z > 0), crosses the bridge's plane (z = 0) and passes the
     camera (z < 0). Its front-view outline must miss every beam while it crosses. */
  var SHIP = { start: 30, speed: 3.5, len: 9, openAt: 27, closeAt: -5, mast: 5.8 };

  function dist(ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }
  function smooth(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }

  /* ---------- geometry helpers ---------- */

  function cross(ax, ay, bx, by, cx, cy) { return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); }
  function segsCross(a, b, c, d) {
    var d1 = cross(c[0], c[1], d[0], d[1], a[0], a[1]), d2 = cross(c[0], c[1], d[0], d[1], b[0], b[1]);
    var d3 = cross(a[0], a[1], b[0], b[1], c[0], c[1]), d4 = cross(a[0], a[1], b[0], b[1], d[0], d[1]);
    return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
  }
  function inConvex(p, poly) {
    var sign = 0;
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length];
      var c = cross(a[0], a[1], b[0], b[1], p[0], p[1]);
      if (c !== 0) { if (sign === 0) sign = c > 0 ? 1 : -1; else if ((c > 0 ? 1 : -1) !== sign) return false; }
    }
    return true;
  }
  function segPoly(a, b, poly) {
    if (inConvex(a, poly) || inConvex(b, poly)) return true;
    for (var i = 0; i < poly.length; i++) if (segsCross(a, b, poly[i], poly[(i + 1) % poly.length])) return true;
    return false;
  }
  function segSegDist(a, b, c, d) {
    if (segsCross(a, b, c, d)) return 0;
    function pd(p, s, e) {
      var dx = e[0] - s[0], dy = e[1] - s[1], L2 = dx * dx + dy * dy || 1e-12;
      var t = Math.max(0, Math.min(1, ((p[0] - s[0]) * dx + (p[1] - s[1]) * dy) / L2));
      return dist(p[0], p[1], s[0] + dx * t, s[1] + dy * t);
    }
    return Math.min(pd(a, c, d), pd(b, c, d), pd(c, a, b), pd(d, a, b));
  }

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

  /* Front-view outline of the ship at full size, standing in the bridge's plane. */
  function shipShapes(level, mast) {
    var x = (level.left.edge + level.right.edge) / 2, y = level.water;
    return {
      x: x, y: y,
      polys: [
        [[x - 1.6, y + 0.9], [x + 1.6, y + 0.9], [x + 1.0, y - 0.5], [x - 1.0, y - 0.5]],
        [[x - 0.9, y + 0.9], [x + 0.9, y + 0.9], [x + 0.9, y + 1.8], [x - 0.9, y + 1.8]],
        [[x - 1.6, y + 2.3], [x + 1.6, y + 2.3], [x + 1.6, y + 3.7], [x - 1.6, y + 3.7]],
        [[x - 1.2, y + 4.0], [x + 1.2, y + 4.0], [x + 1.2, y + 5.0], [x - 1.2, y + 5.0]]
      ],
      mast: [[x, y + 0.9], [x, y + mast]]
    };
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
    this.hyd = [0, 0, 0];        // each phase: 0 = as built, 1 = fully stroked
    this.hydTarget = [0, 0, 0];
    this.phases = [false, false, false];   // which phases have pistons
    this.pistons = [];
    this.ship = null;
    this.cps = checkpoints(level);
    this.cp = 0;             // next checkpoint
    this.hold = null;        // traffic waiting at a checkpoint
    this.build(design);
  }

  /* Checkpoint gates, left to right. Reaching gate i works phase i (unless it says otherwise). */
  function checkpoints(level) {
    return (level.checkpoints || []).map(function (c, i) {
      var o = typeof c === 'number' ? { x: c } : c;
      var p = o.phase != null ? o.phase - 1 : i;
      return { x: +o.x, phase: p < 0 ? 0 : p >= PHASES ? PHASES - 1 : p };
    }).filter(function (c) { return isFinite(c.x); }).sort(function (a, b) { return a.x - b.x; });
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
      a: A, b: B, mat: mat, key: key, rest: len, base: len, comp: mat.compliance * len,
      strength: debris ? Infinity : mat.strength, factor: PUSH, mode: 'push',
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
    var lv = this.level, self = this, map = {}, split = {};
    lv.anchors.forEach(function (a, i) { map['A' + i] = self.addNode(a[0], a[1], 0, 'anchor'); });
    design.joints.forEach(function (j) {
      if (map[j.id] || split[j.id]) return;
      if (j.split) split[j.id] = j;            // every beam gets its own pin here
      else map[j.id] = self.addNode(j.x, j.y, 0, 'joint');
    });
    var known = function (id) { return !!(map[id] || split[id]); };
    var pos = function (id) { return split[id] || map[id]; };
    /* A split joint comes apart into a left half and a right half: beams heading left
       of it stay pinned together, and so do beams heading right (straight up or down counts as left). */
    var halves = {};
    var node = function (id, other) {
      var j = split[id];
      if (!j) return map[id];
      var o = pos(other), side = o.x > j.x + 1e-9 ? 'r' : 'l';
      var h = halves[id] || (halves[id] = {});
      return h[side] || (h[side] = self.addNode(j.x, j.y, 0, 'split'));
    };
    design.beams.forEach(function (d) {
      if (!known(d.a) || !known(d.b) || d.a === d.b || !MATERIALS[d.mat]) return;
      var A = node(d.a, d.b), B = node(d.b, d.a);
      var b = self.addBeam(A, B, d.mat);
      b.ref = d.id;
      if (b.mat.piston) {
        b.mode = d.mode === 'pull' ? 'pull' : 'push';
        b.factor = b.mode === 'pull' ? PULL : PUSH;
        b.grp = d.grp === 2 ? 1 : d.grp === 3 ? 2 : 0;
        self.phases[b.grp] = true;
        self.pistons.push(b);
      }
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

    var cx = null, prev = 0;
    (lv.vehicles || ['car']).forEach(function (type) {
      var spec = VEHICLES[type];
      if (!spec) return;
      cx = cx === null ? L.edge - Math.max(5, spec.length / 2 + 1.5) : cx - (prev / 2 + spec.length / 2 + 3);
      prev = spec.length;
      self.addVehicle(type, cx);
    });

    if (lv.boat) {
      var mast = lv.boat.mast || SHIP.mast;
      this.ship = {
        z: lv.boat.start != null ? lv.boat.start : SHIP.start, mast: mast, shapes: shipShapes(lv, mast),
        auto: lv.boat.auto !== false,       // false: the ship doesn't work the pistons for you
        opened: false, closing: false, cleared: false, hit: false
      };
    }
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
      if (beams && c.mat.damp != null) J *= c.mat.damp;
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

  /* Work one phase of pistons (0-2), or every phase together when g is left out. */
  World.prototype.toggleHydraulics = function (g) {
    if (!this.pistons.length) return;
    if (g == null) {
      var up = this.hydTarget.some(function (v, k) { return v > 0.5 && this.phases[k]; }, this);
      this.setHydraulics(up ? 0 : 1);
      return;
    }
    if (!this.phases[g]) return;
    this.hydTarget[g] = this.hydTarget[g] > 0.5 ? 0 : 1;
    this.events.push({ type: 'lift', phase: g, up: this.hydTarget[g] > 0.5 });
  };

  World.prototype.setHydraulics = function (v) {
    var changed = false;
    for (var g = 0; g < PHASES; g++) {
      if (!this.phases[g] || this.hydTarget[g] === v) continue;
      this.hydTarget[g] = v; changed = true;
    }
    if (changed) this.events.push({ type: 'lift', phase: -1, up: v > 0.5 });
  };

  World.prototype.hydMoving = function (g) {
    if (g != null) return this.hyd[g] !== this.hydTarget[g];
    for (var k = 0; k < PHASES; k++) if (this.hyd[k] !== this.hydTarget[k]) return true;
    return false;
  };

  World.prototype.substep = function (h) {
    var nodes = this.nodes, beams = this.beams, links = this.links;
    var h2 = h * h, i, n, b, A, B, dx, dy, len, ws, C, dl, nx, ny;
    var r = Math.min(1, this.time / 0.6), gBridge = G * r * r * (3 - 2 * r);

    if (this.pistons.length && this.hydMoving()) {
      var step = h / STROKE_TIME, e = [0, 0, 0];
      for (var g = 0; g < PHASES; g++) {
        var at = this.hyd[g], to = this.hydTarget[g];
        if (at !== to) this.hyd[g] = to > at ? Math.min(to, at + step) : Math.max(to, at - step);
        e[g] = smooth(this.hyd[g]);
      }
      for (i = 0; i < this.pistons.length; i++) {
        b = this.pistons[i];
        if (b.broken) continue;
        b.rest = b.base * (1 + (b.factor - 1) * e[b.grp]);
        b.comp = b.mat.compliance * b.rest;
      }
    }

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

  /* Does any part of the bridge cut through the ship's outline right now? */
  World.prototype.shipHit = function () {
    var S = this.ship.shapes;
    for (var i = 0; i < this.beams.length; i++) {
      var b = this.beams[i];
      if (b.broken) continue;
      var a = [b.a.x, b.a.y], c = [b.b.x, b.b.y];
      if (segSegDist(a, c, S.mast[0], S.mast[1]) < 0.12) return true;
      for (var p = 0; p < S.polys.length; p++) if (segPoly(a, c, S.polys[p])) return true;
    }
    return false;
  };

  World.prototype.updateShip = function (dt) {
    var s = this.ship;
    if (!s) return;
    if (!s.hit && this.time > 0.3) s.z -= SHIP.speed * dt;
    if (!s.opened && s.z < SHIP.openAt) { s.opened = true; if (s.auto) this.setHydraulics(1); }
    if (!s.closing && s.z < SHIP.closeAt) { s.closing = true; if (s.auto) this.setHydraulics(0); }
    if (s.closing && (!s.auto || Math.max.apply(null, this.hyd) < 0.01)) s.cleared = true;
    if (!s.hit && Math.abs(s.z) < SHIP.len / 2 && this.shipHit()) {
      s.hit = true;
      this.events.push({ type: 'ship', x: s.shapes.x, y: s.shapes.y + 2 });
      this.fail('ship');
    }
  };

  /* Traffic stops at each checkpoint gate. Once the leading vehicle has pulled up,
     that gate's phase of pistons works; traffic moves on when they finish. */
  World.prototype.updateCheckpoint = function (front, speed) {
    var t = this.time, h = this.hold;
    if (!h) {
      var c = this.cps[this.cp];
      if (c && this.status === 'running' && front >= c.x - 0.6) {
        this.hold = { c: c, i: this.cp, t0: t, fired: -1 };
        this.events.push({ type: 'checkpoint', i: this.cp, x: c.x });
      }
      return;
    }
    var g = h.c.phase, live = this.phases[g];
    if (h.fired < 0) {
      if (speed < 0.25 || t - h.t0 > 2) {
        h.fired = t;
        if (live) this.toggleHydraulics(g);
      }
      return;
    }
    if (live && this.hyd[g] !== this.hydTarget[g]) return;
    if (t - h.fired > (live ? STROKE_TIME + 0.35 : 0.6)) {
      this.hold = null;
      this.cp++;
      this.events.push({ type: 'go', i: h.i });
    }
  };

  World.prototype.checkVehicles = function () {
    var lv = this.level, t = this.time, all = true;
    var green = !this.ship || this.ship.cleared;
    for (var i = 0; i < this.vehicles.length; i++) {
      var v = this.vehicles[i], parts = v.wheels.concat(v.bodies);
      var minX = Infinity, maxX = -Infinity, minY = Infinity;
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j];
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
      }
      if (i === 0 && this.cps.length) {
        var sp = 0, W = v.spec.wheelX;
        for (j = 0; j < v.wheels.length; j++) sp += v.wheels[j].vx / v.wheels.length;
        // the front bumper sits this far ahead of the front wheel
        this.updateCheckpoint(maxX + v.spec.length / 2 - (W[W.length - 1] - W[0]) / 2, Math.abs(sp));
      }
      v.driving = t > 0.8 && green && !this.hold;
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
      } else v.bestTime = t;     // waiting is not being stuck
    }
    if (all && this.status === 'running') { this.status = 'success'; this.endTime = t; }
    if (t > 90) this.fail('timeout');
  };

  World.prototype.step = function (dt) {
    dt = dt || this.dt;
    var h = dt / this.substeps;
    for (var s = 0; s < this.substeps; s++) { this.substep(h); this.time += h; }
    this.updateShip(dt);
    this.checkVehicles();
  };

  var api = {
    World: World, MATERIALS: MATERIALS, VEHICLES: VEHICLES, SHIP: SHIP, GRID: GRID, ROAD_HALF: ROAD_HALF, G: G,
    PUSH: PUSH, PULL: PULL, PHASES: PHASES, STROKE_TIME: STROKE_TIME, checkpoints: checkpoints,
    jointPos: jointPos, beamLength: beamLength, designCost: designCost, shipShapes: shipShapes, dist: dist
  };
  root.BridgePhysics = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
