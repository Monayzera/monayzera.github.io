(function () {
  'use strict';
  var doc = document, win = window, html = doc.documentElement;
  function el(id) { return doc.getElementById(id); }
  var sky = el('sky'), skyCv = el('sky-cv'), soil = el('soil'), mycel = el('mycel'), fx = el('fx'), mark = el('mark'), play = el('play');
  function flat() { try { html.classList.add('flat'); } catch (e) {} }
  if (!sky || !skyCv || !soil || !mycel || !fx || !mark || !win.requestAnimationFrame) { flat(); return; }
  var sg = null, fg = null;
  try { sg = skyCv.getContext('2d'); fg = fx.getContext('2d'); } catch (e) { flat(); return; }
  if (!sg || !fg) { flat(); return; }

  var TAU = Math.PI * 2, SQ3 = Math.sqrt(3), STEP = 3.5, DC = 12, HC = 48, TILE = 512;
  var BIO = '92,255,200', BODY = 'rgba(30,91,71,0.92)', CORE = '#85FFD6';
  var still = html.classList.contains('still');

  function rng(seed) {
    var s = seed | 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function adiff(a, b) {
    var d = (a - b) % TAU;
    if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU;
    return d;
  }
  function canvas(w, h) {
    var c = doc.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  function sprite(hot, rgb) {
    var c = canvas(64, 64), g = c.getContext('2d');
    if (!g) return c;
    var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    if (hot) {
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.12, 'rgba(' + rgb + ',0.95)');
      gr.addColorStop(0.32, 'rgba(' + rgb + ',0.38)');
      gr.addColorStop(0.62, 'rgba(' + rgb + ',0.09)');
    } else {
      gr.addColorStop(0, 'rgba(' + rgb + ',0.85)');
      gr.addColorStop(0.2, 'rgba(' + rgb + ',0.5)');
      gr.addColorStop(0.55, 'rgba(' + rgb + ',0.12)');
    }
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return c;
  }
  var HOT = sprite(true, BIO), SOFT = sprite(false, BIO), STAR = sprite(true, '232,238,255');

  var R = rng(0x2f6b1d3);
  var dpr = 1, fdpr = 1, fw = 0, fh = 0, ftop = -1, docH = 0, tdpr = 1, W = 0, H = 0, soilTop = 0, vw = 0, vh = 0, limitY = 0, mobile = false;
  var root = { x: 0, y: 0 }, cap = { x: 0, y: 0, w: 0 }, badge = null;
  var tiles = [], B = [], live = [], heads = [], pulses = [], flashes = [], spores = [];
  var dens = null, dCols = 0, dRows = 0, hexR = 30, hexes = {}, hash = {};
  var deep = { x: 0, y: 0 }, pts = 0, maxPts = 0, maxTips = 50, seekCd = 0, descCd = 0, pulseCd = 0, sporeCd = 0;
  var ptr = { cx: 0, cy: 0, on: false, until: 0, bx: -1e9, by: -1e9 };
  var sw = 0, sh = 0, sdpr = 1, skyTop = 0, twk = [], treeTop = 0, skyOn = true;
  var raf = 0, last = 0, now = 0, running = false, broken = false;

  function scrollY() { return win.scrollY || win.pageYOffset || 0; }
  var perf = win.performance && win.performance.now ? win.performance : Date;

  function view() {
    dpr = Math.min(win.devicePixelRatio || 1, 2);
    vw = html.clientWidth || win.innerWidth;
    vh = win.innerHeight || html.clientHeight;
  }

  function measure() {
    view();
    mobile = vw < 700;
    var sy = scrollY(), sr = soil.getBoundingClientRect(), m = mark.getBoundingClientRect();
    soilTop = sr.top + sy;
    W = Math.max(1, Math.round(sr.width));
    H = Math.max(1, Math.round(sr.height));
    docH = Math.max(1, Math.floor(soilTop + sr.height));
    root.x = m.left + m.width * 0.5563;
    root.y = Math.max(2, m.top + sy + m.height * 0.9533 - soilTop);
    cap.x = m.left + m.width * 0.5;
    cap.y = m.top + sy + m.height * 0.32;
    cap.w = m.width;
    var fr = doc.querySelector('.foot__row');
    limitY = fr ? fr.getBoundingClientRect().top + sy - soilTop - 44 : H - 40;
    badge = null;
    if (play) {
      var r = play.getBoundingClientRect(), pad = 22;
      if (r.width > 0) {
        badge = { x0: r.left - pad, x1: r.right + pad, y0: r.top + sy - soilTop - pad, y1: r.bottom + sy - soilTop + pad };
        badge.cx = (badge.x0 + badge.x1) / 2;
        badge.cy = (badge.y0 + badge.y1) / 2;
      }
    }
  }

  function sizeFx() {
    var h = Math.min(docH, Math.ceil(vh * 2), Math.max(Math.ceil(vh * 1.25), Math.floor(16e6 / (vw * dpr * dpr))));
    if (vw !== fw || dpr !== fdpr || fh > docH || (h > fh && vh > fh * 0.6)) {
      fdpr = dpr;
      fw = vw;
      fh = h;
      fx.style.height = fh + 'px';
      fx.width = Math.max(1, Math.round(fw * fdpr));
      fx.height = Math.max(1, Math.round(fh * fdpr));
      ftop = -1;
    }
    place(scrollY());
  }

  function place(sy) {
    var m = (fh - vh) / 4;
    if (ftop >= 0 && ftop + fh <= docH && sy - ftop >= m && ftop + fh - sy - vh >= m) return;
    var top = clamp(Math.round(sy - (fh - vh) / 2), 0, Math.max(0, docH - fh));
    if (top === ftop) return;
    ftop = top;
    fx.style.transform = 'translateY(' + top + 'px)';
  }

  function buildTiles() {
    for (var z = 0; z < tiles.length; z++) { tiles[z].g.canvas.width = 0; tiles[z].g.canvas.height = 0; }
    while (mycel.firstChild) mycel.removeChild(mycel.firstChild);
    tiles = [];
    tdpr = clamp(Math.min(dpr, Math.sqrt(1e7 / (W * H))), 0.75, 2);
    for (var y = 0; y < H; y += TILE) {
      var h = Math.min(TILE, H - y), cv = canvas(W * tdpr, h * tdpr), g = cv.getContext('2d');
      if (!g) continue;
      cv.style.top = y + 'px';
      cv.style.width = W + 'px';
      cv.style.height = h + 'px';
      mycel.appendChild(cv);
      tiles.push({ g: g, y0: y, y1: y + h });
    }
  }

  function paint(y0, y1, fn) {
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      if (y1 < t.y0 || y0 > t.y1) continue;
      t.g.setTransform(tdpr, 0, 0, tdpr, 0, -t.y0 * tdpr);
      fn(t.g);
    }
  }

  function hexPath(g, x, y, r) {
    g.beginPath();
    for (var k = 0; k < 6; k++) {
      var a = -Math.PI / 2 + k * Math.PI / 3, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (k) g.lineTo(px, py); else g.moveTo(px, py);
    }
    g.closePath();
  }

  function decor() {
    var r = rng(0x51a7c3);
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i], g = t.g, th = t.y1 - t.y0, n = Math.round(W * th / 420);
      g.setTransform(tdpr, 0, 0, tdpr, 0, -t.y0 * tdpr);
      for (var k = 0; k < n; k++) {
        var x = r() * W, y = t.y0 + r() * th, d = y / H;
        g.fillStyle = r() < 0.55 ? 'rgba(150,112,84,' + (0.11 * (1 - d * 0.75)).toFixed(3) + ')' : 'rgba(6,4,9,0.22)';
        g.fillRect(x, y, 1.3, 1.3);
      }
    }
    var pn = Math.round(W * limitY / 16000);
    for (var p = 0; p < pn; p++) {
      var px = r() * W, py = 40 + Math.pow(r(), 1.3) * (limitY - 40), prx = 1.6 + r() * 5.5;
      pebble(px, py, prx, prx * (0.55 + r() * 0.25), r() * Math.PI, (0.5 + r() * 0.35) * (1 - py / H * 0.55));
    }
    var roots = Math.max(3, Math.round(W / 120));
    for (var q = 0; q < roots; q++) {
      var rx0 = (q + 0.2 + r() * 0.6) * W / roots;
      if (Math.abs(rx0 - root.x) < 80) continue;
      rootline(r, rx0, 0, Math.PI / 2 + (r() - 0.5) * 0.5, 2.2 + r() * 1.6, 60 + r() * 130, 0);
    }
  }

  function pebble(x, y, rx, ry, rot, a) {
    paint(y - rx - 2, y + rx + 2, function (g) {
      g.beginPath();
      g.ellipse(x, y, rx, ry, rot, 0, TAU);
      g.fillStyle = 'rgba(74,64,72,' + a.toFixed(3) + ')';
      g.fill();
      g.beginPath();
      g.ellipse(x - rx * 0.15, y - ry * 0.3, rx * 0.6, ry * 0.4, rot, 0, TAU);
      g.fillStyle = 'rgba(255,240,225,' + (a * 0.08).toFixed(3) + ')';
      g.fill();
    });
  }

  function rootline(r, x, y, a, w, len, depth) {
    var pts = [x, y], n = Math.max(2, Math.round(len / 5)), cx = x, cy = y, y0 = y, y1 = y;
    for (var i = 0; i < n; i++) {
      a += (r() - 0.5) * 0.35 + adiff(Math.PI / 2, a) * 0.04;
      cx += Math.cos(a) * 5;
      cy += Math.sin(a) * 5;
      pts.push(cx, cy);
      if (cy > y1) y1 = cy;
      if (depth < 2 && i > 2 && r() < 0.13) rootline(r, cx, cy, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), w * 0.55, len * (0.3 + r() * 0.3), depth + 1);
    }
    paint(y0 - 4, y1 + 4, function (g) {
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(90,61,42,0.78)';
      for (var s = 0; s < n; s++) {
        g.lineWidth = Math.max(0.5, w * (1 - s / n));
        g.beginPath();
        g.moveTo(pts[s * 2], pts[s * 2 + 1]);
        g.lineTo(pts[s * 2 + 2], pts[s * 2 + 3]);
        g.stroke();
      }
    });
  }

  function cellOf(x, y) {
    var cx = clamp((x / DC) | 0, 0, dCols - 1), cy = clamp((y / DC) | 0, 0, dRows - 1);
    return cy * dCols + cx;
  }

  function hashAdd(x, y) {
    var k = ((y / HC) | 0) * 4096 + ((x / HC) | 0), a = hash[k];
    if (!a) hash[k] = a = [];
    a.push(x, y);
  }

  function nearest(x, y, maxR) {
    var cx = (x / HC) | 0, cy = (y / HC) | 0, rr = Math.ceil(maxR / HC), bd = maxR * maxR, bx = 0, by = 0, found = false;
    for (var ring = 0; ring <= rr; ring++) {
      for (var gy = cy - ring; gy <= cy + ring; gy++) {
        for (var gx = cx - ring; gx <= cx + ring; gx++) {
          if (gx < 0 || gy < 0 || Math.max(Math.abs(gx - cx), Math.abs(gy - cy)) !== ring) continue;
          var a = hash[gy * 4096 + gx];
          if (!a) continue;
          for (var i = 0; i < a.length; i += 2) {
            var dx = a[i] - x, dy = a[i + 1] - y, d = dx * dx + dy * dy;
            if (d < bd) { bd = d; bx = a[i]; by = a[i + 1]; found = true; }
          }
        }
      }
      if (found && ring * HC >= Math.sqrt(bd)) break;
    }
    return found ? { x: bx, y: by } : null;
  }

  function stroke(g, p, i0, i1, w) {
    g.beginPath();
    g.moveTo(p[i0 * 2], p[i0 * 2 + 1]);
    for (var i = i0 + 1; i <= i1; i++) g.lineTo(p[i * 2], p[i * 2 + 1]);
    g.lineJoin = 'round';
    g.lineCap = 'butt';
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = 'rgba(' + BIO + ',0.06)';
    g.lineWidth = w * 4.4 + 5;
    g.stroke();
    g.strokeStyle = 'rgba(' + BIO + ',0.11)';
    g.lineWidth = w * 2.1 + 1.6;
    g.stroke();
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = BODY;
    g.lineWidth = w * 1.15 + 0.4;
    g.stroke();
    g.lineCap = 'round';
    g.strokeStyle = CORE;
    g.lineWidth = Math.max(0.5, w * 0.5);
    g.stroke();
  }

  function wAt(b, i) { return b.w * Math.max(0.34, 1 - (i * STEP) / (b.len * 1.5)); }
  function gap(gen) { return (34 + R() * 72) * (1 + gen * 0.3); }

  function addB(x, y, a, w, gen, life, sp, kind, par) {
    var b = { p: [x, y], n: 1, c: 0, x: x, y: y, a: a, av: 0, w: w, gen: gen, life: life, len: life, sp: sp, kind: kind, d: 0, nb: gap(gen), acc: 0, kids: [], cell: cellOf(x, y), y0: y, y1: y, on: true, free: false, chase: false, tx: 0, ty: 0 };
    if (par) par.kids.push(par.n - 1, b);
    B.push(b);
    live.push(b);
    return b;
  }

  function commit(b) {
    var i0 = b.c, i1 = b.n - 1;
    if (i1 <= i0) return;
    var p = b.p, y0 = 1e9, y1 = -1e9;
    for (var i = i0; i <= i1; i++) {
      var y = p[i * 2 + 1];
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    var w = wAt(b, (i0 + i1) / 2), m = w * 2.5 + 5;
    paint(y0 - m, y1 + m, function (g) { stroke(g, p, i0, i1, w); });
    for (var j = i0 + 1; j <= i1; j += 2) hashAdd(p[j * 2], p[j * 2 + 1]);
    if (y1 > deep.y) {
      for (var k = i0; k <= i1; k++) if (p[k * 2 + 1] === y1) { deep.x = p[k * 2]; deep.y = y1; break; }
    }
    b.c = i1;
  }

  function kill(b) {
    if (!b.on) return false;
    b.on = false;
    commit(b);
    if (b.n < 3) return false;
    var x = b.x, y = b.y, r = 2.5 + b.w * 1.6;
    paint(y - r, y + r, function (g) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.5;
      g.drawImage(HOT, x - r, y - r, r * 2, r * 2);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    });
    if (!still && heads.length < 80) heads.push({ x: x, y: y, r: 5 + b.w * 2.6, t: 0 });
    return false;
  }

  function colonize(x, y) {
    var q = (SQ3 / 3 * x - y / 3) / hexR, s = (2 / 3 * y) / hexR, c = -q - s;
    var rq = Math.round(q), rs = Math.round(s), rc = Math.round(c);
    var dq = Math.abs(rq - q), ds = Math.abs(rs - s), dc = Math.abs(rc - c);
    if (dq > ds && dq > dc) rq = -rs - rc; else if (ds > dc) rs = -rq - rc;
    var key = (rq + 4096) * 8192 + (rs + 4096);
    if (hexes[key]) return;
    hexes[key] = 1;
    var hx = hexR * SQ3 * (rq + rs / 2), hy = hexR * 1.5 * rs;
    if (hy - hexR < 30 || hy + hexR > limitY + 30) return;
    if (badge && hx + hexR > badge.x0 && hx - hexR < badge.x1 && hy + hexR > badge.y0 && hy - hexR < badge.y1) return;
    paint(hy - hexR, hy + hexR, function (g) {
      hexPath(g, hx, hy, hexR - 1.6);
      g.globalCompositeOperation = 'destination-over';
      g.strokeStyle = 'rgba(' + BIO + ',0.13)';
      g.lineWidth = 1;
      g.stroke();
      g.fillStyle = 'rgba(' + BIO + ',0.028)';
      g.fill();
      g.globalCompositeOperation = 'source-over';
    });
    if (!still && flashes.length < 48) flashes.push({ x: hx, y: hy, t: 0 });
  }

  function spawnKid(b, gen, life, sp, kind) {
    var side = R() < 0.5 ? -1 : 1;
    var k = addB(b.x, b.y, b.a + side * (0.45 + R() * 0.7), wAt(b, b.n - 1) * (0.62 + R() * 0.1), gen, life, sp, kind, b);
    k.av = side * 0.02;
    return k;
  }

  function step(b, ax, ay, ar, ak) {
    b.av = b.av * 0.86 + (R() - 0.5) * (b.kind === 2 ? 0.2 : 0.085);
    b.a += b.av;
    if (b.kind === 1) {
      b.a += adiff(Math.atan2(b.ty - b.y, b.tx - b.x), b.a) * 0.2;
    } else {
      b.a += adiff(Math.PI / 2, b.a) * (b.gen === 0 ? 0.008 : 0.003);
      if (ar > 0 && !b.free) {
        var dx = ax - b.x, dy = ay - b.y, dd = dx * dx + dy * dy;
        if (dd < ar * ar) {
          var dn = Math.sqrt(dd);
          if (dn < 20) b.free = true;
          else b.a += adiff(Math.atan2(dy, dx), b.a) * ak * (1 - dn / ar);
        }
      }
      if (badge && b.y > badge.y0 - 460 && b.y < badge.y0) {
        var gx = b.x < badge.cx ? badge.x0 - 18 : badge.x1 + 18, u = 1 - (badge.y0 - b.y) / 460;
        b.a += adiff(Math.atan2(badge.cy - b.y, gx - b.x), b.a) * (0.03 + 0.14 * u * u);
      }
    }
    if (b.x < 24) b.a += adiff(0, b.a) * 0.06;
    else if (b.x > W - 24) b.a += adiff(Math.PI, b.a) * 0.06;
    if (b.y < 8) b.a += adiff(Math.PI / 2, b.a) * 0.12;
    var nx = b.x + Math.cos(b.a) * STEP, ny = b.y + Math.sin(b.a) * STEP;
    if (nx < 2 || nx > W - 2 || ny < 1 || ny > limitY) return kill(b);
    if (badge && nx > badge.x0 && nx < badge.x1 && ny > badge.y0 && ny < badge.y1) return kill(b);
    var c = cellOf(nx, ny);
    if (c !== b.cell) {
      if (b.d > 14 && dens[c] >= (b.kind === 0 ? 2 : 6)) return kill(b);
      if (dens[c] < 255) dens[c]++;
      b.cell = c;
    }
    b.x = nx;
    b.y = ny;
    b.p.push(nx, ny);
    b.n++;
    pts++;
    b.d += STEP;
    b.life -= STEP;
    if (ny < b.y0) b.y0 = ny;
    if (ny > b.y1) b.y1 = ny;
    colonize(nx, ny);
    if (b.d >= b.nb) {
      b.nb = b.d + gap(b.gen);
      if (pts > maxPts) b.nb = 1e9;
      else if (b.kind === 0 && b.gen < 4 && live.length < maxTips) spawnKid(b, b.gen + 1, Math.min(b.life * 0.9, (170 + R() * 260) * (1 - b.gen * 0.15)), b.sp * 0.88, 0);
      else if (b.kind === 1 && live.length < maxTips + 8) spawnKid(b, 1, 150 + R() * 220, 70, 0);
    }
    if (b.n - 1 - b.c >= 8) commit(b);
    if (b.life <= 0) return kill(b);
    if (b.kind === 1) {
      var ex = b.tx - b.x, ey = b.ty - b.y;
      if (ex * ex + ey * ey < 144) {
        if (b.chase) burst(b);
        else if (pts < maxPts) for (var j = 0; j < 2; j++) spawnKid(b, 1, 160 + R() * 220, 72, 0);
        return kill(b);
      }
    }
    return true;
  }

  function burst(b) {
    var k = 4 + Math.floor(R() * 3);
    for (var i = 0; i < k; i++) {
      var t = addB(b.x, b.y, b.a + (i / k) * TAU + (R() - 0.5) * 0.5, Math.max(0.7, b.w * 0.6), 3, 16 + R() * 30, 44, 2, b);
      t.av = (R() - 0.5) * 0.1;
    }
    ptr.bx = b.tx;
    ptr.by = b.ty;
    if (!still) flashes.push({ x: b.tx, y: b.ty, t: 0, ring: true });
  }

  function seed() {
    var n = mobile ? 6 : 9, wk = mobile ? 0.78 : 1;
    for (var i = 0; i < n; i++) {
      var u = i / (n - 1), a = Math.PI * (0.12 + 0.76 * u) + (R() - 0.5) * 0.16, down = Math.sin(a);
      addB(root.x, root.y, a, (2.2 + R() * 0.6) * wk, 0, down > 0.55 ? H * (0.42 + R() * 0.32) : W * (0.25 + R() * 0.2) + 160, 76 + R() * 22, 0, null);
    }
    addB(root.x - 5, root.y + 3, Math.PI * 0.975, 1.5 * wk, 1, W * 0.45, 68, 0, null);
    addB(root.x + 5, root.y + 3, Math.PI * 0.025, 1.5 * wk, 1, W * 0.45, 68, 0, null);
  }

  function resetSim() {
    R = rng(0x2f6b1d3);
    B = []; live = []; heads = []; pulses = []; flashes = []; spores = [];
    hexes = {}; hash = {};
    dCols = Math.ceil(W / DC) + 1;
    dRows = Math.ceil(H / DC) + 1;
    dens = new Uint8Array(dCols * dRows);
    deep.x = root.x;
    deep.y = root.y;
    hexR = mobile ? 26 : 32;
    maxTips = mobile ? 40 : 60;
    pts = 0;
    maxPts = Math.round(W * H / 30);
    seekCd = 0; descCd = 0; pulseCd = 0; sporeCd = 0;
    ptr.bx = ptr.by = -1e9;
  }

  function compact() {
    var j = 0;
    for (var i = 0; i < live.length; i++) if (live[i].on) live[j++] = live[i];
    live.length = j;
  }

  function descend(targetY) {
    var o = nearest(deep.x, deep.y, 200) || deep;
    var s = addB(o.x, o.y, Math.PI / 2 + (R() - 0.5) * 0.8, (1.5 + R() * 0.5) * (mobile ? 0.78 : 1), 1, 1400, 170, 1, null);
    s.tx = W * (0.1 + R() * 0.8);
    s.ty = Math.min(limitY - 20, targetY);
  }

  function update(dt, sy) {
    var viewTop = sy - soilTop, viewBot = viewTop + vh, i, b, t0 = perf.now(), tb = mobile ? 4 : 6;
    var ax = 0, ay = 0, ar = 0, ak = 0;
    if (ptr.on && now < ptr.until) {
      ax = ptr.cx;
      ay = ptr.cy + viewTop;
      if (ay > 12 && ay < limitY && !(badge && ax > badge.x0 && ax < badge.x1 && ay > badge.y0 && ay < badge.y1)) { ar = 240; ak = 0.07; }
    }
    seekCd -= dt;
    descCd -= dt;
    if (ar > 0 && seekCd <= 0 && pts < maxPts && Math.abs(ax - ptr.bx) + Math.abs(ay - ptr.by) > 48) {
      var chasing = 0, close = false;
      for (i = 0; i < live.length; i++) {
        b = live[i];
        if (!b.on) continue;
        if (b.chase) chasing++;
        var dx = b.x - ax, dy = b.y - ay;
        if (dx * dx + dy * dy < 8100) close = true;
      }
      if (!chasing && !close) {
        var o = nearest(ax, ay, 520);
        if (o) {
          var s = addB(o.x, o.y, Math.atan2(ay - o.y, ax - o.x), mobile ? 1.25 : 1.6, 1, 1600, 210, 1, null);
          s.chase = true;
          s.tx = ax;
          s.ty = ay;
          seekCd = 0.3;
        }
      }
    }
    if (descCd <= 0 && pts < maxPts && deep.y < limitY - 70 && deep.y < viewBot - 60) {
      var front = false, desc = 0;
      for (i = 0; i < live.length; i++) {
        b = live[i];
        if (!b.on) continue;
        if (b.kind === 1 && !b.chase) desc++;
        if (b.y > viewBot - 240 && Math.sin(b.a) > 0.1) front = true;
      }
      if (!front && desc < 3) { descend(viewBot + 180); descCd = 0.35; }
    }
    for (i = 0; i < live.length; i++) {
      b = live[i];
      if (!b.on) continue;
      if (b.chase) {
        if (ar > 0) { b.tx = ax; b.ty = ay; } else { b.chase = false; b.kind = 0; b.free = true; b.life = Math.min(b.life, 80); }
      }
      var u = (b.y - viewTop) / vh, hidden = b.y < viewTop - 30;
      if (hidden && perf.now() - t0 > tb) continue;
      b.acc += b.sp * (hidden ? 40 : u < 0.6 ? 1 + (0.6 - u) * 10 : 1) * dt;
      var guard = 0, lim = hidden ? 160 : 60;
      while (b.acc >= STEP && b.on && guard++ < lim) { b.acc -= STEP; step(b, ax, ay, ar, ak); }
      if (b.acc > STEP * 4) b.acc = STEP * 4;
    }
    compact();
    pulseCd -= dt;
    if (pulseCd <= 0 && pulses.length < (mobile ? 34 : 56) && B.length) {
      pulseCd = 0.06;
      for (var tries = 0; tries < 10; tries++) {
        var pb = B[(R() * B.length) | 0];
        if (pb.c >= 10 && pb.y1 > viewTop && pb.y0 < viewBot) { pulses.push({ b: pb, s: R() * pb.c * 0.4, v: (95 + R() * 90) / STEP, t: 0 }); break; }
      }
    }
    var j = 0;
    for (i = 0; i < pulses.length; i++) {
      var p = pulses[i], s0 = p.s;
      p.t += dt;
      p.s += p.v * dt;
      var kids = p.b.kids;
      for (var k = 0; k < kids.length; k += 2) {
        if (kids[k] > s0 && kids[k] <= p.s && kids[k + 1].c > 3 && R() < 0.4) { p.s -= kids[k]; p.b = kids[k + 1]; break; }
      }
      if (p.s < p.b.c) pulses[j++] = p;
    }
    pulses.length = j;
    j = 0;
    for (i = 0; i < heads.length; i++) { heads[i].t += dt; if (heads[i].t < 0.6) heads[j++] = heads[i]; }
    heads.length = j;
    j = 0;
    for (i = 0; i < flashes.length; i++) { flashes[i].t += dt / (flashes[i].ring ? 0.7 : 0.9); if (flashes[i].t < 1) flashes[j++] = flashes[i]; }
    flashes.length = j;
    if (skyOn) {
      sporeCd -= dt;
      if (sporeCd <= 0 && spores.length < 18) {
        sporeCd = 0.5 + R() * 0.6;
        spores.push({ x: cap.x + (R() - 0.5) * cap.w * 0.7, y: cap.y, vx: (R() - 0.5) * 7, vy: -(9 + R() * 13), t: 0, life: 6 + R() * 4, ph: R() * TAU, r: 1.8 + R() * 2.2 });
      }
    }
    j = 0;
    for (i = 0; i < spores.length; i++) {
      var sp = spores[i];
      sp.t += dt;
      sp.x += (sp.vx + Math.sin(now * 1.1 + sp.ph) * 7) * dt;
      sp.y += sp.vy * dt;
      if (sp.t < sp.life) spores[j++] = sp;
    }
    spores.length = j;
  }

  function draw(sy) {
    place(sy);
    fg.setTransform(1, 0, 0, 1, 0, 0);
    fg.clearRect(0, 0, fx.width, fx.height);
    fg.setTransform(fdpr, 0, 0, fdpr, 0, 0);
    fg.globalCompositeOperation = 'lighter';
    var i, a, r;
    if (skyOn) {
      for (i = 0; i < twk.length; i += 4) {
        var ty = twk[i + 1] + skyTop - ftop;
        if (ty < -10 || ty > fh + 10) continue;
        var ts = twk[i + 2];
        fg.globalAlpha = (0.5 + 0.5 * Math.sin(now * (0.8 + ts * 2) + twk[i + 3])) * 0.8;
        r = 3 + ts * 4;
        fg.drawImage(STAR, twk[i] - r, ty - r, r * 2, r * 2);
      }
    }
    for (i = 0; i < spores.length; i++) {
      var sp = spores[i], y = sp.y - ftop;
      if (y < -10 || y > fh + 10) continue;
      a = Math.min(1, sp.t * 1.5) * Math.min(1, (sp.life - sp.t) / 2.5) * 0.7;
      fg.globalAlpha = a;
      r = sp.r * 2;
      fg.drawImage(HOT, sp.x - r, y - r, r * 2, r * 2);
    }
    var oy = soilTop - ftop, viewTop = -oy, viewBot = viewTop + fh, pv = sy - soilTop;
    if (viewBot > -40 && viewTop < H) {
      fg.save();
      fg.translate(0, oy);
      if (root.y > viewTop - 80 && root.y < viewBot + 80) {
        fg.globalAlpha = 0.32 + 0.08 * Math.sin(now * 1.6);
        r = 46;
        fg.drawImage(SOFT, root.x - r, root.y - r, r * 2, r * 2);
      }
      if (ptr.on && now < ptr.until && ptr.cy + pv > 0) {
        fg.globalAlpha = 0.07;
        r = 90;
        fg.drawImage(SOFT, ptr.cx - r, ptr.cy + pv - r, r * 2, r * 2);
      }
      for (i = 0; i < flashes.length; i++) {
        var f = flashes[i];
        if (f.y < viewTop - 60 || f.y > viewBot + 60) continue;
        var e = 1 - f.t;
        fg.globalAlpha = 1;
        if (f.ring) {
          fg.strokeStyle = 'rgba(' + BIO + ',' + (0.6 * e * e).toFixed(3) + ')';
          fg.lineWidth = 1.4;
          fg.beginPath();
          fg.arc(f.x, f.y, 6 + f.t * 34, 0, TAU);
          fg.stroke();
        } else {
          hexPath(fg, f.x, f.y, (hexR - 1.6) * (0.9 + 0.1 * f.t));
          fg.strokeStyle = 'rgba(' + BIO + ',' + (0.5 * e * e).toFixed(3) + ')';
          fg.lineWidth = 1.3;
          fg.stroke();
        }
      }
      for (i = 0; i < live.length; i++) {
        var b = live[i];
        if (!b.on || b.y < viewTop - 40 || b.y > viewBot + 40) continue;
        fg.globalAlpha = 1;
        if (b.n - 1 > b.c) {
          stroke(fg, b.p, b.c, b.n - 1, wAt(b, b.n - 1));
          fg.globalCompositeOperation = 'lighter';
        }
        r = 5 + b.w * 2.6;
        fg.globalAlpha = 0.25;
        fg.drawImage(SOFT, b.x - r * 2.4, b.y - r * 2.4, r * 4.8, r * 4.8);
        fg.globalAlpha = 0.8 + 0.2 * Math.sin(now * 5 + i);
        fg.drawImage(HOT, b.x - r, b.y - r, r * 2, r * 2);
      }
      for (i = 0; i < heads.length; i++) {
        var hd = heads[i];
        if (hd.y < viewTop - 40 || hd.y > viewBot + 40) continue;
        fg.globalAlpha = 0.9 * (1 - hd.t / 0.6);
        fg.drawImage(HOT, hd.x - hd.r, hd.y - hd.r, hd.r * 2, hd.r * 2);
      }
      for (i = 0; i < pulses.length; i++) {
        var p = pulses[i], pb = p.b, k = p.s | 0, t = p.s - k;
        if (k + 1 >= pb.n) continue;
        var px = pb.p[k * 2] + (pb.p[k * 2 + 2] - pb.p[k * 2]) * t, py = pb.p[k * 2 + 1] + (pb.p[k * 2 + 3] - pb.p[k * 2 + 1]) * t;
        if (py < viewTop - 10 || py > viewBot + 10) continue;
        fg.globalAlpha = Math.min(1, p.t * 4) * Math.min(1, (pb.c - p.s) / 6) * 0.95;
        r = 4.5;
        fg.drawImage(HOT, px - r, py - r, r * 2, r * 2);
      }
      fg.restore();
    }
    fg.globalAlpha = 1;
    fg.globalCompositeOperation = 'source-over';
  }

  function umbrella(g, r, x, y, h, col) {
    var lean = (r() - 0.5) * h * 0.12, tx = x + lean, ty = y - h, rx = h * (0.3 + r() * 0.08), ry = h * 0.11;
    g.strokeStyle = col;
    g.lineWidth = Math.max(1, h * 0.035);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y + 2);
    g.bezierCurveTo(x + h * 0.05, y - h * 0.35, tx - h * 0.05, y - h * 0.65, tx, ty + h * 0.05);
    g.stroke();
    function dome(cx, cy, wx, wy) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(cx - wx, cy);
      g.bezierCurveTo(cx - wx, cy - wy * 1.4, cx + wx, cy - wy * 1.4, cx + wx, cy);
      var sc = 6 + Math.floor(r() * 3);
      for (var i = sc; i > 0; i--) {
        var xa = cx - wx + (i / sc) * wx * 2, xb = cx - wx + ((i - 1) / sc) * wx * 2;
        g.quadraticCurveTo((xa + xb) / 2, cy + wy * (0.35 + r() * 0.3), xb, cy);
      }
      g.closePath();
      g.fill();
    }
    dome(tx, ty + ry * 0.4, rx, ry);
    dome(tx, ty, rx * 0.97, ry);
    dome(tx + (r() - 0.5) * rx * 0.3, ty - ry * 0.9, rx * 0.55, ry * 0.8);
  }

  function fern(g, r, x, y, h, col) {
    var lean = (r() - 0.5) * h * 0.2, tx = x + lean, ty = y - h;
    g.strokeStyle = col;
    g.lineCap = 'round';
    g.lineWidth = Math.max(1, h * 0.05);
    g.beginPath();
    g.moveTo(x, y + 2);
    g.quadraticCurveTo(x - lean * 0.3, y - h * 0.5, tx, ty);
    g.stroke();
    var n = 8 + Math.floor(r() * 3);
    g.lineWidth = Math.max(0.7, h * 0.016);
    g.beginPath();
    for (var k = 0; k < n; k++) {
      var u = k / (n - 1), a = -Math.PI / 2 + (u - 0.5) * 2.7 + (r() - 0.5) * 0.25;
      var fl = h * (0.42 + r() * 0.14) * (1 - Math.abs(u - 0.5) * 0.35);
      var ex = tx + Math.cos(a) * fl, ey = ty + Math.sin(a) * fl * 0.5 + fl * 0.42;
      var cx = tx + Math.cos(a) * fl * 0.6, cy = ty + Math.sin(a) * fl * 0.85 - fl * 0.05;
      g.moveTo(tx, ty);
      g.quadraticCurveTo(cx, cy, ex, ey);
      for (var j = 1; j <= 11; j++) {
        var t = j / 12, it = 1 - t;
        var px = it * it * tx + 2 * it * t * cx + t * t * ex, py = it * it * ty + 2 * it * t * cy + t * t * ey;
        var dx = 2 * it * (cx - tx) + 2 * t * (ex - cx), dy = 2 * it * (cy - ty) + 2 * t * (ey - cy);
        var dl = Math.hypot(dx, dy) || 1, nx = -dy / dl, ny = dx / dl, tX = dx / dl, tY = dy / dl, ll = fl * 0.17 * (1 - t * 0.72);
        g.moveTo(px, py);
        g.lineTo(px + nx * ll + tX * ll * 0.45, py + ny * ll + tY * ll * 0.45 + ll * 0.25);
        g.moveTo(px, py);
        g.lineTo(px - nx * ll + tX * ll * 0.45, py - ny * ll + tY * ll * 0.45 + ll * 0.25);
      }
    }
    g.stroke();
  }

  function buildSky() {
    sw = Math.max(1, sky.clientWidth);
    sh = Math.max(1, sky.clientHeight);
    sdpr = dpr;
    skyCv.width = Math.round(sw * sdpr);
    skyCv.height = Math.round(sh * sdpr);
    skyTop = sky.getBoundingClientRect().top + scrollY();
    var g = sg, mn = sky.querySelector('.moon'), mr = mn ? mn.getBoundingClientRect() : null, sr = sky.getBoundingClientRect();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, skyCv.width, skyCv.height);
    g.setTransform(sdpr, 0, 0, sdpr, 0, 0);
    var r = rng(0x1d872b41), base = clamp(sh * 0.12, 44, 92);
    treeTop = sh - base * 1.35;
    var n = Math.round(sw * sh / 1500), st = [];
    for (var i = 0; i < n; i++) st.push(r() * sw, Math.pow(r(), 1.2) * (sh - base * 0.6), r(), r() * TAU);
    for (var gi = 0; gi < 3; gi++) {
      g.beginPath();
      for (var k = gi * 4; k < st.length; k += 12) {
        var s = 0.6 + st[k + 2] * 1.1;
        g.rect(st[k] - s / 2, st[k + 1] - s / 2, s, s);
      }
      g.globalAlpha = 0.35 + gi * 0.2;
      g.fillStyle = gi === 1 ? '#dfe6ff' : '#fff6e8';
      g.fill();
    }
    g.globalAlpha = 1;
    twk = [];
    for (var q = 0; q < st.length; q += 36) {
      var qx = st[q], qy = st[q + 1];
      if (qy >= treeTop) continue;
      if (mr && qx > mr.left - sr.left - 8 && qx < mr.right - sr.left + 8 && qy > mr.top - sr.top - 8 && qy < mr.bottom - sr.top + 8) continue;
      twk.push(qx, qy, st[q + 2], st[q + 3]);
    }
    var x;
    for (x = -base * 0.3; x < sw + base * 0.3; x += base * (0.28 + r() * 0.5)) {
      if (r() < 0.45) umbrella(g, r, x, sh, base * (0.4 + r() * 0.6), '#0E0B18'); else fern(g, r, x, sh, base * (0.38 + r() * 0.45), '#0E0B18');
    }
    for (x = -base * 0.2; x < sw + base * 0.3; x += base * (0.7 + r() * 1.1)) {
      var hh = base * (0.6 + r() * 0.7);
      if (Math.abs(x - root.x) < cap.w * 0.8 + hh * 0.3) continue;
      if (r() < 0.5) umbrella(g, r, x, sh, hh, '#07060C'); else fern(g, r, x, sh, hh * 0.8, '#07060C');
    }
  }

  function finishStatic() {
    stop();
    var guard = 0, reseed = 0;
    while (guard < 600000) {
      for (var i = 0; i < live.length; i++) {
        var b = live[i];
        if (b.on) { step(b, 0, 0, 0, 0); guard++; }
      }
      compact();
      if (!live.length) {
        if (deep.y < limitY - 90 && reseed++ < 40) descend(deep.y + 420);
        else break;
      }
    }
    for (var k = 0; k < live.length; k++) kill(live[k]);
    live = []; heads = []; pulses = []; flashes = []; spores = [];
    fg.setTransform(1, 0, 0, 1, 0, 0);
    fg.clearRect(0, 0, fx.width, fx.height);
  }

  function frame(ts) {
    raf = 0;
    if (!running) return;
    try {
      var dt = last ? Math.min(0.05, Math.max(0, (ts - last) / 1000)) : 1 / 60;
      last = ts;
      now += dt;
      var sy = scrollY();
      update(dt, sy);
      draw(sy);
    } catch (e) {
      broken = true;
      running = false;
      return;
    }
    raf = win.requestAnimationFrame(frame);
  }

  function start() {
    if (still || broken || running || doc.hidden) return;
    running = true;
    last = 0;
    raf = win.requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
  }

  function build() {
    measure();
    sizeFx();
    buildTiles();
    resetSim();
    decor();
    buildSky();
    seed();
    if (still) finishStatic();
  }

  function refit() {
    if (broken) return;
    try {
      var ow = W, ol = limitY, ob = badge ? badge.y0 : 0, osw = sw, osh = sh;
      measure();
      sizeFx();
      if (W !== ow || Math.abs(limitY - ol) > 2 || Math.abs((badge ? badge.y0 : 0) - ob) > 2) { build(); start(); return; }
      if (sky.clientWidth !== osw || sky.clientHeight !== osh) buildSky();
    } catch (e) {
      broken = true;
      stop();
    }
  }

  try {
    build();
  } catch (e) {
    broken = true;
    flat();
    return;
  }

  var rt = 0;
  win.addEventListener('resize', function () {
    if (rt) win.clearTimeout(rt);
    rt = win.setTimeout(refit, 160);
  }, { passive: true });
  win.addEventListener('load', refit);
  if (doc.fonts && doc.fonts.ready && doc.fonts.ready.then) doc.fonts.ready.then(refit, function () {});

  if ('ResizeObserver' in win) {
    try {
      new win.ResizeObserver(function () {
        if (broken) return;
        try {
          view();
          docH = Math.max(1, Math.floor(soil.getBoundingClientRect().bottom + scrollY()));
          sizeFx();
          if (running) draw(scrollY());
        } catch (e) {}
      }).observe(soil);
    } catch (e) {}
  }

  doc.addEventListener('visibilitychange', function () {
    if (doc.hidden) stop(); else start();
  });

  if ('IntersectionObserver' in win) {
    try {
      new win.IntersectionObserver(function (es) {
        for (var i = 0; i < es.length; i++) skyOn = es[i].isIntersecting;
      }).observe(sky);
    } catch (e) {}
  }

  function point(e, keep) {
    ptr.cx = e.clientX;
    ptr.cy = e.clientY;
    ptr.on = true;
    ptr.until = e.pointerType === 'mouse' ? Infinity : now + keep;
  }
  win.addEventListener('pointermove', function (e) { if (!still) point(e, 1.6); }, { passive: true });
  win.addEventListener('pointerdown', function (e) { if (!still) point(e, 2.6); }, { passive: true });
  html.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') ptr.on = false; }, { passive: true });

  var mq = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (mq) {
    var onMq = function () {
      try {
        if (mq.matches && !still) {
          still = true;
          html.classList.add('still');
          finishStatic();
        } else if (!mq.matches && still) {
          still = false;
          html.classList.remove('still');
          build();
          start();
        }
      } catch (e) {
        broken = true;
        stop();
      }
    };
    if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
  }

  start();
})();
