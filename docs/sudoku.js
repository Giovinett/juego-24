/* Sudoku: lógica pura (sin DOM). Script clásico; Node (tests y generador)
   lo carga y lee globalThis.SDK. Nada acá corre si no se lo llama. */
(function () {
  'use strict';

  var TIERS = 4;
  var GAP_CAP = 10 * 60 * 1000;   // un hueco de más de 10 min sin tocar cuenta como 10
  var UNDO_MAX = 200;
  var ALL = 0x3FE;                // bits 1..9

  var ROW = [], COL = [], BOX = [], UNITS = [], PEERS = [], POP = [];
  for (var i = 0; i < 81; i++) { ROW[i] = (i / 9) | 0; COL[i] = i % 9; BOX[i] = ((ROW[i] / 3) | 0) * 3 + ((COL[i] / 3) | 0); }
  for (var u = 0; u < 27; u++) UNITS.push([]);
  for (i = 0; i < 81; i++) { UNITS[ROW[i]].push(i); UNITS[9 + COL[i]].push(i); UNITS[18 + BOX[i]].push(i); }
  for (i = 0; i < 81; i++) {
    var p = [];
    for (var j = 0; j < 81; j++) if (j !== i && (ROW[j] === ROW[i] || COL[j] === COL[i] || BOX[j] === BOX[i])) p.push(j);
    PEERS.push(p);
  }
  for (i = 0; i < 1024; i++) POP[i] = (i & 1) + POP[i >> 1] || 0;

  /* ---------- reglas ---------- */

  // Casillas con un número repetido en su fila, columna o caja.
  function conflicts(x) {
    var bad = [];
    for (var k = 0; k < 81; k++) bad.push(false);
    for (var u = 0; u < 27; u++) {
      var seen = [0, -1, -1, -1, -1, -1, -1, -1, -1, -1], cells = UNITS[u];
      for (var m = 0; m < 9; m++) {
        var c = cells[m], d = x.charCodeAt(c) - 48;
        if (!d) continue;
        if (seen[d] >= 0) { bad[c] = true; bad[seen[d]] = true; } else seen[d] = c;
      }
    }
    return bad;
  }

  // Lleno y sin repetidos: con solución única, es la solución.
  function complete(x) {
    if (x.indexOf('0') >= 0) return false;
    var b = conflicts(x);
    for (var k = 0; k < 81; k++) if (b[k]) return false;
    return true;
  }

  /* ---------- resolver (para Revisar y para el generador) ---------- */

  // Cuenta soluciones hasta `limit`; si out, deja la primera en out.s.
  function solveCount(p, limit, out) {
    var g = [], r = [0, 0, 0, 0, 0, 0, 0, 0, 0], c = r.slice(), b = r.slice();
    for (var k = 0; k < 81; k++) {
      var d = p.charCodeAt(k) - 48;
      g.push(d);
      if (!d) continue;
      var bit = 1 << d;
      if ((r[ROW[k]] | c[COL[k]] | b[BOX[k]]) & bit) return 0;
      r[ROW[k]] |= bit; c[COL[k]] |= bit; b[BOX[k]] |= bit;
    }
    var count = 0;
    function rec() {
      var best = -1, bm = 0, bn = 10;
      for (var k = 0; k < 81; k++) {
        if (g[k]) continue;
        var m = ALL & ~(r[ROW[k]] | c[COL[k]] | b[BOX[k]]), n = POP[m];
        if (n < bn) { best = k; bm = m; bn = n; if (n < 2) break; }
      }
      if (best < 0) {
        count++;
        if (out && count === 1) out.s = g.join('');
        return count >= limit;
      }
      if (!bn) return false;
      var R = ROW[best], C = COL[best], B = BOX[best];
      for (var d = 1; d <= 9; d++) {
        var bit = 1 << d;
        if (!(bm & bit)) continue;
        g[best] = d; r[R] |= bit; c[C] |= bit; b[B] |= bit;
        if (rec()) return true;
        g[best] = 0; r[R] &= ~bit; c[C] &= ~bit; b[B] &= ~bit;
      }
      return false;
    }
    rec();
    return count;
  }

  function solve(p) { var o = {}; return solveCount(p, 1, o) ? o.s : null; }

  /* ---------- azar ---------- */

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, rand) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // Mismo puzzle con otra cara: cambia dígitos, filas y columnas, y a veces
  // lo traspone. La dificultad no cambia. Solo usa permutaciones que respetan
  // la simetría de giro (fila r ↔ 8−r): intercambiar las bandas de los bordes,
  // filas de la banda 2 en espejo de la 0, banda del medio igual o invertida.
  function transform(p, rand) {
    var dm = [0].concat(shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rand));
    function lines() {
      var out = [], b0 = rand() < 0.5 ? 0 : 2, s0 = shuffle([0, 1, 2], rand), mid = rand() < 0.5;
      for (var k = 0; k < 3; k++) out[k] = 3 * b0 + s0[k];
      for (k = 0; k < 3; k++) out[3 + k] = 3 + (mid ? 2 - k : k);
      for (k = 0; k < 3; k++) out[8 - k] = 8 - out[k];
      return out;
    }
    var rows = lines(), cols = lines(), tr = rand() < 0.5, s = '';
    for (var k = 0; k < 81; k++) {
      var R = ROW[k], C = COL[k];
      if (tr) { var t = R; R = C; C = t; }
      s += dm[p.charCodeAt(rows[R] * 9 + cols[C]) - 48];
    }
    return s;
  }

  /* ---------- estado ---------- */

  function dayKey(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1) + '-' + (d.getDate() < 10 ? '0' : '') + d.getDate();
  }

  // since: cuándo arrancó el reloj del sudoku; 0 = en pausa.
  function defaults(v) {
    return { v: v, tier: 1, notes: false, since: 0, cur: [null, null, null, null], decks: [null, null, null, null] };
  }

  var GRID_RE = /^[0-9]{81}$/;
  function isInt(n, lo, hi) { return typeof n === 'number' && n === Math.floor(n) && n >= lo && n <= hi; }

  function validCur(c) {
    if (!c || typeof c !== 'object' || typeof c.g !== 'string' || typeof c.x !== 'string' ||
        !GRID_RE.test(c.g) || !GRID_RE.test(c.x)) return false;
    for (var k = 0; k < 81; k++) if (c.g[k] !== '0' && c.x[k] !== c.g[k]) return false;
    if (!Array.isArray(c.n) || c.n.length !== 81) return false;
    for (k = 0; k < 81; k++) if (!isInt(c.n[k], 0, ALL) || (c.n[k] & 1)) return false;
    return isInt(c.ms, 0, 1e10) && isInt(c.sel, -1, 80) && typeof c.done === 'boolean';
  }

  // Lee lo guardado; descarta solo lo roto, nunca deja la app trabada.
  function loadState(raw, v, now) {
    var st = defaults(v), o;
    st.since = now || 0;
    try { o = JSON.parse(raw); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return st;
    if (isInt(o.tier, 0, 3)) st.tier = o.tier;
    st.notes = o.notes === true;
    for (var t = 0; t < TIERS; t++) {
      var c = o.cur && o.cur[t];
      if (validCur(c)) {
        var u = Array.isArray(c.u) ? c.u.filter(function (m) {
          return Array.isArray(m) && m.length && m.length % 3 === 0 && m.every(function (n, i) {
            return i % 3 === 0 ? isInt(n, 0, 80) : i % 3 === 1 ? isInt(n, 0, 9) : isInt(n, 0, ALL);
          });
        }).slice(-UNDO_MAX) : [];
        var chk = Array.isArray(c.chk) && c.chk.every(function (n) { return isInt(n, 0, 80); }) ? c.chk : null;
        st.cur[t] = { g: c.g, x: c.x, n: c.n.slice(), ms: c.ms, sel: c.sel, done: c.done, u: u, chk: chk };
      }
      var d = o.decks && o.decks[t];
      if (o.v === v && d && isInt(d.seed, 0, 4294967295) && isInt(d.pos, 0, 1e6)) st.decks[t] = { seed: d.seed, pos: d.pos };
    }
    return st;
  }

  function loadHist(raw) {
    var h = {}, o;
    try { o = JSON.parse(raw); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return h;
    for (var day in o) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Array.isArray(o[day])) continue;
      var row = [];
      for (var i = 0; i < 12; i++) { var n = +o[day][i]; row.push(n > 0 && isFinite(n) ? n : 0); }
      h[day] = row;
    }
    return h;
  }

  function permutation(seed, n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(i);
    return shuffle(a, mulberry32(seed));
  }

  // Siguiente puzzle del mazo de ese nivel, con una cara nueva.
  function draw(st, data, t, rand) {
    var n = data.t[t].length / 81, d = st.decks[t];
    if (!d || d.pos >= n) d = st.decks[t] = { seed: Math.floor(rand() * 4294967296), pos: 0 };
    var idx = permutation(d.seed, n)[d.pos++];
    var g = transform(data.t[t].substr(idx * 81, 81), rand), z = [];
    for (var k = 0; k < 81; k++) z.push(0);
    st.cur[t] = { g: g, x: g, n: z, ms: 0, sel: -1, done: false, u: [], chk: null };
    return st.cur[t];
  }

  function flush(st, now) {
    var c = st.cur[st.tier];
    if (st.since && c && !c.done) c.ms += Math.max(0, Math.min(now - st.since, GAP_CAP));
    if (st.since) st.since = now;
  }

  function setCell(c, k, d, n, mv) {
    if (c.x[k] === String(d) && c.n[k] === n) return;
    mv.push(k, +c.x[k], c.n[k]);
    c.x = c.x.slice(0, k) + d + c.x.slice(k + 1);
    c.n[k] = n;
  }

  function bump(hist, now, idx, add) {
    var day = dayKey(now), row = hist[day];
    if (!row) { row = hist[day] = []; for (var i = 0; i < 12; i++) row.push(0); }
    row[idx] += add;
  }

  // ¿Hay algo tuyo en el tablero (números o notas)?
  function touched(c) {
    if (c.x !== c.g) return true;
    for (var k = 0; k < 81; k++) if (c.n[k]) return true;
    return false;
  }

  // ctx: { data, now, rand }. Devuelve true si algo cambió.
  function act(st, hist, action, arg, ctx) {
    var now = ctx.now;
    flush(st, now);
    if (action === 'tier') {
      if (arg === st.tier || !isInt(arg, 0, 3)) return false;
      st.tier = arg;
      if (!st.cur[arg]) draw(st, ctx.data, arg, ctx.rand);
      return true;
    }
    if (action === 'notes') { st.notes = !st.notes; return true; }

    var c = st.cur[st.tier];
    if (!c) { draw(st, ctx.data, st.tier, ctx.rand); return true; }

    if (action === 'new') {
      if (!c.done && touched(c)) bump(hist, now, st.tier * 3 + 2, 1);
      draw(st, ctx.data, st.tier, ctx.rand);
      return true;
    }
    if (action === 'cell') {
      if (!isInt(arg, 0, 80)) return false;
      if (c.sel === arg) return false;
      c.sel = arg;
      return true;
    }
    if (c.done) return false;

    var k = c.sel, mv = [];
    if (action === 'num') {
      if (k < 0 || c.g[k] !== '0' || !isInt(arg, 1, 9)) return false;
      if (st.notes) {
        if (c.x[k] !== '0') return false;
        setCell(c, k, 0, c.n[k] ^ (1 << arg), mv);
      } else if (c.x[k] === String(arg)) {
        setCell(c, k, 0, 0, mv);
      } else {
        setCell(c, k, arg, 0, mv);
        var bit = 1 << arg;
        PEERS[k].forEach(function (q) { if (c.n[q] & bit) setCell(c, q, +c.x[q], c.n[q] & ~bit, mv); });
      }
    } else if (action === 'erase') {
      if (k < 0 || c.g[k] !== '0') return false;
      setCell(c, k, 0, 0, mv);
    } else if (action === 'undo') {
      var last = c.u.pop();
      if (!last) return false;
      for (var i = last.length - 3; i >= 0; i -= 3) {
        var q = last[i];
        c.x = c.x.slice(0, q) + last[i + 1] + c.x.slice(q + 1);
        c.n[q] = last[i + 2];
      }
      c.sel = last[0];
      c.chk = null;
    } else if (action === 'check') {
      var sol = solve(c.g), wrong = [];
      if (!sol) return false;
      for (var m = 0; m < 81; m++) if (c.x[m] !== '0' && c.x[m] !== sol[m]) wrong.push(m);
      c.chk = wrong;
      return true;
    } else return false;

    if (action !== 'undo') {
      if (!mv.length) return false;
      c.u.push(mv);
      if (c.u.length > UNDO_MAX) c.u.shift();
      c.chk = null;
    }
    if (complete(c.x)) {
      c.done = true;
      c.sel = -1;
      bump(hist, now, st.tier * 3, 1);
      bump(hist, now, st.tier * 3 + 1, c.ms);
    }
    return true;
  }

  // La app pasa a segundo plano o a otro juego: el reloj se detiene.
  function pause(st, now) { flush(st, now); st.since = 0; }
  function resume(st, now) { st.since = now; }

  function sumDays(hist, now, days, tier) {
    var s = { ok: 0, ms: 0, ko: 0 };
    for (var i = 0; i < days; i++) {
      var d = new Date(now); d.setDate(d.getDate() - i);
      var row = hist[dayKey(d.getTime())];
      if (!row) continue;
      for (var t = 0; t < TIERS; t++) {
        if (tier >= 0 && t !== tier) continue;
        s.ok += row[t * 3]; s.ms += row[t * 3 + 1]; s.ko += row[t * 3 + 2];
      }
    }
    return s;
  }

  globalThis.SDK = {
    ROW: ROW, COL: COL, BOX: BOX, UNITS: UNITS, PEERS: PEERS, POP: POP, ALL: ALL, GAP_CAP: GAP_CAP, UNDO_MAX: UNDO_MAX,
    conflicts: conflicts, complete: complete, solveCount: solveCount, solve: solve,
    mulberry32: mulberry32, shuffle: shuffle, transform: transform, permutation: permutation, dayKey: dayKey,
    defaults: defaults, loadState: loadState, loadHist: loadHist, draw: draw, act: act,
    pause: pause, resume: resume, sumDays: sumDays, validCur: validCur, touched: touched
  };
})();
