import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { SDK, SDK_DATA } from './helpers/load.mjs';
import { countSolutions, validFull } from './helpers/sudoku-ref.mjs';
import { grade, TECH } from '../scripts/grade.mjs';

const bank = SDK_DATA.t.map((s) => s.match(/.{81}/g));
const givens = (p) => p.replace(/0/g, '').length;

test('80 puzzles por nivel, bien formados y sin repetir', () => {
  assert.equal(bank.length, 4);
  const all = new Set();
  bank.forEach((list) => {
    assert.equal(list.length, 80);
    for (const p of list) { assert.match(p, /^[0-9]{81}$/); assert.ok(!all.has(p)); all.add(p); }
  });
  assert.equal(SDK_DATA.t.join('').length, 4 * 80 * 81);
});

test('cada puzzle tiene una sola solución (resolvedor de referencia) y la app la encuentra', () => {
  for (const list of bank) for (const p of list) {
    const r = countSolutions(p);
    assert.equal(r.n, 1, p);
    assert.ok(validFull(r.first));
    assert.equal(SDK.solve(p), r.first);
    assert.equal(SDK.solveCount(p, 2), 1);
  }
});

const MAX_GIVENS = [81, 29, 25, 25], MIN_STEPS = [1, 2, 2, 2];
const symmetric = (p) => [...p].every((c, i) => (c === '0') === (p[80 - i] === '0'));

test('el nivel coincide con la técnica más difícil, y la exige al menos dos veces (salvo Fácil)', () => {
  bank.forEach((list, t) => list.forEach((p) => {
    const g = grade(p, SDK.solve(p));
    assert.ok(g.solved, p);
    assert.equal(g.tier, t, `${p} es nivel ${g.tier}, no ${t}`);
    const steps = Object.entries(g.used).reduce((s, [k, c]) => s + (TECH[k] === t ? c : 0), 0);
    assert.ok(steps >= MIN_STEPS[t], `${p}: ${steps} pasos de nivel ${t}`);
  }));
});

test('pistas por nivel: Fácil ≥ 36, Media ≤ 29, Difícil y Experto ≤ 25', () => {
  for (const p of bank[0]) assert.ok(givens(p) >= 36, p);
  bank.forEach((list, t) => list.forEach((p) => assert.ok(givens(p) <= MAX_GIVENS[t], `${p}: ${givens(p)} pistas`)));
});

test('Fácil y Media con simetría de giro; Difícil y Experto sin ella', () => {
  bank.forEach((list, t) => list.forEach((p) => assert.equal(symmetric(p), t < 2, p)));
});

test('el generador es determinista: docs/sudoku-data.js está al día', () => {
  execFileSync('node', ['scripts/sudoku.mjs', '--check'], { stdio: 'pipe' });
});

test('transformar cambia la cara pero no la unicidad, las pistas ni el nivel', () => {
  const rand = SDK.mulberry32(7);
  bank.forEach((list, t) => list.slice(0, 12).forEach((p) => {
    const q = SDK.transform(p, rand);
    assert.notEqual(q, p);
    assert.equal(givens(q), givens(p));
    const r = countSolutions(q);
    assert.equal(r.n, 1);
    assert.equal(grade(q, r.first).tier, t);
    assert.equal(symmetric(q), symmetric(p), 'la transformación no crea ni rompe la simetría');
  }));
});

test('conflictos: fila, columna y caja', () => {
  const z = '0'.repeat(81), put = (s, i, d) => s.slice(0, i) + d + s.slice(i + 1);
  let x = put(put(z, 0, 5), 8, 5);
  assert.deepEqual(SDK.conflicts(x).flatMap((b, i) => b ? [i] : []), [0, 8]);
  x = put(put(z, 0, 5), 72, 5);
  assert.deepEqual(SDK.conflicts(x).flatMap((b, i) => b ? [i] : []), [0, 72]);
  x = put(put(z, 0, 5), 20, 5);
  assert.deepEqual(SDK.conflicts(x).flatMap((b, i) => b ? [i] : []), [0, 20]);
  x = put(put(z, 0, 5), 40, 5);
  assert.equal(SDK.conflicts(x).some(Boolean), false);
});

// ---------- reductor ----------
const fixed = { v: 'x', t: SDK_DATA.t.map((s) => s.slice(0, 81 * 3)) };
function fresh(tier = 1) {
  const st = SDK.defaults('x'); st.tier = tier;
  SDK.draw(st, fixed, tier, SDK.mulberry32(3));
  return { st, hist: {}, c: () => st.cur[st.tier] };
}
const ctx = (now = 1e12) => ({ data: fixed, now, rand: SDK.mulberry32(9) });
const empty = (c) => [...c.g].flatMap((d, i) => d === '0' ? [i] : []);

test('colocar, alternar, borrar y respetar las pistas', () => {
  const { st, hist, c } = fresh();
  const [a] = empty(c()), given = c().g.indexOf(c().g.match(/[1-9]/)[0]);
  assert.equal(SDK.act(st, hist, 'num', 5, ctx()), false, 'sin casilla elegida no hace nada');
  SDK.act(st, hist, 'cell', a, ctx());
  assert.equal(c().sel, a);
  SDK.act(st, hist, 'num', 5, ctx());
  assert.equal(c().x[a], '5');
  SDK.act(st, hist, 'num', 5, ctx());
  assert.equal(c().x[a], '0', 'el mismo número lo saca');
  SDK.act(st, hist, 'num', 3, ctx()); SDK.act(st, hist, 'erase', undefined, ctx());
  assert.equal(c().x[a], '0');
  SDK.act(st, hist, 'cell', given, ctx());
  assert.equal(SDK.act(st, hist, 'num', 1, ctx()), false, 'una pista no se cambia');
  assert.equal(SDK.act(st, hist, 'cell', given, ctx()), false, 'tocar la misma casilla la deja elegida');
  assert.equal(c().sel, given);
});

test('notas: se alternan y se borran solas en las vecinas al colocar', () => {
  const { st, hist, c } = fresh();
  const e = empty(c()), a = e[0], b = e.find((k) => k !== a && SDK.PEERS[a].includes(k)), far = e.find((k) => k !== a && !SDK.PEERS[a].includes(k));
  SDK.act(st, hist, 'notes', undefined, ctx());
  for (const k of [b, far]) { SDK.act(st, hist, 'cell', k, ctx()); SDK.act(st, hist, 'num', 4, ctx()); SDK.act(st, hist, 'num', 6, ctx()); }
  assert.equal(c().n[b], (1 << 4) | (1 << 6));
  SDK.act(st, hist, 'num', 6, ctx());
  assert.equal(c().n[far], 1 << 4, 'segunda vez saca la nota');
  SDK.act(st, hist, 'notes', undefined, ctx());
  SDK.act(st, hist, 'cell', a, ctx()); SDK.act(st, hist, 'num', 4, ctx());
  assert.equal(c().n[b], 1 << 6, 'la vecina pierde el 4');
  assert.equal(c().n[far], 1 << 4, 'la lejana lo conserva');
  SDK.act(st, hist, 'undo', undefined, ctx());
  assert.equal(c().x[a], '0'); assert.equal(c().n[b], (1 << 4) | (1 << 6), 'deshacer devuelve las notas');
  assert.equal(c().sel, a);
});

test('deshacer vuelve atrás jugada por jugada', () => {
  const { st, hist, c } = fresh();
  const start = c().x, [a, b] = empty(c());
  SDK.act(st, hist, 'cell', a, ctx()); SDK.act(st, hist, 'num', 1, ctx());
  SDK.act(st, hist, 'cell', b, ctx()); SDK.act(st, hist, 'num', 2, ctx());
  SDK.act(st, hist, 'undo', undefined, ctx()); assert.equal(c().x[b], '0'); assert.equal(c().x[a], '1');
  SDK.act(st, hist, 'undo', undefined, ctx()); assert.equal(c().x, start);
  assert.equal(SDK.act(st, hist, 'undo', undefined, ctx()), false);
});

test('Revisar marca solo los números equivocados', () => {
  const { st, hist, c } = fresh();
  const sol = SDK.solve(c().g), [a, b] = empty(c());
  SDK.act(st, hist, 'cell', a, ctx()); SDK.act(st, hist, 'num', +sol[a], ctx());
  SDK.act(st, hist, 'cell', b, ctx()); SDK.act(st, hist, 'num', (+sol[b]) % 9 + 1, ctx());
  SDK.act(st, hist, 'check', undefined, ctx());
  assert.deepEqual(c().chk, [b]);
  SDK.act(st, hist, 'erase', undefined, ctx());
  assert.equal(c().chk, null, 'cualquier cambio borra las marcas');
});

test('completar: cuenta el resuelto con su tiempo y bloquea cambios', () => {
  const { st, hist, c } = fresh(2);
  const sol = SDK.solve(c().g);
  let now = 1e12;
  SDK.resume(st, now);
  for (const k of empty(c())) {
    now += 5000;
    SDK.act(st, hist, 'cell', k, ctx(now)); SDK.act(st, hist, 'num', +sol[k], ctx(now));
  }
  assert.ok(c().done);
  const row = hist[SDK.dayKey(now)];
  assert.equal(row[2 * 3], 1);
  assert.equal(row[2 * 3 + 1], c().ms);
  assert.equal(c().ms, 5000 * empty(c()).length);
  assert.equal(SDK.act(st, hist, 'undo', undefined, ctx(now)), false);
  SDK.act(st, hist, 'new', undefined, ctx(now));
  assert.equal(row[2 * 3 + 2], 0, 'uno terminado no cuenta como abandonado');
});

test('reloj: se detiene en pausa y un hueco largo cuenta como 10 min', () => {
  const { st, hist, c } = fresh();
  const [a] = empty(c());
  SDK.resume(st, 1000);
  SDK.act(st, hist, 'cell', a, ctx(61000));
  assert.equal(c().ms, 60000);
  SDK.pause(st, 121000);
  SDK.act(st, hist, 'cell', a, ctx(9e9));
  assert.equal(c().ms, 120000, 'en pausa no suma');
  SDK.resume(st, 1e6);
  SDK.act(st, hist, 'cell', a, ctx(1e6 + 3600000));
  assert.equal(c().ms, 120000 + SDK.GAP_CAP);
});

test('abandonar cuenta solo si habías jugado algo (números o notas)', () => {
  const { st, hist, c } = fresh();
  SDK.act(st, hist, 'new', undefined, ctx());
  assert.equal(hist[SDK.dayKey(1e12)], undefined);
  SDK.act(st, hist, 'notes', undefined, ctx());
  SDK.act(st, hist, 'cell', empty(c())[0], ctx()); SDK.act(st, hist, 'num', 2, ctx());
  assert.ok(SDK.touched(c()));
  SDK.act(st, hist, 'new', undefined, ctx());
  assert.equal(hist[SDK.dayKey(1e12)][1 * 3 + 2], 1, 'solo notas también cuenta');
  SDK.act(st, hist, 'notes', undefined, ctx());
  SDK.act(st, hist, 'cell', empty(c())[0], ctx()); SDK.act(st, hist, 'num', 1, ctx());
  SDK.act(st, hist, 'new', undefined, ctx());
  assert.equal(hist[SDK.dayKey(1e12)][1 * 3 + 2], 2);
});

test('niveles: cada uno guarda su puzzle; tocar el actual no hace nada', () => {
  const { st, hist, c } = fresh();
  const g1 = c().g;
  assert.equal(SDK.act(st, hist, 'tier', 1, ctx()), false);
  SDK.act(st, hist, 'tier', 3, ctx());
  assert.notEqual(c().g, g1);
  SDK.act(st, hist, 'tier', 1, ctx());
  assert.equal(c().g, g1);
});

test('el mazo no repite hasta agotar el nivel', () => {
  const st = SDK.defaults('x'), rand = SDK.mulberry32(5);
  const data = { t: [SDK_DATA.t[0]] };
  const order = SDK.permutation(4242, 80);
  assert.equal(new Set(order).size, 80);
  st.decks[0] = { seed: 4242, pos: 0 };
  for (let i = 0; i < 80; i++) SDK.draw(st, data, 0, rand);
  assert.equal(st.decks[0].pos, 80);
  assert.equal(st.decks[0].seed, 4242, 'mismo mazo durante las 80');
  SDK.draw(st, data, 0, rand);
  assert.equal(st.decks[0].pos, 1, 'recién al agotarse baraja de nuevo');
});

test('deshacer guarda hasta 200 jugadas', () => {
  const { st, hist, c } = fresh();
  const [a] = empty(c());
  SDK.act(st, hist, 'cell', a, ctx());
  for (let i = 0; i < 250; i++) SDK.act(st, hist, 'num', (i % 9) + 1, ctx());
  assert.equal(c().u.length, SDK.UNDO_MAX);
});

test('estado guardado roto: se descarta lo roto, nunca traba', () => {
  const arr = (ch) => [ch.repeat(81)];
  for (const raw of [null, '', '{', '[]', '{"tier":9}', '{"cur":[{"g":"1"}]}',
    JSON.stringify({ cur: [{ g: arr('0'), x: arr('0'), n: Array(81).fill(0), ms: 0, sel: -1, done: false }] }), JSON.stringify({ cur: [{ g: '0'.repeat(81), x: '1'.repeat(81), n: [], ms: 0, sel: 0, done: false }] })]) {
    const st = SDK.loadState(raw, 'x', 5);
    assert.equal(st.tier, 1); assert.deepEqual(st.cur, [null, null, null, null]); assert.equal(st.since, 5);
  }
  const { st } = fresh();
  st.cur[1].u = [[1, 2], [0, 0, 0], 'x'];
  st.decks[1] = { seed: 3, pos: 1 };
  const back = SDK.loadState(JSON.stringify(st), 'x', 0);
  assert.deepEqual(back.cur[1].u, [[0, 0, 0]]);
  assert.deepEqual(back.decks[1], { seed: 3, pos: 1 });
  assert.equal(SDK.loadState(JSON.stringify(st), 'otra', 0).decks[1], null, 'datos nuevos: mazos nuevos, puzzle en curso intacto');
  assert.equal(SDK.loadState(JSON.stringify(st), 'otra', 0).cur[1].g, st.cur[1].g);
  assert.deepEqual(SDK.loadHist('{"2026-01-01":[1,"x",-2],"mal":[1],"2026-01-02":"x"}'), { '2026-01-01': [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
});
