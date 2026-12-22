// Solucionador independiente: 24 permutaciones × 5 formas de árbol × 4³ operadores.
import { Q, op, is24 } from './rational.mjs';
const OPS = ['+', '-', '*', '/'];
function perms(a) {
  if (a.length <= 1) return [a];
  return a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
}
export function solvable(nums) {
  for (const [a, b, c, d] of perms(nums.map((n) => Q(n)))) for (const x of OPS) for (const y of OPS) for (const z of OPS) {
    if (is24(op(op(op(a, b, x), c, y), d, z))) return true;   // ((a b) c) d
    if (is24(op(op(a, op(b, c, y), x), d, z))) return true;   // (a (b c)) d
    if (is24(op(op(a, b, x), op(c, d, z), y))) return true;   // (a b) (c d)
    if (is24(op(a, op(op(b, c, y), d, z), x))) return true;   // a ((b c) d)
    if (is24(op(a, op(b, op(c, d, z), y), x))) return true;   // a (b (c d))
  }
  return false;
}
// Evalúa un RPN de la app con BigInt.
const DIG = '123456789abcd';
export function evalRpn(rpn) {
  const st = [];
  for (const ch of rpn) {
    const k = DIG.indexOf(ch);
    if (k >= 0) st.push(Q(k + 1)); else { const r = st.pop(), l = st.pop(); st.push(op(l, r, ch)); }
  }
  return st.length === 1 ? st[0] : null;
}
// Parser recursivo del texto que ve el usuario ("5 × (5 − 1 ÷ 5)").
export function evalInfix(s) {
  const toks = s.replace(/\s+/g, '').match(/\d+|[()+\u2212\u00d7\u00f7]/g);
  let i = 0;
  const map = { '+': '+', '\u2212': '-', '\u00d7': '*', '\u00f7': '/' };
  const prim = () => {
    const t = toks[i++];
    if (t === '(') { const v = expr(); if (toks[i++] !== ')') throw new Error('falta )'); return v; }
    if (/^\d+$/.test(t)) return Q(t);
    throw new Error('token ' + t);
  };
  const term = () => { let v = prim(); while (toks[i] === '\u00d7' || toks[i] === '\u00f7') { const o = map[toks[i++]]; v = op(v, prim(), o); } return v; };
  const expr = () => { let v = term(); while (toks[i] === '+' || toks[i] === '\u2212') { const o = map[toks[i++]]; v = op(v, term(), o); } return v; };
  const v = expr();
  if (i !== toks.length) throw new Error('sobra texto');
  return v;
}
