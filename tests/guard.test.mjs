// Vigila que no aparezca nada que gaste batería con la app quieta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOCS } from './helpers/load.mjs';

const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('el JS no usa temporizadores, animaciones ni sensores', () => {
  for (const f of ['core.js', 'app.js', 'sudoku.js', 'sudoku-ui.js']) {
    const s = strip(readFileSync(join(DOCS, f), 'utf8'));
    assert.doesNotMatch(s, /setInterval|setTimeout|requestAnimationFrame|requestIdleCallback|wakeLock|touchmove|pointermove|deviceorientation|devicemotion|scroll\b|fetch\(|XMLHttpRequest|WebSocket|vibrate|geolocation/, f);
  }
  // touchstart y visibilitychange solo se permiten como listeners pasivos/de un disparo en app.js
  const app = strip(readFileSync(join(DOCS, 'app.js'), 'utf8'));
  assert.match(app, /addEventListener\('touchstart', function \(\) \{\}, \{ passive: true \}\)/);
  assert.equal((app.match(/addEventListener\(/g) || []).length, 3, 'solo clic, toque vacío y volver a la app');
  for (const f of ['core.js', 'sudoku.js', 'sudoku-ui.js']) {
    const s = strip(readFileSync(join(DOCS, f), 'utf8'));
    assert.doesNotMatch(s, /addEventListener|\.on[a-z]+\s*=/, f);
  }
});

test('el CSS no tiene animaciones, transiciones, filtros, sombras ni fuentes descargadas', () => {
  const s = strip(readFileSync(join(DOCS, 'styles.css'), 'utf8'));
  assert.doesNotMatch(s, /animation|transition|filter\s*:|backdrop-filter|box-shadow|text-shadow|@font-face|@import|url\(/);
});

test('no se carga nada de otros sitios', () => {
  const s = readFileSync(join(DOCS, 'index.html'), 'utf8');
  assert.doesNotMatch(s, /https?:\/\//);
  assert.match(s, /Content-Security-Policy/);
});
