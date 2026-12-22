/* DOM y almacenamiento. Nada corre mientras no tocás la pantalla:
   sin temporizadores, sin animaciones, un solo listener de clic. */
(function () {
  'use strict';
  var J = globalThis.J24, DATA = globalThis.J24_DATA, SUI = globalThis.SUI;
  var KS = 'j24s', KH = 'j24h', KG = 'j24g';
  var NAMES = ['Fácil', 'Media', 'Difícil', 'Experto'];
  var DESC = [
    'Tres o más formas simples',
    'Dos formas simples, o una directa',
    'Un solo camino largo, o hay que dividir',
    'Fracciones o divisiones de resultados'
  ];
  var cache = {};

  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin espacio: se sigue jugando */ } }

  var hist = J.loadHist(read(KH));
  var state;
  try {
    state = J.loadState(read(KS), DATA.v);
    if (!state.cur[state.tier]) J.draw(state, DATA, state.tier, Date.now(), Math.random, cache);
  } catch (e) {                               // nunca quedar trabada: estado nuevo, historial intacto
    state = J.defaults(DATA.v);
    J.draw(state, DATA, state.tier, Date.now(), Math.random, cache);
  }
  SUI.init({ read: read, write: write });
  var game = read(KG) === 'sdk' ? 'sdk' : '24';
  function ctx() { return { data: DATA, now: Date.now(), rand: Math.random, cache: cache }; }

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    body: document.body, cifras: $('cifras'), cartas: $('cifras').children,
    ops: $('ops').children, pasos: $('pasos'),
    desc: $('desc'), sol: $('sol'), otra: $('otra'), hoy: $('hoy'), deshacer: $('deshacer'),
    tiers: document.querySelectorAll('.juego .niveles button'),
    panel: $('panel'), app: $('app'), cuerpo: $('panel-cuerpo'),
    games: document.querySelectorAll('.juegos button'),
    respaldo: $('respaldo'), msg: $('respaldo-msg'), version: $('version'),
    titulo: $('panel-titulo'), manual: $('manual'), manualTitulo: $('manual-titulo')
  };

  function setGame(g) {
    game = g;
    el.body.setAttribute('data-game', g);
    for (var i = 0; i < el.games.length; i++) el.games[i].setAttribute('aria-pressed', String(el.games[i].getAttribute('data-arg') === g));
    SUI.setActive(g === 'sdk' && document.visibilityState !== 'hidden');
    if (g === 'sdk') SUI.render(); else render();
  }

  function plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }
  function fmtTime(ms) {
    if (!(ms > 0)) return '—';
    var s = Math.round(ms / 1000);
    return s < 60 ? s + ' s' : Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  }

  /* Calculadora: carta elegida y operación pendiente (no se guardan). */
  var selCard = -1, selOp = '', flash = '';
  var SAY = { '+': '+', '-': '\u2212', '*': '\u00d7', '/': '\u00f7' };

  function calcClick(what, arg) {
    var cur = state.cur[state.tier];
    if (cur.revealed) return;
    flash = '';
    if (what === 'card') {
      var cards = J.calcCards(cur.ord, cur.calc);
      if (!cards[arg]) return;
      if (selCard === arg) { selCard = -1; selOp = ''; }
      else if (selCard < 0 || !selOp) selCard = arg;
      else if (J.act(state, hist, 'calc', [selCard, selOp, arg], ctx())) {
        write(KS, JSON.stringify(state));
        selCard = cur.calc.length === 3 ? -1 : arg; selOp = '';
      } else flash = 'No se puede dividir por 0';
    } else if (what === 'op') {
      if (selCard < 0) flash = 'Primero tocá un número';
      else selOp = selOp === arg ? '' : arg;
    } else if (J.act(state, hist, what === 'back' ? 'calcBack' : 'calcReset', undefined, ctx())) {
      write(KS, JSON.stringify(state));
      selCard = -1; selOp = '';
    }
    render();
  }

  function render() {
    var t = state.tier, cur = state.cur[t], rec = J.parseRecord(cur.rec);
    var steps = cur.revealed ? [] : cur.calc, cards = J.calcCards(cur.ord, steps), left = 0, last = null;
    if (!cards[selCard]) { selCard = -1; selOp = ''; }
    for (var i = 0; i < 4; i++) {
      var c = cards[i], b = el.cartas[i];
      b.hidden = !c;
      if (!c) continue;
      left++; last = c;
      var txt = J.fracText(c), expr = c.t.op ? J.treeToInfix(c.t, false) : '';
      b.firstChild.textContent = txt;
      b.lastChild.textContent = expr;
      b.setAttribute('data-len', txt.length > 4 ? 'l' : txt.length > 2 ? 'm' : 's');
      b.setAttribute('aria-pressed', String(i === selCard));
      b.setAttribute('aria-label', txt.replace('/', ' sobre ') + (expr ? ', de ' + expr : ''));
      b.disabled = cur.revealed;
    }
    for (var o = 0; o < 4; o++) el.ops[o].setAttribute('aria-pressed', String(el.ops[o].getAttribute('data-arg') === selOp));
    el.pasos.hidden = cur.revealed || !steps.length;
    el.cifras.setAttribute('aria-label', 'Números: ' + cur.ord.join(', '));
    for (var k = 0; k < el.tiers.length; k++) el.tiers[k].setAttribute('aria-pressed', String(k === t));
    el.desc.textContent = DESC[t];
    el.body.setAttribute('data-state', cur.revealed ? 'shown' : 'play');
    if (cur.revealed) {
      el.body.setAttribute('data-calc', '');
      el.sol.textContent = J.toInfix(rec.sols[cur.alt]) + ' = 24';
      el.otra.textContent = rec.sols.length > 1 ? 'Otra solución (' + (cur.alt + 1) + ' de ' + rec.sols.length + ')' : '';
    } else {
      var is24 = left === 1 && last.n === 24 && last.d === 1;
      el.sol.textContent = flash || (left === 1 ? (is24 ? '¡24! Tocá Resuelta' : 'Da ' + J.fracText(last) + ', no 24')
        : selCard >= 0 && selOp ? J.fracText(cards[selCard]) + ' ' + SAY[selOp] + ' …' : '');
      el.body.setAttribute('data-calc', left === 1 ? (is24 ? 'ok' : 'mal') : '');
      el.otra.textContent = '';
    }
    var d = J.sumDays(hist, Date.now(), 1, -1);
    el.hoy.textContent = (d.ok || d.ko)
      ? 'Hoy: ' + plural(d.ok, 'resuelta', 'resueltas') + ', ' + plural(d.ko, 'rendida', 'rendidas')
      : 'Hoy: ninguna todavía';
    el.deshacer.hidden = !state.last || state.last.day !== J.dayKey(Date.now());
  }

  function row(label, s) {
    var tot = s.ok + s.ko;
    return '<tr><td>' + label + '</td><td>' + s.ok + '</td><td>' + s.ko + '</td><td>' +
      (tot ? Math.round(100 * s.ok / tot) + ' %' : '—') + '</td><td>' + fmtTime(s.n ? s.ms / s.n : 0) + '</td></tr>';
  }
  var HEAD = '<thead><tr><th></th><th>Resueltas</th><th>Rendidas</th><th>Acierto</th><th>Tiempo</th></tr></thead>';

  function renderStats() {
    var now = Date.now(), h = '';
    h += '<h2>24, últimos 7 días</h2><table>' + HEAD + '<tbody>';
    for (var t = 0; t < 4; t++) h += row(NAMES[t], J.sumDays(hist, now, 7, t));
    h += '</tbody><tfoot>' + row('Total', J.sumDays(hist, now, 7, -1)) + '</tfoot></table>';
    h += '<h2>Día por día</h2><table>' + HEAD + '<tbody>';
    var any = false;
    for (var i = 0; i < 14; i++) {
      var d = new Date(now); d.setDate(d.getDate() - i);
      var s = J.sumDays(hist, d.getTime(), 1, -1);
      if (!s.ok && !s.ko) continue;
      any = true;
      h += row(i === 0 ? 'Hoy' : i === 1 ? 'Ayer' : d.getDate() + '/' + (d.getMonth() + 1), s);
    }
    h += '</tbody></table>';
    if (!any) h += '<p class="nota">Todavía no hay partidas en los últimos 14 días.</p>';
    var m = J.sumDays(hist, now, 30, -1);
    h += '<p class="nota">Últimos 30 días: ' + plural(m.ok, 'resuelta', 'resueltas') + ', ' + plural(m.ko, 'rendida', 'rendidas') +
      '. Tiempo = promedio desde que aparecen los números hasta que tocás un botón, con la pantalla apagada incluida.</p>';
    h += SUI.statsHtml(now, NAMES);
    el.cuerpo.innerHTML = h;
    el.version.textContent = 'Versión de los datos: 24 ' + DATA.v + ', sudoku ' + SUI.version();
  }

  function mergeHist(inc) {
    for (var day in inc) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Array.isArray(inc[day])) continue;
      var a = inc[day], b = hist[day] || [];
      var out = [];
      for (var i = 0; i < 16; i++) out.push(Math.max(+a[i] || 0, +b[i] || 0));
      hist[day] = out;
    }
  }

  var lastTap = -1e9;
  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest('button[data-action]');
    if (!btn) return;
    var action = btn.getAttribute('data-action');

    if (action.slice(0, 2) === 'c-') { calcClick(action.slice(2), btn.getAttribute('data-arg') === null ? undefined : (action === 'c-op' ? btn.getAttribute('data-arg') : +btn.getAttribute('data-arg'))); return; }
    if (action.slice(0, 2) === 'k-') { SUI.click(action.slice(2), btn.hasAttribute('data-arg') ? +btn.getAttribute('data-arg') : undefined); return; }
    if (action === 'game') {
      var g = btn.getAttribute('data-arg');
      if (g !== game) { setGame(g); write(KG, g); }
      return;
    }
    if (action === 'stats') {
      SUI.setActive(false);
      renderStats(); el.panel.hidden = false; el.app.hidden = true;
      el.titulo.focus(); return;
    }
    if (action === 'manual') {
      SUI.setActive(false);
      el.manual.hidden = false; el.app.hidden = true;
      if (game === 'sdk') el.manual.scrollTop = 0;
      else document.getElementById('m-24').scrollIntoView();
      el.manualTitulo.focus({ preventScroll: true }); return;
    }
    if (action === 'close') {
      var deManual = !el.manual.hidden;
      el.panel.hidden = true; el.manual.hidden = true; el.app.hidden = false; el.msg.textContent = '';
      SUI.setActive(game === 'sdk' && document.visibilityState !== 'hidden');
      (deManual ? document.querySelector('.manual-btn')
        : document.querySelector((game === 'sdk' ? '.sudoku' : '.juego') + ' [data-action="stats"]')).focus();
      return;
    }
    if (action === 'export') {
      el.respaldo.value = JSON.stringify({ j24: 1, hist: hist, sdk: SUI.hist() });
      el.respaldo.select();
      if (navigator.clipboard) {
        navigator.clipboard.writeText(el.respaldo.value).then(
          function () { el.msg.textContent = 'Copiado. Pegalo en Notas para guardarlo.'; },
          function () { el.msg.textContent = 'Seleccioná el texto y copialo a mano.'; });
      } else el.msg.textContent = 'Seleccioná el texto y copialo a mano.';
      return;
    }
    if (action === 'import') {
      var obj;
      try { obj = JSON.parse(el.respaldo.value); } catch (e) { obj = null; }
      if (!obj || obj.j24 !== 1 || typeof obj.hist !== 'object') {
        el.msg.textContent = 'Ese texto no es una copia de este juego. Pegá el texto completo que copiaste.';
        return;
      }
      mergeHist(obj.hist); write(KH, JSON.stringify(hist));
      SUI.mergeHist(obj.sdk);
      el.msg.textContent = 'Datos restaurados.';
      renderStats(); render(); SUI.render();
      return;
    }

    // Evita contar dos veces por un doble toque.
    if (ev.timeStamp - lastTap < 400) return;
    lastTap = ev.timeStamp;
    var arg = btn.hasAttribute('data-arg') ? +btn.getAttribute('data-arg') : undefined;
    if (!J.act(state, hist, action, arg, ctx())) return;
    selCard = -1; selOp = ''; flash = '';
    write(KS, JSON.stringify(state));
    if (action === 'solved' || action === 'had' || action === 'missed' || action === 'undo') write(KH, JSON.stringify(hist));
    render();
  });

  // Solo se dispara al salir o volver a la app (no corre mientras está quieta):
  // detiene o arranca el reloj del sudoku y actualiza "Hoy" si pasó la medianoche.
  document.addEventListener('visibilitychange', function () {
    var vis = document.visibilityState === 'visible';
    SUI.setActive(vis && game === 'sdk' && !el.app.hidden);
    if (vis && !el.app.hidden) { render(); SUI.render(); }
  });
  // iOS solo muestra :active si hay un listener de toque; vacío y pasivo, no hace nada más.
  document.addEventListener('touchstart', function () {}, { passive: true });

  write(KS, JSON.stringify(state));
  setGame(game);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(function () {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
})();
