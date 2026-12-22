/* DOM del sudoku. No agrega listeners: app.js le pasa los toques.
   Solo repinta las casillas que cambiaron. */
(function () {
  'use strict';
  var S = globalThis.SDK, DATA = globalThis.SDK_DATA;
  var KS = 'j24k', KH = 'j24kh';
  var DESC = [
    'Sin anotar: alcanza con mirar',
    'Con notas: bloqueos y pares',
    'Tríos, X-Wing o XY-Wing',
    'Coloreo, XYZ-Wing o pez espada'
  ];
  var io, st, hist, el = {}, cells = [], drawn = [], flash = '', armed = false, active = false;

  function $(id) { return document.getElementById(id); }
  function save() { io.write(KS, JSON.stringify(st)); }
  function plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }
  function fmt(ms) {
    var s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    s %= 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function ctx() { return { data: DATA, now: Date.now(), rand: Math.random }; }

  function init(opts) {
    io = opts;
    hist = S.loadHist(io.read(KH));
    try {
      st = S.loadState(io.read(KS), DATA.v, 0);
      if (!st.cur[st.tier]) S.draw(st, DATA, st.tier, Math.random);
    } catch (e) {
      st = S.defaults(DATA.v);
      S.draw(st, DATA, st.tier, Math.random);
    }
    el.msg = $('k-msg'); el.tablero = $('tablero'); el.notas = $('k-notas'); el.undo = $('k-undo');
    el.hoy = $('k-hoy'); el.nueva = $('k-nueva'); el.body = document.body;
    el.tiers = document.querySelectorAll('.sudoku .niveles button');
    el.keys = $('teclado').children;
    var h = '';
    for (var b = 0; b < 9; b++) {
      h += '<div class="caja">';
      for (var m = 0; m < 9; m++) {
        var k = (((b / 3) | 0) * 3 + ((m / 3) | 0)) * 9 + (b % 3) * 3 + (m % 3);
        h += '<button type="button" class="c" data-action="k-cell" data-arg="' + k + '"></button>';
      }
      h += '</div>';
    }
    el.tablero.innerHTML = h;
    var bs = el.tablero.querySelectorAll('.c');
    for (var i = 0; i < 81; i++) { var c = bs[i]; cells[+c.getAttribute('data-arg')] = c; }
    save();
  }

  // Si algo guardado hace fallar el dibujo, se empieza de cero en vez de quedar trabado.
  function render() {
    try { paint(); } catch (e) {
      st = S.defaults(DATA.v);
      S.draw(st, DATA, st.tier, Math.random);
      if (active) S.resume(st, Date.now());
      save(); drawn = [];
      paint();
    }
  }

  function paint() {
    var t = st.tier, c = st.cur[t], sel = c.sel;
    var bad = S.conflicts(c.x), chk = {}, anyBad = false;
    if (c.chk) for (var q = 0; q < c.chk.length; q++) chk[c.chk[q]] = 1;
    var selD = sel >= 0 ? c.x[sel] : '0', count = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var peers = {};
    if (sel >= 0) for (var p = 0; p < 20; p++) peers[S.PEERS[sel][p]] = 1;

    for (var k = 0; k < 81; k++) {
      var d = c.x[k], given = c.g[k] !== '0', n = d === '0' ? c.n[k] : 0;
      count[+d]++;
      if (bad[k]) anyBad = true;
      var cls = 'c' + (given ? ' g' : '') + (k === sel ? ' sel' : peers[k] ? ' peer' : '') +
        (selD !== '0' && d === selD && k !== sel ? ' mismo' : '') + (bad[k] || chk[k] ? ' mal' : '') + (n ? ' tn' : '');
      var key = cls + '|' + d + '|' + n;
      if (drawn[k] === key) continue;
      drawn[k] = key;
      var cell = cells[k];
      cell.className = cls;
      var label = 'Fila ' + (S.ROW[k] + 1) + ', columna ' + (S.COL[k] + 1) + ': ';
      if (d !== '0') {
        cell.textContent = d;
        label += d + (given ? ', dado' : '');
      } else if (n) {
        var hh = '<span class="notas">', list = [];
        for (var x = 1; x <= 9; x++) { var on = n & (1 << x); hh += '<i>' + (on ? x : '') + '</i>'; if (on) list.push(x); }
        cell.innerHTML = hh + '</span>';
        label += 'notas ' + list.join(' ');
      } else {
        cell.textContent = '';
        label += 'vacía';
      }
      cell.setAttribute('aria-label', label);
    }

    for (var i = 0; i < 9; i++) {
      var key2 = el.keys[i];
      var full = count[i + 1] >= 9;
      if (key2.classList.contains('lleno') !== full) key2.classList.toggle('lleno', full);
    }
    for (var j = 0; j < el.tiers.length; j++) el.tiers[j].setAttribute('aria-pressed', String(j === t));
    el.notas.setAttribute('aria-pressed', String(st.notes));
    el.body.setAttribute('data-notas', st.notes ? '1' : '0');
    el.undo.disabled = c.done || !c.u.length;
    el.nueva.textContent = armed ? '¿Abandonar?' : 'Nueva';

    var msg;
    if (c.done) msg = 'Resuelto en ' + fmt(c.ms);
    else if (flash) msg = flash;
    else if (c.chk) msg = c.chk.length ? plural(c.chk.length, 'número no va', 'números no van') + ': marcados' : 'Todo bien hasta acá';
    else if (anyBad) msg = 'Hay un número repetido';
    else msg = DESC[t];
    el.msg.textContent = msg;

    var day = S.sumDays(hist, Date.now(), 1, -1);
    el.hoy.textContent = day.ok ? 'Hoy: ' + plural(day.ok, 'resuelto', 'resueltos') : 'Hoy: ninguno';
  }

  function click(action, arg) {
    var c = st.cur[st.tier];
    flash = '';
    if (action === 'new' && !armed && !c.done && S.touched(c)) {
      armed = true;
      flash = 'Tocá de nuevo para abandonarlo';
      render();
      return;
    }
    armed = false;
    if (action === 'num' && c.sel < 0 && !c.done) flash = 'Primero tocá una casilla';
    else if ((action === 'num' || action === 'erase') && c.sel >= 0 && c.g[c.sel] !== '0' && !c.done) flash = 'Esa casilla viene dada';
    else if (action === 'num' && st.notes && c.sel >= 0 && c.x[c.sel] !== '0' && !c.done) flash = 'Borrá el número para anotar';
    var wasDone = c.done;
    if (S.act(st, hist, action, arg, ctx())) {
      save();
      if (st.cur[st.tier].done && !wasDone && action !== 'tier' && action !== 'new') io.write(KH, JSON.stringify(hist));
      if (action === 'new') io.write(KH, JSON.stringify(hist));
    }
    render();
  }

  // Al entrar o salir del sudoku (o de la app) el reloj arranca o se detiene.
  function setActive(on) {
    if (on === active) return;
    active = on;
    if (on) S.resume(st, Date.now());
    else { S.pause(st, Date.now()); save(); armed = false; flash = ''; }
  }

  function mergeHist(inc) {
    if (!inc || typeof inc !== 'object') return;
    var clean = S.loadHist(JSON.stringify(inc));
    for (var day in clean) {
      var a = clean[day], b = hist[day] || [], out = [];
      for (var i = 0; i < 12; i++) out.push(Math.max(a[i], b[i] || 0));
      hist[day] = out;
    }
    io.write(KH, JSON.stringify(hist));
  }

  function statsHtml(now, names) {
    var h = '<h2>Sudoku, últimos 7 días</h2><table><thead><tr><th></th><th>Resueltos</th><th>Abandonados</th><th>Tiempo</th></tr></thead><tbody>';
    function row(label, s) {
      return '<tr><td>' + label + '</td><td>' + s.ok + '</td><td>' + s.ko + '</td><td>' + (s.ok ? fmt(s.ms / s.ok) : '—') + '</td></tr>';
    }
    for (var t = 0; t < 4; t++) h += row(names[t], S.sumDays(hist, now, 7, t));
    h += '</tbody><tfoot>' + row('Total', S.sumDays(hist, now, 7, -1)) + '</tfoot></table>';
    var m = S.sumDays(hist, now, 30, -1);
    h += '<p class="nota">Últimos 30 días: ' + plural(m.ok, 'resuelto', 'resueltos') + ', ' + plural(m.ko, 'abandonado', 'abandonados') +
      '. Tiempo = promedio con la app a la vista; si pasan más de 10 minutos sin tocar nada, cuenta 10.</p>';
    return h;
  }

  globalThis.SUI = {
    init: init, render: render, click: click, setActive: setActive, statsHtml: statsHtml,
    mergeHist: mergeHist, hist: function () { return hist; }, version: function () { return DATA.v; }
  };
})();
