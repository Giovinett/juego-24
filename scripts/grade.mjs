// Resolvedor "humano": aplica siempre la técnica más fácil disponible y anota
// la más difícil que necesitó. Cada paso se verifica contra la solución real.
import '../docs/sudoku.js';
const { ROW, COL, BOX, UNITS, PEERS, POP } = globalThis.SDK;

// Nivel de cada técnica → nivel del puzzle (0 Fácil … 3 Experto)
export const TECH = {
  'single': 0, 'hidden single': 0,
  'locked candidates': 1, 'naked pair': 1, 'hidden pair': 1,
  'naked triple': 2, 'hidden triple': 2, 'x-wing': 2, 'xy-wing': 2, 'naked quad': 2, 'hidden quad': 2,
  'swordfish': 3, 'xyz-wing': 3, 'coloring': 3, 'jellyfish': 3,
};

const SEES = PEERS.map((p) => { const s = new Uint8Array(81); for (const q of p) s[q] = 1; return s; });
const bitsOf = (m) => { const out = []; for (let d = 1; d <= 9; d++) if (m & (1 << d)) out.push(d); return out; };
function* combos(arr, k, start = 0, acc = []) {
  if (acc.length === k) { yield acc.slice(); return; }
  for (let i = start; i <= arr.length - (k - acc.length); i++) { acc.push(arr[i]); yield* combos(arr, k, i + 1, acc); acc.pop(); }
}

export function grade(puzzle, solution) {
  const v = new Int8Array(81), cand = new Uint16Array(81);
  const sol = solution.split('').map(Number);
  const used = {};
  let max = -1;
  cand.fill(0x3FE);
  const place = (i, d) => {
    if (sol[i] !== d) throw new Error(`colocación errónea ${i}=${d}`);
    v[i] = d; cand[i] = 0;
    for (const p of PEERS[i]) cand[p] &= ~(1 << d);
  };
  const elim = (i, d) => {
    if (!(cand[i] & (1 << d))) return false;
    if (sol[i] === d) throw new Error(`eliminación errónea ${i}≠${d}`);
    cand[i] &= ~(1 << d); return true;
  };
  for (let i = 0; i < 81; i++) { const d = puzzle.charCodeAt(i) - 48; if (d) place(i, d); }

  const techniques = [
    ['single', () => {
      for (let i = 0; i < 81; i++) if (!v[i] && POP[cand[i]] === 1) { place(i, bitsOf(cand[i])[0]); return true; }
      return false;
    }],
    ['hidden single', () => {
      for (const u of UNITS) for (let d = 1; d <= 9; d++) {
        let pos = -1, n = 0;
        for (const i of u) if (cand[i] & (1 << d)) { pos = i; n++; }
        if (n === 1) { place(pos, d); return true; }
      }
      return false;
    }],
    ['locked candidates', () => {
      let did = false;
      for (let u = 0; u < 27; u++) for (let d = 1; d <= 9; d++) {
        const cells = UNITS[u].filter((i) => cand[i] & (1 << d));
        if (cells.length < 2) continue;
        // caja → línea (pointing) o línea → caja (claiming)
        const targets = u >= 18
          ? [ROW, COL].map((L, j) => cells.every((i) => L[i] === L[cells[0]]) ? UNITS[j * 9 + L[cells[0]]] : null)
          : [cells.every((i) => BOX[i] === BOX[cells[0]]) ? UNITS[18 + BOX[cells[0]]] : null];
        for (const t of targets) if (t) for (const i of t) if (!cells.includes(i)) did = elim(i, d) || did;
        if (did) return true;
      }
      return false;
    }],
    ...[2, 3, 4].map((k) => [['', '', 'naked pair', 'naked triple', 'naked quad'][k], () => {
      for (const u of UNITS) {
        const cells = u.filter((i) => !v[i] && POP[cand[i]] >= 2 && POP[cand[i]] <= k);
        for (const set of combos(cells, k)) {
          const m = set.reduce((a, i) => a | cand[i], 0);
          if (POP[m] !== k) continue;
          let did = false;
          for (const i of u) if (!v[i] && !set.includes(i)) for (const d of bitsOf(m)) did = elim(i, d) || did;
          if (did) return true;
        }
      }
      return false;
    }]),
    ...[2, 3, 4].map((k) => [['', '', 'hidden pair', 'hidden triple', 'hidden quad'][k], () => {
      for (const u of UNITS) {
        const digits = [];
        for (let d = 1; d <= 9; d++) { const n = u.filter((i) => cand[i] & (1 << d)).length; if (n >= 2 && n <= k) digits.push(d); }
        for (const ds of combos(digits, k)) {
          const cells = u.filter((i) => ds.some((d) => cand[i] & (1 << d)));
          if (cells.length !== k) continue;
          const keep = ds.reduce((a, d) => a | (1 << d), 0);
          let did = false;
          for (const i of cells) for (const d of bitsOf(cand[i] & ~keep)) did = elim(i, d) || did;
          if (did) return true;
        }
      }
      return false;
    }]),
    ...[2, 3, 4].map((k) => [['', '', 'x-wing', 'swordfish', 'jellyfish'][k], () => {
      for (let d = 1; d <= 9; d++) for (const [base, cover] of [[0, 9], [9, 0]]) {
        const lines = [];
        for (let l = 0; l < 9; l++) {
          const pos = UNITS[base + l].filter((i) => cand[i] & (1 << d));
          if (pos.length >= 2 && pos.length <= k) lines.push(pos);
        }
        for (const set of combos(lines, k)) {
          const covers = new Set();
          for (const pos of set) for (const i of pos) covers.add(base === 0 ? COL[i] : ROW[i]);
          if (covers.size !== k) continue;
          const inBase = new Set(set.flat());
          let did = false;
          for (const c of covers) for (const i of UNITS[cover + c]) if (!inBase.has(i)) did = elim(i, d) || did;
          if (did) return true;
        }
      }
      return false;
    }]),
    ['xy-wing', () => {
      for (let p = 0; p < 81; p++) {
        if (POP[cand[p]] !== 2) continue;
        const [x, y] = bitsOf(cand[p]);
        const wings = PEERS[p].filter((q) => POP[cand[q]] === 2 && POP[cand[q] & cand[p]] === 1);
        for (const a of wings) for (const b of wings) {
          if (a >= b) continue;
          const ca = cand[a], cb = cand[b];
          if ((ca & cand[p]) === (cb & cand[p])) continue;
          const z = ca & cb & ~cand[p];
          if (POP[z] !== 1 || (ca | cb | cand[p]) !== (cand[p] | z)) continue;
          const d = bitsOf(z)[0];
          let did = false;
          for (let i = 0; i < 81; i++) if (i !== a && i !== b && SEES[a][i] && SEES[b][i]) did = elim(i, d) || did;
          if (did) return true;
        }
        void x; void y;
      }
      return false;
    }],
    ['xyz-wing', () => {
      for (let p = 0; p < 81; p++) {
        if (POP[cand[p]] !== 3) continue;
        const wings = PEERS[p].filter((q) => POP[cand[q]] === 2 && (cand[q] & ~cand[p]) === 0);
        for (const a of wings) for (const b of wings) {
          if (a >= b || (cand[a] | cand[b]) !== cand[p]) continue;
          const z = cand[a] & cand[b];
          if (POP[z] !== 1) continue;
          const d = bitsOf(z)[0];
          let did = false;
          for (let i = 0; i < 81; i++) if (i !== p && i !== a && i !== b && SEES[p][i] && SEES[a][i] && SEES[b][i]) did = elim(i, d) || did;
          if (did) return true;
        }
      }
      return false;
    }],
    ['coloring', () => {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d, adj = Array.from({ length: 81 }, () => []);
        for (const u of UNITS) {
          const pos = u.filter((i) => cand[i] & bit);
          if (pos.length === 2) { adj[pos[0]].push(pos[1]); adj[pos[1]].push(pos[0]); }
        }
        const color = new Int8Array(81).fill(-1);
        for (let s = 0; s < 81; s++) {
          if (color[s] >= 0 || !adj[s].length) continue;
          const comp = [[], []], queue = [s];
          color[s] = 0;
          while (queue.length) {
            const i = queue.pop();
            comp[color[i]].push(i);
            for (const j of adj[i]) if (color[j] < 0) { color[j] = 1 - color[i]; queue.push(j); }
          }
          // dos del mismo color se ven: ese color es falso
          for (const c of [0, 1]) {
            const clash = comp[c].some((i) => comp[c].some((j) => i !== j && SEES[i][j]));
            if (clash) { let did = false; for (const i of comp[c]) did = elim(i, d) || did; if (did) return true; }
          }
          // una casilla que ve a los dos colores no puede tener d
          let did = false;
          for (let i = 0; i < 81; i++) {
            if (!(cand[i] & bit) || comp[0].includes(i) || comp[1].includes(i)) continue;
            if (comp[0].some((j) => SEES[i][j]) && comp[1].some((j) => SEES[i][j])) did = elim(i, d) || did;
          }
          if (did) return true;
        }
      }
      return false;
    }],
  ];
  techniques.sort((a, b) => TECH[a[0]] - TECH[b[0]]);

  let steps = 0;
  for (;;) {
    if (v.every((d) => d)) return { solved: true, tier: max, used, steps };
    let progress = false;
    for (const [name, fn] of techniques) {
      if (fn()) {
        used[name] = (used[name] || 0) + 1;
        max = Math.max(max, TECH[name]);
        steps++;
        progress = true;
        break;
      }
    }
    if (!progress) return { solved: false, tier: 4, used, steps };
  }
}
