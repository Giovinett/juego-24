// Genera docs/data.js (todas las combinaciones con solución, por nivel) y
// sella la versión en docs/sw.js. Uso: node scripts/build.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = join(ROOT, 'docs');
await import(join(DOCS, 'core.js'));
const { DIGITS, treeToRpn, treeToInfix } = globalThis.J24;

const CHECK = process.argv.includes('--check');

/* ---------- racionales exactos ---------- */
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
const Q = (n, d = 1) => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d) || 1; return { n: n / g, d: d / g }; };
const add = (a, b) => Q(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a, b) => Q(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a, b) => Q(a.n * b.n, a.d * b.d);
const div = (a, b) => Q(a.n * b.d, a.d * b.n);

/* ---------- solver: reducción por pares ---------- */
function solveAll(nums) {
  const out = [];
  const rec = (items) => {
    if (items.length === 1) {
      if (items[0].q.n === 24 && items[0].q.d === 1) out.push(items[0].t);
      return;
    }
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const rest = items.filter((_, k) => k !== i && k !== j);
      const cands = [
        { q: add(a.q, b.q), t: { op: '+', l: a.t, r: b.t } },
        { q: mul(a.q, b.q), t: { op: '*', l: a.t, r: b.t } },
        { q: sub(a.q, b.q), t: { op: '-', l: a.t, r: b.t } },
        { q: sub(b.q, a.q), t: { op: '-', l: b.t, r: a.t } },
      ];
      if (b.q.n !== 0) cands.push({ q: div(a.q, b.q), t: { op: '/', l: a.t, r: b.t } });
      if (a.q.n !== 0) cands.push({ q: div(b.q, a.q), t: { op: '/', l: b.t, r: a.t } });
      for (const c of cands) rec([...rest, c]);
    }
  };
  rec(nums.map((v) => ({ q: Q(v), t: { v } })));
  return out;
}

/* ---------- valor de cada nodo ---------- */
function evalTree(t) {
  if (!t.op) return Q(t.v);
  const l = evalTree(t.l), r = evalTree(t.r);
  return t.op === '+' ? add(l, r) : t.op === '-' ? sub(l, r) : t.op === '*' ? mul(l, r) : div(l, r);
}
function nodes(t, acc = []) { if (t.op) { nodes(t.l, acc); nodes(t.r, acc); } acc.push(t); return acc; }

const cls = (op) => (op === '+' || op === '-' ? 'a' : 'm');

/* ---------- clave canónica (deduplica soluciones equivalentes) ----------
   Devuelve { k, s, u }: k = forma normal, s = signo (valor = s × valor(k)),
   u = cantidad de unos "neutros" (×1, ÷1) eliminados en cualquier nivel.
   Así (3−1)×(13−1) = (1−3)×(1−13) y 12×(1×1+1) = 12×1×(1+1). */
function canon(t) {
  if (!t.op) return { k: String(t.v), s: 1, u: 0 };
  const c = cls(t.op), ms = [];
  const fl = (n, neg) => {
    if (n.op && cls(n.op) === c) {
      fl(n.l, neg);
      fl(n.r, (n.op === '-' || n.op === '/') ? !neg : neg);
    } else ms.push({ ...canon(n), neg });
  };
  fl(t, false);
  let u = ms.reduce((a, m) => a + m.u, 0);
  if (c === 'a') {
    const terms = ms.map((m) => ((m.s < 0) !== m.neg ? '-' : '+') + m.k);
    const flip = terms.map((x) => (x[0] === '+' ? '-' : '+') + x.slice(1));
    const A = '(' + terms.sort().join('') + ')', B = '(' + flip.sort().join('') + ')';
    return B < A ? { k: B, s: -1, u } : { k: A, s: 1, u };
  }
  const sign = ms.reduce((a, m) => a * m.s, 1);
  let facs = ms.map((m) => (m.neg ? '/' : '*') + m.k);
  const sinUnos = facs.filter((f) => f !== '*1' && f !== '/1');
  if (!sinUnos.length) { u += facs.length - 1; return { k: '1', s: sign, u }; }
  u += facs.length - sinUnos.length;
  facs = sinUnos;
  if (facs.length === 1 && facs[0][0] === '*') return { k: facs[0].slice(1), s: sign, u };
  return { k: '[' + facs.sort().join('') + ']', s: sign, u };
}
// Quita los ×1, 1× y ÷1 neutros antes de comparar: (10+1)×1+13 = 1×1+13+10.
function dropOnes(t, cnt) {
  if (!t.op) return t;
  const l = dropOnes(t.l, cnt), r = dropOnes(t.r, cnt);
  if ((t.op === '*' || t.op === '/') && !r.op && r.v === 1) { cnt.n++; return l; }
  if (t.op === '*' && !l.op && l.v === 1) { cnt.n++; return r; }
  return { op: t.op, l, r };
}
const canonKey = (t) => {
  const cnt = { n: 0 }, c = canon(dropOnes(t, cnt));
  return (c.s < 0 ? '-' : '') + c.k + '#' + (c.u + cnt.n);
};

/* ---------- "dos pares": una cadena (de sumas/restas o de productos/cocientes)
   con dos o más miembros compuestos, p. ej. (1+2)×(1+7). Reacomodar dentro de
   una misma cadena, como 13+13−(5−3) = 13+13−5+3, no cuenta. */
function members(t, c, acc) {
  if (t.op && cls(t.op) === c) { members(t.l, c, acc); members(t.r, c, acc); }
  else acc.push(t);
  return acc;
}
function twoPairs(t) {
  if (!t.op) return false;
  const ms = members(t, cls(t.op), []);
  if (ms.filter((m) => m.op).length >= 2) return true;
  return ms.some(twoPairs);
}

/* Niveles de cadenas anidadas: 8×(1+1+1) = 2, 2×(7+10÷2) = 3; un 1 armado cuenta como número. */
function levels(t) {
  if (!t.op) return 0;
  const v = evalTree(t);
  if (v.d === 1 && v.n === 1) return 0;                    // "armar un 1" (3−2, 9÷9) cuenta como un número

  return 1 + Math.max(...members(t, cls(t.op), []).map(levels));
}

/* ---------- costo de una solución (menor = más fácil) ---------- */
function cost(t) {
  const ns = nodes(t);
  let c = 0;
  const vals = ns.map(evalTree);
  if (vals.some((q) => q.d !== 1)) c += 6;                 // fracciones
  let worstDiv = -1;
  for (const n of ns) {
    if (n.op !== '/') continue;
    let d;
    if (!n.r.op && n.r.v === 1) d = 0;
    else if (!n.l.op && !n.r.op && n.l.v === n.r.v) d = 0;
    else if (!n.l.op && !n.r.op && n.l.v % n.r.v === 0) d = 1;
    else if (n.r.op && !n.r.l.op && !n.r.r.op && cls(n.r.op) === 'a') d = 2;   // ÷ (a ± b)
    else d = 3;
    worstDiv = Math.max(worstDiv, d);
  }
  if (worstDiv > 0) c += worstDiv;
  if (vals.some((q) => q.n < 0)) c += 2;                   // negativos
  if (twoPairs(t)) c += 1;                                 // dos resultados parciales a la vez
  const big = Math.max(...vals.map((q) => Math.abs(q.n / q.d)));
  if (big > 100) c += 2; else if (big > 48) c += 1;
  return c;
}

/* ---------- forma de presentación ----------
   Cada cadena se reordena para leerse natural: en sumas/restas, primero lo que
   suma (productos antes que números sueltos, de mayor a menor) y después lo
   que resta; en productos/cocientes, primero números sueltos de mayor a menor,
   después los compuestos, y al final los divisores. Se arma asociando a la
   izquierda, así nunca aparece "a − (b − c)". El valor no cambia. */
function chain(t, c, sign, acc) {
  const neg = c === 'a' ? '-' : '/';
  if (t.op && cls(t.op) === c) {
    chain(t.l, c, sign, acc);
    chain(t.r, c, t.op === neg ? -sign : sign, acc);
  } else acc.push({ t: pretty(t), s: sign });
  return acc;
}
const hasFrac = (t) => nodes(t).some((n) => evalTree(n).d !== 1);
function build(ms, c) {
  let acc = ms[0].t;
  for (let i = 1; i < ms.length; i++) {
    const op = c === 'a' ? (ms[i].s > 0 ? '+' : '-') : (ms[i].s > 0 ? '*' : '/');
    acc = { op, l: acc, r: ms[i].t };
  }
  return acc;
}
// Orden "ideal" de lectura dentro de una cadena (menor = antes).
function rank(m, c) {
  const comp = m.t.op ? 1 : 0, one = !comp && m.t.v === 1 ? 1 : 0;
  if (c === 'a') return [m.s > 0 ? 0 : 1, 1 - comp, comp ? 0 : -m.t.v];        // suma primero, compuestos primero, mayor primero
  return [one, comp, m.s > 0 ? 0 : 1, comp ? 0 : -m.t.v];                       // unos al final, sueltos antes que compuestos, divisores después
}
const cmp = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
function perms(a) {
  if (a.length <= 1) return [a];
  return a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
}
// Elige el orden más legible que no agregue fracciones ni costo respecto del original.
function pretty(t) {
  if (!t.op) return t;
  const c = cls(t.op), ms = chain(t, c, 1, []);
  const base = cost(t), frac = hasFrac(t);
  const ideal = [...ms].sort((a, b) => cmp(rank(a, c), rank(b, c)));
  let best = null;
  for (const p of perms(ms)) {
    if (p[0].s < 0) continue;                                // nunca empezar restando o dividiendo
    const cand = build(p, c);
    if (!frac && hasFrac(cand)) continue;
    const co = cost(cand);
    if (co > base) continue;
    let inv = 0;                                             // distancia al orden ideal
    p.forEach((m, k) => { inv += Math.abs(ideal.indexOf(m) - k); });
    const score = [co, inv, ...p.flatMap((m) => rank(m, c))];   // desempate: lo más parecido al ideal, en orden
    if (!best || cmp(score, best.score) < 0) best = { cand, score };
  }
  return best ? best.cand : { op: t.op, l: pretty(t.l), r: pretty(t.r) };
}
const parens = (s) => (s.match(/\(/g) || []).length;

/* ---------- clasificación ---------- */
const NAMES = ['Fácil', 'Media', 'Difícil', 'Experto'];
const tiers = [[], [], [], []];
const stats = { total: 0, solvable: 0, override: 0, sumas: 0, fractionOnly: [] };

for (let a = 1; a <= 13; a++) for (let b = a; b <= 13; b++)
  for (let c = b; c <= 13; c++) for (let d = c; d <= 13; d++) {
    stats.total++;
    const trees = solveAll([a, b, c, d]);
    if (!trees.length) continue;
    stats.solvable++;
    const best = new Map();                                  // clave → {tree, cost}
    for (const t of trees) {
      const k = canonKey(t), co = cost(t);
      const prev = best.get(k);
      if (prev && prev.cost < co) continue;
      const pa = parens(treeToInfix(pretty(t), true));
      if (!prev || co < prev.cost || pa < prev.pa) best.set(k, { tree: t, cost: co, pa });
    }
    const sols = [...best.values()].map((s) => {
      const p = pretty(s.tree), inf = treeToInfix(p, true);
      return { tree: p, cost: Math.max(s.cost, cost(p)), inf, rpn: treeToRpn(p) };
    }).sort((x, y) => x.cost - y.cost || parens(x.inf) - parens(y.inf) ||
                      x.inf.length - y.inf.length || (x.inf < y.inf ? -1 : x.inf > y.inf ? 1 : 0));
    const m = sols[0].cost;
    const n0 = sols.filter((s) => s.cost === 0).length;     // formas simples
    const n2 = sols.filter((s) => s.cost <= 2).length;
    if (sols.every((s) => s.cost >= 6)) stats.fractionOnly.push([a, b, c, d].join(' '));
    let tier;
    if (m >= 3) tier = 3;
    else if (m >= 1) tier = n2 >= 3 ? 1 : 2;                // varias formas con un paso extra → Media
    else if (n0 >= 3) tier = 0;
    else if (n0 === 2) tier = 1;
    else tier = levels(sols[0].tree) <= 2 ? 1 : 2;          // única pero directa → Media
    if (a + b + c + d === 24 && tier > 1) { tier = 1; stats.override++; }
    // Si sale solo sumando y restando, se encuentra rápido aunque sea única.
    const soloSumas = sols.some((s) => s.cost === 0 && !/[*/]/.test(s.inf));
    if (soloSumas && tier === 2) { tier = 1; stats.sumas++; }
    tiers[tier].push(sols.slice(0, 3).map((s) => s.rpn).join(''));
  }

/* ---------- salida ---------- */
const body = JSON.stringify(tiers.map((l) => l.join(' ')));
const dataV = createHash('sha256').update(body).digest('hex').slice(0, 8);
const dataJs = `globalThis.J24_DATA={v:"${dataV}",t:${body}};\n`;

const swPath = join(DOCS, 'sw.js');
const swSrc = readFileSync(swPath, 'utf8');
const PRECACHE = JSON.parse(swSrc.match(/const FILES = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
const h = createHash('sha256').update(dataJs);
for (const f of PRECACHE.slice(1)) if (f !== 'data.js') h.update(readFileSync(join(DOCS, f)));
const version = h.digest('hex').slice(0, 10);
const swOld = readFileSync(swPath, 'utf8');
const swNew = swOld.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`);

if (CHECK) {
  const same = readFileSync(join(DOCS, 'data.js'), 'utf8') === dataJs && swOld === swNew;
  if (!same) { console.error('docs/ no está al día: correr npm run build'); process.exit(1); }
  console.log('docs/ al día');
  process.exit(0);
}
writeFileSync(join(DOCS, 'data.js'), dataJs);
writeFileSync(swPath, swNew);

console.log(`combinaciones: ${stats.total}, con solución: ${stats.solvable}`);
tiers.forEach((l, i) => console.log(`${NAMES[i].padEnd(8)} ${l.length}`));
console.log(`suma = 24 bajadas a Media: ${stats.override}; solo sumas/restas bajadas a Media: ${stats.sumas}`);
console.log(`solo con fracciones (${stats.fractionOnly.length}): ${stats.fractionOnly.join(' | ')}`);
console.log(`data.js: ${dataJs.length} B, versión ${version}`);
const rnd = globalThis.J24.mulberry32(7);
tiers.forEach((l, i) => {
  const ej = Array.from({ length: 6 }, () => l[Math.floor(rnd() * l.length)])
    .map((r) => globalThis.J24.toInfix(r.slice(0, 7)));
  console.log(`  ${NAMES[i]}: ${ej.join('   ')}`);
});
