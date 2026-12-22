import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { DOCS } from './helpers/load.mjs';

const TEXT = ['index.html', 'styles.css', 'core.js', 'app.js', 'data.js', 'sw.js', 'manifest.webmanifest',
  'sudoku.js', 'sudoku-ui.js', 'sudoku-data.js'];

// Se descarga una sola vez y queda en caché; el límite evita que crezca sin darse cuenta.
test('todo el texto pesa menos de 45 KB comprimido', () => {
  const gz = TEXT.reduce((s, f) => s + gzipSync(readFileSync(join(DOCS, f)), { level: 9 }).length, 0);
  console.log(`  peso comprimido: ${(gz / 1024).toFixed(1)} KB`);
  assert.ok(gz < 45 * 1024, `${gz} B`);
});

test('todo lo que guarda el service worker existe', () => {
  const sw = readFileSync(join(DOCS, 'sw.js'), 'utf8');
  const files = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
  for (const f of files) if (f !== './') assert.ok(existsSync(join(DOCS, f)), f);
  assert.doesNotMatch(sw, /const VERSION = 'dev'/);
});

test('rutas relativas, para funcionar dentro de /juego-24/', () => {
  const m = JSON.parse(readFileSync(join(DOCS, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.start_url, './'); assert.equal(m.scope, './'); assert.equal(m.id, './');
  for (const f of ['index.html', 'styles.css', 'app.js', 'sw.js', 'sudoku-ui.js']) {
    const s = readFileSync(join(DOCS, f), 'utf8');
    assert.doesNotMatch(s, /(href|src)="\/(?!\/)/, f);
    assert.doesNotMatch(s, /register\('\//, f);
  }
});
