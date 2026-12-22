import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { J, DATA, DOCS } from './helpers/load.mjs';
import { solvable, evalRpn, evalInfix } from './helpers/solver.mjs';
import { is24 } from './helpers/rational.mjs';

const tiers = DATA.t.map((s) => s.split(' '));
const key = (nums) => [...nums].sort((a, b) => a - b).join(' ');
const where = new Map();
tiers.forEach((list, t) => list.forEach((rec) => {
  const k = key(J.parseRecord(rec).nums);
  where.set(k, (where.get(k) || []).concat(t));
}));

test('1362 combinaciones, ninguna repetida', () => {
  assert.equal(tiers.flat().length, 1362);
  for (const [k, ts] of where) assert.equal(ts.length, 1, `${k} aparece ${ts.length} veces`);
});

test('cada solución usa los 4 números y da exactamente 24 (RPN y texto)', () => {
  for (const rec of tiers.flat()) {
    const { nums, sols } = J.parseRecord(rec);
    assert.equal(nums.length, 4, rec);
    assert.ok(sols.length >= 1 && sols.length <= 3 && rec.length === sols.length * 7, rec);
    for (const s of sols) {
      const mine = J.parseRecord(s).nums;
      assert.equal(key(mine), key(nums), `${s} no usa los mismos números`);
      assert.ok(is24(evalRpn(s)), `${s} no da 24`);
      const txt = J.toInfix(s);
      assert.ok(is24(evalInfix(txt)), `"${txt}" no da 24 al leerlo`);
    }
  }
});

test('las excluidas de verdad no tienen solución, y no falta ninguna', () => {
  let count = 0;
  for (let a = 1; a <= 13; a++) for (let b = a; b <= 13; b++) for (let c = b; c <= 13; c++) for (let d = c; d <= 13; d++) {
    const s = solvable([a, b, c, d]);
    if (s) count++;
    assert.equal(where.has(key([a, b, c, d])), s, `${a} ${b} ${c} ${d}: solvable=${s}`);
  }
  assert.equal(count, 1362);
});

test('casos conocidos', () => {
  const tierOf = (k) => (where.get(k) || [])[0];
  assert.equal(tierOf('1 5 5 5'), 3);
  assert.equal(tierOf('3 3 8 8'), 3);
  assert.equal(tierOf('4 4 10 10'), 3);
  assert.ok(tierOf('1 2 3 4') <= 1, '1 2 3 4 es fácil o media');
  assert.ok(tierOf('1 1 1 8') <= 1, '8 × (1 + 1 + 1) es directa');
  assert.ok(tierOf('2 2 10 13') <= 1, '2 ÷ 2 + 13 + 10 es directa');
  assert.ok(tierOf('1 1 2 7') >= 2, '1 1 2 7 tiene una sola solución con dos pares');
  assert.notEqual(tierOf('1 1 1 13'), undefined);
  for (const k of ['1 1 1 1', '1 1 1 2', '1 1 5 9', '2 2 2 2', '7 7 7 7', '13 13 13 13']) assert.equal(tierOf(k), undefined, k);
});

test('las 16 que solo salen con fracciones están en Experto', () => {
  const frac = ['1 3 4 6', '1 4 5 6', '1 5 5 5', '1 6 6 8', '1 8 12 12', '2 2 11 11', '2 2 13 13', '2 3 5 12',
    '2 4 10 10', '2 5 5 10', '2 7 7 10', '3 3 7 7', '3 3 8 8', '4 4 7 7', '5 5 7 11', '5 7 7 11'];
  for (const k of frac) assert.deepEqual(where.get(k), [3], k);
});

test('todos los niveles tienen al menos 50', () => {
  for (const l of tiers) assert.ok(l.length >= 50);
});

// Forma estructural independiente del generador: sin ×1/÷1 neutros, cadenas de
// + y de × aplanadas y ordenadas, y la resta como par sin orden (|a−b|).
// Dos alternativas con la misma forma son la misma solución escrita distinto.
function forma(rpn) {
  const st = [];
  for (const ch of rpn) {
    const k = '123456789abcd'.indexOf(ch);
    if (k >= 0) { st.push({ s: String(k + 1), one: k === 0, op: null, kids: null }); continue; }
    const r = st.pop(), l = st.pop();
    if ((ch === '*' || ch === '/') && r.one) { st.push(l); continue; }
    if (ch === '*' && l.one) { st.push(r); continue; }
    let kids;
    if (ch === '+' || ch === '*') kids = [l, r].flatMap((x) => (x.op === ch ? x.kids : [x]));
    else kids = [l, r];
    const parts = kids.map((x) => x.s);
    if (ch !== '/') parts.sort();
    st.push({ s: ch + '{' + parts.join(',') + '}', one: false, op: ch, kids });
  }
  return st[0].s;
}

test('las soluciones alternativas no son la misma con otro orden o signo', () => {
  let dup = [];
  for (const rec of tiers.flat()) {
    const { sols } = J.parseRecord(rec);
    const hs = sols.map(forma);
    if (new Set(hs).size !== hs.length) dup.push(sols.map(J.toInfix).join(' | '));
  }
  assert.deepEqual(dup, []);
});

test('docs/ está al día con el generador', () => {
  execFileSync('node', [DOCS + '/../scripts/build.mjs', '--check'], { stdio: 'pipe' });
});
