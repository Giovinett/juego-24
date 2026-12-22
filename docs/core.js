/* Lógica pura del juego (sin DOM). Se carga como <script> clásico y también
   desde Node (tests y build) leyendo globalThis.J24. */
(function () {
  'use strict';

  var DIGITS = '123456789abcd';           // 1..13 en un carácter
  var TIERS = 4;
  var TIME_CAP = 15 * 60 * 1000;           // tiempos > 15 min no cuentan
  var SYM = { '+': '+', '-': '\u2212', '*': '\u00d7', '/': '\u00f7' };
  var PREC = { '+': 1, '-': 1, '*': 2, '/': 2 };

  /* ---------- registros y notación ---------- */

  // Un registro = 1 a 3 soluciones RPN de 7 caracteres concatenadas.
  function parseRecord(rec) {
    var sols = [];
    for (var i = 0; i + 7 <= rec.length; i += 7) sols.push(rec.slice(i, i + 7));
    var nums = [];
    for (var j = 0; j < 7; j++) {
      var k = DIGITS.indexOf(sols[0][j]);
      if (k >= 0) nums.push(k + 1);
    }
    return { nums: nums, sols: sols };
  }

  function rpnToTree(rpn) {
    var st = [];
    for (var i = 0; i < rpn.length; i++) {
      var c = rpn[i], k = DIGITS.indexOf(c);
      if (k >= 0) st.push({ v: k + 1 });
      else { var r = st.pop(), l = st.pop(); st.push({ op: c, l: l, r: r }); }
    }
    return st[0];
  }

  function treeToRpn(t) {
    return t.op ? treeToRpn(t.l) + treeToRpn(t.r) + t.op : DIGITS[t.v - 1];
  }

  // Infijo con el mínimo de paréntesis. ascii=true usa + - * / sin espacios.
  function treeToInfix(t, ascii) {
    if (!t.op) return String(t.v);
    var p = PREC[t.op];
    var l = treeToInfix(t.l, ascii), r = treeToInfix(t.r, ascii);
    if (t.l.op && PREC[t.l.op] < p) l = '(' + l + ')';
    if (t.r.op && (PREC[t.r.op] < p || (PREC[t.r.op] === p && (t.op === '-' || t.op === '/')))) r = '(' + r + ')';
    return ascii ? l + t.op + r : l + ' ' + SYM[t.op] + ' ' + r;
  }

  function toInfix(rpn) { return treeToInfix(rpnToTree(rpn), false); }

  /* ---------- calculadora (fracciones exactas) ---------- */

  function gcd(a, b) { while (b) { var r = a % b; a = b; b = r; } return a; }
  function frac(n, d) {
    if (d < 0) { n = -n; d = -d; }
    var g = gcd(Math.abs(n), d) || 1;
    return { n: n / g, d: d / g };
  }
  function apply(a, op, b) {
    if (op === '+') return frac(a.n * b.d + b.n * a.d, a.d * b.d);
    if (op === '-') return frac(a.n * b.d - b.n * a.d, a.d * b.d);
    if (op === '*') return frac(a.n * b.n, a.d * b.d);
    if (b.n === 0) return null;                 // dividir por cero
    return frac(a.n * b.d, a.d * b.n);
  }

  /* Cartas a la vista: 4 lugares, null = ya usada. Cada paso [i, op, j] junta
     la carta i con la j y deja el resultado en el lugar j. Devuelve null si
     algún paso no es válido. */
  function calcCards(ord, steps) {
    var cards = [];
    for (var k = 0; k < 4; k++) cards.push({ n: ord[k], d: 1, t: { v: ord[k] } });
    if (steps === undefined) return cards;
    if (!Array.isArray(steps) || steps.length > 3) return null;
    for (var s = 0; s < steps.length; s++) {
      var st = steps[s];
      if (!Array.isArray(st) || st.length !== 3) return null;
      var i = st[0], op = st[1], j = st[2];
      if (!isInt(i) || !isInt(j) || i === j || i < 0 || j < 0 || i > 3 || j > 3 ||
          !cards[i] || !cards[j] || typeof op !== 'string' || !PREC[op]) return null;
      var r = apply(cards[i], op, cards[j]);
      if (!r) return null;
      r.t = { op: op, l: cards[i].t, r: cards[j].t };
      cards[j] = r; cards[i] = null;
    }
    return cards;
  }

  function fracText(c) {
    var s = (c.n < 0 ? '\u2212' : '') + Math.abs(c.n);
    return c.d === 1 ? s : s + '/' + c.d;
  }

  /* ---------- azar reproducible ---------- */

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var permCache = {};
  function permutation(n, seed) {
    var key = n + ':' + seed;
    if (permCache[key]) return permCache[key];
    var rnd = mulberry32(seed), p = new Array(n);
    for (var i = 0; i < n; i++) p[i] = i;
    for (var j = n - 1; j > 0; j--) {
      var k = Math.floor(rnd() * (j + 1)), tmp = p[j];
      p[j] = p[k]; p[k] = tmp;
    }
    permCache = {}; permCache[key] = p;     // guarda solo la última
    return p;
  }

  function randomSeed(rand) { return Math.floor(rand() * 4294967296) >>> 0; }

  /* ---------- fechas ---------- */

  function dayKey(ts) {
    var d = new Date(ts);
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  /* ---------- estado ---------- */

  function defaults(dataV) {
    var cur = [], decks = [];
    for (var t = 0; t < TIERS; t++) { cur.push(null); decks.push({ seed: 0, pos: -1 }); }
    return { v: 1, dataV: dataV, tier: 1, cur: cur, decks: decks, last: null };
  }

  var REC_RE = /^(?:[1-9a-d+\-*\/]{7}){1,3}$/;
  function isInt(x) { return typeof x === 'number' && Math.floor(x) === x && isFinite(x); }

  // Una combinación guardada es válida solo si todo cuadra; si no, se descarta.
  function validCur(c) {
    if (!c || typeof c !== 'object' || typeof c.rec !== 'string' || !REC_RE.test(c.rec)) return null;
    var p = parseRecord(c.rec);
    if (p.nums.length !== 4 || !Array.isArray(c.ord) || c.ord.length !== 4) return null;
    if (c.ord.slice().sort(function (a, b) { return a - b; }).join() !== p.nums.slice().sort(function (a, b) { return a - b; }).join()) return null;
    if (!isInt(c.alt) || c.alt < 0 || c.alt >= p.sols.length) c.alt = 0;
    if (!isInt(c.shownAt)) c.shownAt = 0;
    c.revealed = c.revealed === true;
    if (!isInt(c.revealedAt)) c.revealedAt = 0;
    if (!calcCards(c.ord, c.calc)) c.calc = [];
    return c;
  }
  function validDeck(d) {
    return d && isInt(d.pos) && d.pos >= -1 && isInt(d.seed) && d.seed >= 0 && d.seed < 4294967296 ? d : null;
  }

  function loadState(json, dataV) {
    var s;
    try { s = JSON.parse(json); } catch (e) { s = null; }
    if (!s || s.v !== 1 || !Array.isArray(s.cur) || !Array.isArray(s.decks) ||
        s.cur.length !== TIERS || s.decks.length !== TIERS) return defaults(dataV);
    var d = defaults(dataV);
    d.tier = (isInt(s.tier) && s.tier >= 0 && s.tier < TIERS) ? s.tier : 1;
    for (var t = 0; t < TIERS; t++) {
      d.cur[t] = validCur(s.cur[t]);          // el registro va guardado entero: sobrevive a datos nuevos
      if (s.dataV === dataV && validDeck(s.decks[t])) d.decks[t] = s.decks[t];
    }
    var L = s.last;
    if (s.dataV === dataV && L && isInt(L.tier) && L.tier >= 0 && L.tier < TIERS && validCur(L.cur) &&
        validDeck(L.deck) && typeof L.day === 'string' && typeof L.miss === 'boolean' && isInt(L.ms)) d.last = L;
    return d;
  }

  function loadHist(json) {
    var h;
    try { h = JSON.parse(json); } catch (e) { h = null; }
    if (!h || typeof h !== 'object' || Array.isArray(h)) return {};
    var out = {};
    for (var day in h) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Array.isArray(h[day])) continue;
      var row = [];
      for (var i = 0; i < TIERS * 4; i++) { var v = +h[day][i]; row.push(v >= 0 && isFinite(v) ? v : 0); }
      out[day] = row;
    }
    return out;
  }

  function tierList(data, t, cache) {
    if (!cache[t]) cache[t] = data.t[t].split(' ');
    return cache[t];
  }

  // Saca la próxima combinación del mazo del nivel t.
  function draw(state, data, t, now, rand, cache) {
    var list = tierList(data, t, cache), n = list.length, deck = state.decks[t];
    var lastIdx = -1;
    if (deck.pos >= 0 && deck.pos <= n) {
      var prevP = permutation(n, deck.seed);
      if (deck.pos > 0) lastIdx = prevP[deck.pos - 1];
    }
    if (deck.pos < 0 || deck.pos >= n) {    // mazo nuevo, sin repetir la última
      var tries = 0;
      do { deck.seed = randomSeed(rand); tries++; }
      while (tries < 10 && n > 1 && permutation(n, deck.seed)[0] === lastIdx);
      deck.pos = 0;
    }
    var idx = permutation(n, deck.seed)[deck.pos];
    deck.pos++;
    var rec = list[idx], nums = parseRecord(rec).nums.slice();
    for (var i = nums.length - 1; i > 0; i--) {   // orden de presentación al azar
      var k = Math.floor(rand() * (i + 1)), tmp = nums[i];
      nums[i] = nums[k]; nums[k] = tmp;
    }
    state.cur[t] = { rec: rec, ord: nums, shownAt: now, revealed: false, revealedAt: 0, alt: 0, calc: [] };
    return state.cur[t];
  }

  function histRow(hist, day) {
    if (!hist[day]) { hist[day] = []; for (var i = 0; i < TIERS * 4; i++) hist[day].push(0); }
    return hist[day];
  }

  function copy(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

  /* Acciones: reveal | solved | had | missed | alt | tier | undo
     | calc ([i, op, j]) | calcBack | calcReset
     Devuelve true si cambió algo. ctx = { data, now, rand, cache } */
  function act(state, hist, action, arg, ctx) {
    var t = state.tier, cur = state.cur[t];
    switch (action) {
      case 'calc': {
        if (!cur || cur.revealed) return false;
        var next = (cur.calc || []).concat([arg]);
        if (!calcCards(cur.ord, next)) return false;
        cur.calc = next;
        return true;
      }
      case 'calcBack':
        if (!cur || cur.revealed || !cur.calc || !cur.calc.length) return false;
        cur.calc = cur.calc.slice(0, -1);
        return true;
      case 'calcReset':
        if (!cur || cur.revealed || !cur.calc || !cur.calc.length) return false;
        cur.calc = [];
        return true;
      case 'tier':
        if (!(arg >= 0 && arg < TIERS) || arg === state.tier) return false;
        state.tier = arg; state.last = null;
        if (!state.cur[arg]) draw(state, ctx.data, arg, ctx.now, ctx.rand, ctx.cache);
        return true;
      case 'reveal':
        if (!cur || cur.revealed) return false;
        cur.revealed = true; cur.revealedAt = ctx.now; state.last = null;
        return true;
      case 'alt':
        if (!cur || !cur.revealed) return false;
        cur.alt = (cur.alt + 1) % parseRecord(cur.rec).sols.length;
        return true;
      case 'solved': case 'had': case 'missed': {
        if (!cur) return false;
        if (action === 'solved' && cur.revealed) return false;
        if (action !== 'solved' && !cur.revealed) return false;
        var end = cur.revealed ? cur.revealedAt : ctx.now;
        var ms = end - cur.shownAt;
        var timed = ms >= 0 && ms <= TIME_CAP;
        var day = dayKey(ctx.now), row = histRow(hist, day), base = t * 4;
        var miss = action === 'missed';
        row[base + (miss ? 1 : 0)]++;
        if (timed) { row[base + 2] += ms; row[base + 3]++; }
        state.last = { tier: t, cur: copy(cur), deck: copy(state.decks[t]), day: day,
                       miss: miss, ms: timed ? ms : -1 };
        draw(state, ctx.data, t, ctx.now, ctx.rand, ctx.cache);
        return true;
      }
      case 'undo': {
        var L = state.last;
        if (!L) return false;
        var r = hist[L.day];
        if (r) {
          var b = L.tier * 4;
          r[b + (L.miss ? 1 : 0)] = Math.max(0, r[b + (L.miss ? 1 : 0)] - 1);
          if (L.ms >= 0) { r[b + 2] = Math.max(0, r[b + 2] - L.ms); r[b + 3] = Math.max(0, r[b + 3] - 1); }
        }
        state.tier = L.tier; state.cur[L.tier] = L.cur; state.decks[L.tier] = L.deck;
        state.last = null;
        return true;
      }
    }
    return false;
  }

  /* ---------- estadísticas ---------- */

  // Suma de los últimos `days` días (incluido hoy). tier = -1 → todos.
  function sumDays(hist, now, days, tier) {
    var out = { ok: 0, ko: 0, ms: 0, n: 0 };
    for (var i = 0; i < days; i++) {
      var d = new Date(now); d.setDate(d.getDate() - i);
      var row = hist[dayKey(d.getTime())];
      if (!row) continue;
      for (var t = 0; t < TIERS; t++) {
        if (tier >= 0 && t !== tier) continue;
        out.ok += row[t * 4] || 0; out.ko += row[t * 4 + 1] || 0;
        out.ms += row[t * 4 + 2] || 0; out.n += row[t * 4 + 3] || 0;
      }
    }
    return out;
  }

  var api = {
    DIGITS: DIGITS, TIERS: TIERS, TIME_CAP: TIME_CAP,
    parseRecord: parseRecord, rpnToTree: rpnToTree, treeToRpn: treeToRpn,
    treeToInfix: treeToInfix, toInfix: toInfix,
    mulberry32: mulberry32, permutation: permutation,
    calcCards: calcCards, fracText: fracText,
    dayKey: dayKey, defaults: defaults, loadState: loadState, loadHist: loadHist,
    draw: draw, act: act, sumDays: sumDays, validCur: validCur
  };
  globalThis.J24 = api;
})();
