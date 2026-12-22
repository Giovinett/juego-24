// Resolvedor de referencia, escrito aparte y a propósito simple (listas, sin bits),
// para no confirmar los errores del resolvedor de la app.
const rc = (i) => [Math.floor(i / 9), i % 9];
function allowed(g, i) {
  const [r, c] = rc(i), br = r - r % 3, bc = c - c % 3, ok = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (let k = 0; k < 9; k++) { ok.delete(g[r * 9 + k]); ok.delete(g[k * 9 + c]); ok.delete(g[(br + Math.floor(k / 3)) * 9 + bc + k % 3]); }
  return [...ok];
}
export function countSolutions(p, limit = 2) {
  const g = [...p].map(Number);
  for (let i = 0; i < 81; i++) if (g[i]) { const d = g[i]; g[i] = 0; if (!allowed(g, i).includes(d)) return 0; g[i] = d; }
  let n = 0, first = null;
  (function rec() {
    let best = -1, opts = null;
    for (let i = 0; i < 81; i++) if (!g[i]) { const a = allowed(g, i); if (!opts || a.length < opts.length) { best = i; opts = a; if (a.length < 2) break; } }
    if (best < 0) { n++; if (!first) first = g.join(''); return n >= limit; }
    for (const d of opts) { g[best] = d; if (rec()) return true; }
    g[best] = 0; return false;
  })();
  return { n, first };
}
export function validFull(s) {
  if (!/^[1-9]{81}$/.test(s)) return false;
  for (let k = 0; k < 9; k++) {
    const row = new Set(), col = new Set(), box = new Set();
    for (let m = 0; m < 9; m++) {
      row.add(s[k * 9 + m]); col.add(s[m * 9 + k]);
      box.add(s[(Math.floor(k / 3) * 3 + Math.floor(m / 3)) * 9 + (k % 3) * 3 + m % 3]);
    }
    if (row.size + col.size + box.size !== 27) return false;
  }
  return true;
}
