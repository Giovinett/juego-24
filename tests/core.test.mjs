import test from 'node:test';
import assert from 'node:assert/strict';
import { J, DATA } from './helpers/load.mjs';

const ctxAt = (now, seed = 1) => ({ data: DATA, now, rand: J.mulberry32(seed), cache: {} });
const fresh = () => { const s = J.defaults(DATA.v); J.draw(s, DATA, s.tier, 0, J.mulberry32(9), {}); return s; };

test('la permutación es completa y reproducible', () => {
  const p = J.permutation(100, 42), q = J.permutation(100, 42);
  assert.deepEqual([...p].sort((a, b) => a - b), Array.from({ length: 100 }, (_, i) => i));
  assert.deepEqual(p, q);
});

test('un mazo entero no repite, y al barajar de nuevo no repite la última', () => {
  const s = J.defaults(DATA.v), cache = {}, rnd = J.mulberry32(3);
  const n = DATA.t[3].split(' ').length, seen = new Set();
  let last;
  for (let i = 0; i < n; i++) { last = J.draw(s, DATA, 3, 0, rnd, cache).rec; seen.add(last); }
  assert.equal(seen.size, n);
  for (let k = 0; k < 20; k++) {               // varios rebarajes
    const next = J.draw(s, DATA, 3, 0, rnd, cache).rec;
    if (s.decks[3].pos === 1) assert.notEqual(next, last);
    for (let i = 1; i < n; i++) last = J.draw(s, DATA, 3, 0, rnd, cache).rec;
  }
});

test('ver solución, contar y pasar a la siguiente', () => {
  const s = fresh(), h = {}, t = s.tier, first = s.cur[t].rec;
  assert.equal(J.act(s, h, 'had', undefined, ctxAt(1000)), false, 'sin revelar no se puede "La tenía"');
  assert.ok(J.act(s, h, 'reveal', undefined, ctxAt(5000)));
  assert.equal(J.act(s, h, 'solved', undefined, ctxAt(6000)), false, 'revelada no se cuenta como resuelta');
  assert.ok(J.act(s, h, 'missed', undefined, ctxAt(9000)));
  const row = h[J.dayKey(9000)];
  assert.equal(row[t * 4 + 1], 1);
  assert.equal(row[t * 4 + 2], 5000, 'el tiempo corta al revelar');
  assert.notEqual(s.cur[t].rec, first);
  assert.equal(s.cur[t].revealed, false);
});

test('resuelta sin revelar cuenta, y deshacer la revierte entera', () => {
  const s = fresh(), h = {}, t = s.tier, before = JSON.stringify(s.cur[t]);
  J.act(s, h, 'solved', undefined, ctxAt(30000));
  assert.equal(h[J.dayKey(30000)][t * 4], 1);
  assert.ok(J.act(s, h, 'undo', undefined, ctxAt(31000)));
  assert.equal(h[J.dayKey(30000)][t * 4], 0);
  assert.equal(h[J.dayKey(30000)][t * 4 + 3], 0);
  assert.equal(JSON.stringify(s.cur[t]), before);
  assert.equal(J.act(s, h, 'undo', undefined, ctxAt(32000)), false, 'deshacer solo una vez');
});

test('tiempos de más de 15 minutos no cuentan para el promedio', () => {
  const s = fresh(), h = {}, t = s.tier;
  J.act(s, h, 'solved', undefined, ctxAt(J.TIME_CAP + 1));
  const row = h[J.dayKey(J.TIME_CAP + 1)];
  assert.equal(row[t * 4], 1);
  assert.equal(row[t * 4 + 3], 0);
});

test('cambiar de nivel no cuenta y conserva la combinación de cada nivel', () => {
  const s = fresh(), h = {}, t0 = s.tier, rec0 = s.cur[t0].rec;
  J.act(s, h, 'tier', 3, ctxAt(1));
  const rec3 = s.cur[3].rec;
  J.act(s, h, 'tier', t0, ctxAt(2));
  J.act(s, h, 'tier', 3, ctxAt(3));
  assert.equal(s.cur[t0].rec, rec0);
  assert.equal(s.cur[3].rec, rec3);
  assert.deepEqual(h, {});
});

test('otra solución rota entre las disponibles', () => {
  const s = fresh(), h = {}, t = s.tier;
  const n = J.parseRecord(s.cur[t].rec).sols.length;
  J.act(s, h, 'reveal', undefined, ctxAt(1));
  for (let i = 1; i <= n; i++) { J.act(s, h, 'alt', undefined, ctxAt(1)); assert.equal(s.cur[t].alt, i % n); }
});

test('estado roto o de otra versión de datos', () => {
  assert.equal(J.loadState('{no es json', DATA.v).tier, 1);
  assert.deepEqual(J.loadHist('[1,2]'), {});
  const s = fresh(); s.decks[1].pos = 5; s.dataV = 'viejo';
  const r = J.loadState(JSON.stringify(s), DATA.v);
  assert.equal(r.decks[1].pos, -1, 'mazos de cero');
  assert.equal(r.cur[1].rec, s.cur[1].rec, 'la combinación en curso sigue');
});

test('dayKey usa la hora local', () => {
  const d = new Date(2026, 0, 5, 23, 59);
  assert.equal(J.dayKey(d.getTime()), '2026-01-05');
});

test('formato de las soluciones', () => {
  assert.equal(J.toInfix('5515/-*'), '5 \u00d7 (5 \u2212 1 \u00f7 5)');
  assert.equal(J.toInfix('8383/-/'), '8 \u00f7 (3 \u2212 8 \u00f7 3)');
  assert.equal(J.toInfix('aa*4-4/'), '(10 \u00d7 10 \u2212 4) \u00f7 4');
});

test('estado guardado dañado: se descarta solo lo roto y la app sigue', () => {
  const s = fresh();
  const bad = JSON.parse(JSON.stringify(s));
  bad.cur[0] = { rec: '', ord: [1, 2, 3, 4] };
  bad.cur[2] = { rec: s.cur[1].rec, ord: [99, 1, 2, 3], alt: NaN };
  bad.decks[3] = null;
  bad.last = { tier: 9 };
  const r = J.loadState(JSON.stringify(bad), DATA.v);
  assert.equal(r.cur[0], null); assert.equal(r.cur[2], null);
  assert.deepEqual(r.decks[3], { seed: 0, pos: -1 });
  assert.equal(r.last, null);
  assert.equal(r.cur[1].rec, s.cur[1].rec, 'lo sano se conserva');
  // se puede jugar en todos los niveles
  const h = {};
  for (let t = 0; t < 4; t++) { if (!r.cur[t]) J.draw(r, DATA, t, 0, J.mulberry32(t), {}); r.tier = t; assert.ok(J.act(r, h, 'solved', undefined, ctxAt(1000))); }
});

test('historial dañado: filas raras se descartan y no rompen el conteo', () => {
  const h = J.loadHist(JSON.stringify({ '2026-12-22': 'x', '2026-12-21': [1, 'a', -3, null], 'basura': [1] }));
  assert.equal(h['2026-12-22'], undefined);
  assert.equal(h.basura, undefined);
  assert.deepEqual(h['2026-12-21'].slice(0, 4), [1, 0, 0, 0]);
  assert.equal(h['2026-12-21'].length, 16);
});

test('tocar el nivel que ya está elegido no hace nada (ni borra Deshacer)', () => {
  const s = fresh(), h = {};
  J.act(s, h, 'solved', undefined, ctxAt(1000));
  assert.equal(J.act(s, h, 'tier', s.tier, ctxAt(1001)), false);
  assert.ok(s.last);
});

test('calculadora: fracciones exactas, pasos atrás y reinicio', () => {
  const s = fresh(), h = {}, cur = s.cur[s.tier];
  cur.ord = [3, 3, 8, 8];
  const c = ctxAt(1000);
  assert.ok(J.act(s, h, 'calc', [2, '/', 0], c));        // 8 ÷ 3 → lugar 0
  assert.ok(J.act(s, h, 'calc', [1, '-', 0], c));        // 3 − 8/3 = 1/3
  assert.equal(J.fracText(J.calcCards(cur.ord, cur.calc)[0]), '1/3');
  assert.ok(J.act(s, h, 'calc', [3, '/', 0], c));        // 8 ÷ 1/3 = 24
  const cards = J.calcCards(cur.ord, cur.calc);
  assert.deepEqual(cards.filter(Boolean).map((k) => [k.n, k.d]), [[24, 1]]);
  assert.equal(J.treeToInfix(cards[0].t, true), '8/(3-8/3)');
  assert.equal(J.act(s, h, 'calc', [0, '+', 0], c), false, 'no hay cuarto paso');
  assert.ok(J.act(s, h, 'calcBack', undefined, c));
  assert.equal(cur.calc.length, 2);
  assert.ok(J.act(s, h, 'calcReset', undefined, c));
  assert.deepEqual(cur.calc, []);
  assert.equal(J.act(s, h, 'calcBack', undefined, c), false);
});

test('calculadora: rechaza dividir por 0, cartas usadas y pasos con la solución a la vista', () => {
  const s = fresh(), h = {}, cur = s.cur[s.tier], c = ctxAt(1000);
  cur.ord = [4, 4, 6, 1];
  assert.ok(J.act(s, h, 'calc', [0, '-', 1], c));        // 4 − 4 = 0 en el lugar 1
  assert.equal(J.act(s, h, 'calc', [2, '/', 1], c), false, 'dividir por 0');
  assert.equal(J.act(s, h, 'calc', [0, '+', 2], c), false, 'la carta 0 ya se usó');
  assert.equal(J.fracText(J.calcCards([1, 2, 3, 4], [[0, '-', 1]])[1]), '\u22121');
  J.act(s, h, 'reveal', undefined, c);
  assert.equal(J.act(s, h, 'calc', [2, '+', 3], c), false);
});

test('una cuenta guardada rota se descarta sin perder la combinación', () => {
  const s = fresh(), t = s.tier, rec = s.cur[t].rec;
  for (const bad of [[[0, '/', 0]], [[0, '^', 1]], 'x', [[0, '+', 1], [0, '+', 2]], [[1, '-', 1]]]) {
    s.cur[t].calc = bad;
    const back = J.loadState(JSON.stringify(s), DATA.v);
    assert.equal(back.cur[t].rec, rec);
    assert.deepEqual(back.cur[t].calc, []);
  }
  s.cur[t].calc = [[0, '+', 1]];
  assert.deepEqual(J.loadState(JSON.stringify(s), DATA.v).cur[t].calc, [[0, '+', 1]]);
});
