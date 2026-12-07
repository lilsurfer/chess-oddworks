import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const binDir = join(root, 'node_modules', 'stockfish', 'bin');
const outDir = join(root, 'public', 'engine');

const jsSrc = join(binDir, 'stockfish-18-lite-single.js');
const wasmSrc = join(binDir, 'stockfish-18-lite-single.wasm');

if (!existsSync(jsSrc) || !existsSync(wasmSrc)) {
  console.warn('[copy-stockfish] Stockfish binaries not found yet, skipping.');
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });
copyFileSync(jsSrc, join(outDir, 'stockfish.js'));
copyFileSync(wasmSrc, join(outDir, 'stockfish.wasm'));
console.log('[copy-stockfish] Copied stockfish-18-lite-single.{js,wasm} -> public/engine/stockfish.{js,wasm}');
