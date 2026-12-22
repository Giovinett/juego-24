// Racionales exactos con BigInt (independiente del generador, que usa Number).
const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
export const Q = (n, d = 1n) => {
  n = BigInt(n); d = BigInt(d);
  if (d === 0n) return null;
  if (d < 0n) { n = -n; d = -d; }
  const g = gcd(n, d) || 1n;
  return { n: n / g, d: d / g };
};
export const op = (a, b, o) => {
  if (!a || !b) return null;
  if (o === '+') return Q(a.n * b.d + b.n * a.d, a.d * b.d);
  if (o === '-') return Q(a.n * b.d - b.n * a.d, a.d * b.d);
  if (o === '*') return Q(a.n * b.n, a.d * b.d);
  if (o === '/') return b.n === 0n ? null : Q(a.n * b.d, a.d * b.n);
};
export const is24 = (q) => !!q && q.n === 24n && q.d === 1n;
