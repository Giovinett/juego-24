// Genera docs/sudoku-data.js: 80 puzzles por nivel, con solución única,
// clasificados por la técnica más difícil que exigen y cuántas veces.
// Fácil y Media con simetría de giro; Difícil y Experto sin simetría
// (la simetría obliga a dejar más pistas).
// Determinista (semilla fija). Uso: node scripts/sudoku.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../docs/sudoku.js';
import { grade, TECH } from './grade.mjs';

const { solveCount, mulberry32, shuffle } = globalThis.SDK;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'sudoku-data.js');
const PER = 80;
const FACIL_GIVENS = 36;          // Fácil: se agregan pistas hasta 36 para que se lea de un vistazo
const NAMES = ['Fácil', 'Media', 'Difícil', 'Experto'];
// Por nivel: simetría, máximo de pistas y mínimo de pasos que exigen una técnica de ese nivel.
const RULES = [
  { sym: true, maxGivens: 81, minSteps: 1 },
  { sym: true, maxGivens: 29, minSteps: 2 },
  { sym: false, maxGivens: 25, minSteps: 2 },
  { sym: false, maxGivens: 25, minSteps: 2 },
];
const stepsAt = (g, t) => Object.entries(g.used).reduce((s, [k, c]) => s + (TECH[k] === t ? c : 0), 0);

const rand = mulberry32(20261222);

function fullGrid() {
  const g = new Array(81).fill(0);
  const ok = (i, d) => globalThis.SDK.PEERS[i].every((p) => g[p] !== d);
  const rec = (i) => {
    if (i === 81) return true;
    for (const d of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rand)) if (ok(i, d)) { g[i] = d; if (rec(i + 1)) return true; }
    g[i] = 0; return false;
  };
  rec(0);
  return g.join('');
}

// Saca números (de a pares simétricos si sym) mientras la solución siga siendo única.
function dig(sol, sym) {
  const p = sol.split('');
  for (const i of shuffle([...Array(sym ? 41 : 81).keys()], rand)) {
    const j = sym ? 80 - i : i, a = p[i], b = p[j];
    p[i] = '0'; p[j] = '0';
    if (solveCount(p.join(''), 2) !== 1) { p[i] = a; p[j] = b; }
  }
  return p.join('');
}

function addGivens(p, sol, target) {
  const a = p.split('');
  for (const i of shuffle([...Array(41).keys()], rand)) {
    if (a.filter((c) => c !== '0').length >= target) break;
    if (a[i] === '0') { a[i] = sol[i]; a[80 - i] = sol[80 - i]; }
  }
  return a.join('');
}

const bank = [[], [], [], []], seen = new Set();
const hist = [0, 0, 0, 0, 0];
let made = 0;
const t0 = Date.now();
let round = 0;
while (bank.some((b) => b.length < PER)) {
  const sym = round++ % 2 === 0;               // alterna con y sin simetría
  const sol = fullGrid();
  let p = dig(sol, sym);
  made++;
  const g = grade(p, sol);
  hist[g.tier]++;
  if (!g.solved || bank[g.tier].length >= PER) continue;
  const r = RULES[g.tier];
  if (r.sym !== sym || stepsAt(g, g.tier) < r.minSteps || p.replace(/0/g, '').length > r.maxGivens) continue;
  if (g.tier === 0) p = addGivens(p, sol, FACIL_GIVENS);
  if (seen.has(p)) continue;
  seen.add(p);
  bank[g.tier].push(p);
}

const t = bank.map((b) => b.join(''));
const body = JSON.stringify(t);
const v = createHash('sha256').update(body).digest('hex').slice(0, 8);
const js = `/* Generado por scripts/sudoku.mjs; no editar a mano. 81 cifras por puzzle, 0 = vacía. */\nglobalThis.SDK_DATA={v:"${v}",t:${body}};\n`;

console.log(`${made} puzzles generados en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('Por técnica más difícil:', hist.map((n, i) => `${NAMES[i] || 'sin resolver'} ${n}`).join(', '));
console.log('Pistas promedio:', bank.map((b, i) => `${NAMES[i]} ${(b.reduce((s, p) => s + p.replace(/0/g, '').length, 0) / b.length).toFixed(1)}`).join(', '));

if (process.argv.includes('--check')) {
  if (readFileSync(OUT, 'utf8') !== js) { console.error('docs/sudoku-data.js no coincide con el generador'); process.exit(1); }
  console.log('docs/sudoku-data.js al día');
} else {
  writeFileSync(OUT, js);
  console.log(`docs/sudoku-data.js: ${js.length} bytes, versión ${v}`);
}
