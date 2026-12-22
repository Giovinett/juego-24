// Carga los scripts clásicos de docs/ en Node.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
export const DOCS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs');
await import(join(DOCS, 'core.js'));
await import(join(DOCS, 'data.js'));
export const J = globalThis.J24, DATA = globalThis.J24_DATA;
await import(join(DOCS, 'sudoku.js'));
await import(join(DOCS, 'sudoku-data.js'));
export const SDK = globalThis.SDK, SDK_DATA = globalThis.SDK_DATA;
