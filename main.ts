import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatMoves } from './cubie.ts';
import { solveFacelets } from './solve.ts';

const inputRoot = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputRoot = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

for (const id of readdirSync(inputRoot).sort()) {
  const facelets = readFileSync(join(inputRoot, id, 'cube.txt'), 'utf8').trim();
  let result = solveFacelets(facelets, 100000, 100000, 21, 1750000, 16);
  if (result.moves === null) result = solveFacelets(facelets, 100000, 0, 22, Infinity, 0);
  mkdirSync(join(outputRoot, id), { recursive: true });
  writeFileSync(join(outputRoot, id, 'solution.txt'), formatMoves(result.moves ?? []) + '\n', 'utf8');
}
