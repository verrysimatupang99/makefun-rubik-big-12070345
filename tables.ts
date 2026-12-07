import { Cubie, FACE_TURNS, multiplyCubies } from './cubie.ts';

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_SLICE = 495;
export const N_PERM = 40320;
export const N_MPERM = 24;
export const N_COMB = 70;

export const PHASE2_MOVES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
export const IN_PHASE2 = new Uint8Array(18);
for (const move of PHASE2_MOVES) IN_PHASE2[move] = 1;
export const ALL_MOVES = Array.from({ length: 18 }, (_, move) => move);

const FACTORIAL = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const CHOOSE: number[][] = Array.from({ length: 13 }, () => new Array<number>(13).fill(0));
for (let n = 0; n <= 12; n++) {
  CHOOSE[n][0] = 1;
  for (let k = 1; k <= n; k++) CHOOSE[n][k] = CHOOSE[n - 1][k - 1] + CHOOSE[n - 1][k];
}

export function permutationIndex(values: ArrayLike<number>, n: number): number {
  let index = 0;
  for (let i = 0; i < n - 1; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (values[j] < values[i]) smaller++;
    index = index * (n - i) + smaller;
  }
  return index;
}

export function permutationByIndex(n: number, index: number): number[] {
  const pool = Array.from({ length: n }, (_, i) => i);
  const out = new Array<number>(n);
  for (let i = 0; i < n - 1; i++) {
    const stride = FACTORIAL[n - 1 - i];
    const digit = (index / stride) | 0;
    index -= digit * stride;
    out[i] = pool.splice(digit, 1)[0];
  }
  out[n - 1] = pool[0];
  return out;
}

export function permutationParity(values: ArrayLike<number>, n: number): number {
  let parity = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (values[i] > values[j]) parity ^= 1;
  return parity;
}

function combinationIndex(selected: ArrayLike<boolean>, chooseCount: number): number {
  let index = 0;
  let left = chooseCount;
  for (let i = selected.length - 1; i >= 0; i--) {
    if (selected[i]) {
      index += CHOOSE[i][left];
      left--;
    }
  }
  return index;
}

function writeCombination(n: number, chooseCount: number, index: number, selected: boolean[]): void {
  selected.fill(false);
  let left = chooseCount;
  for (let i = n - 1; i >= 0; i--) {
    if (index >= CHOOSE[i][left]) {
      index -= CHOOSE[i][left];
      left--;
      selected[i] = true;
    }
  }
}

function resetCubie(cube: Cubie): void {
  for (let i = 0; i < 8; i++) {
    cube.cp[i] = i;
    cube.co[i] = 0;
  }
  for (let i = 0; i < 12; i++) {
    cube.ep[i] = i;
    cube.eo[i] = 0;
  }
}

export function twistOf(cube: Cubie): number {
  let value = 0;
  for (let i = 0; i < 7; i++) value = value * 3 + cube.co[i];
  return value;
}

export function setTwist(cube: Cubie, value: number): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    const digit = value % 3;
    value = (value / 3) | 0;
    cube.co[i] = digit;
    sum += digit;
  }
  cube.co[7] = (3 - (sum % 3)) % 3;
}

export function flipOf(cube: Cubie): number {
  let value = 0;
  for (let i = 0; i < 11; i++) value = (value << 1) | cube.eo[i];
  return value;
}

export function setFlip(cube: Cubie, value: number): void {
  let parity = 0;
  for (let i = 10; i >= 0; i--) {
    const bit = value & 1;
    value >>= 1;
    cube.eo[i] = bit;
    parity ^= bit;
  }
  cube.eo[11] = parity;
}

export function sliceOf(cube: Cubie): number {
  let index = 0;
  let left = 4;
  for (let i = 11; i >= 0; i--) {
    if (cube.ep[i] >= 8) {
      index += CHOOSE[i][left];
      left--;
    }
  }
  return 494 - index;
}

export function setSlice(cube: Cubie, value: number): void {
  const selected = new Array<boolean>(12);
  writeCombination(12, 4, 494 - value, selected);
  let middle = 8;
  let outer = 0;
  for (let i = 0; i < 12; i++) {
    if (selected[i]) cube.ep[i] = middle++;
    else cube.ep[i] = outer++;
  }
}

export function cornerPermOf(cube: Cubie): number {
  return permutationIndex(cube.cp, 8);
}

export function setCornerPerm(cube: Cubie, value: number): void {
  const permutation = permutationByIndex(8, value);
  for (let i = 0; i < 8; i++) cube.cp[i] = permutation[i];
}

export function udEdgePermOf(cube: Cubie): number {
  return permutationIndex(cube.ep.subarray(0, 8), 8);
}

export function setUDEdgePerm(cube: Cubie, value: number): void {
  const permutation = permutationByIndex(8, value);
  for (let i = 0; i < 8; i++) cube.ep[i] = permutation[i];
  for (let i = 8; i < 12; i++) cube.ep[i] = i;
}

export function slicePermOf(cube: Cubie): number {
  const values = new Array<number>(4);
  for (let i = 0; i < 4; i++) values[i] = cube.ep[i + 8] - 8;
  return permutationIndex(values, 4);
}

export function setSlicePerm(cube: Cubie, value: number): void {
  const permutation = permutationByIndex(4, value);
  for (let i = 0; i < 8; i++) cube.ep[i] = i;
  for (let i = 0; i < 4; i++) cube.ep[i + 8] = permutation[i] + 8;
}

export function cornerCombOf(cube: Cubie): number {
  let index = 0;
  let left = 4;
  for (let i = 7; i >= 0; i--) {
    if (cube.cp[i] < 4) {
      index += CHOOSE[i][left];
      left--;
    }
  }
  return index;
}

export function setCornerComb(cube: Cubie, value: number): void {
  const parity = (value / 70) | 0;
  const selected = new Array<boolean>(8);
  writeCombination(8, 4, value - parity * 70, selected);
  let up = 0;
  let down = 4;
  let firstSelected = -1;
  let secondSelected = -1;
  for (let i = 0; i < 8; i++) {
    cube.cp[i] = selected[i] ? up++ : down++;
    if (selected[i]) {
      if (firstSelected < 0) firstSelected = i;
      else if (secondSelected < 0) secondSelected = i;
    }
  }
  if (permutationParity(cube.cp, 8) !== parity) {
    const swap = cube.cp[firstSelected];
    cube.cp[firstSelected] = cube.cp[secondSelected];
    cube.cp[secondSelected] = swap;
  }
}

type CoordinateKind = 'twist' | 'flip' | 'slice' | 'cp' | 'ep' | 'sp' | 'comb';

function coordinateOf(cube: Cubie, kind: CoordinateKind): number {
  if (kind === 'twist') return twistOf(cube);
  if (kind === 'flip') return flipOf(cube);
  if (kind === 'slice') return sliceOf(cube);
  if (kind === 'cp') return cornerPermOf(cube);
  if (kind === 'ep') return udEdgePermOf(cube);
  if (kind === 'sp') return slicePermOf(cube);
  return cornerCombOf(cube);
}

function setCoordinate(cube: Cubie, kind: CoordinateKind, value: number): void {
  if (kind === 'twist') setTwist(cube, value);
  else if (kind === 'flip') setFlip(cube, value);
  else if (kind === 'slice') setSlice(cube, value);
  else if (kind === 'cp') setCornerPerm(cube, value);
  else if (kind === 'ep') setUDEdgePerm(cube, value);
  else if (kind === 'sp') setSlicePerm(cube, value);
  else setCornerComb(cube, value);
}

function buildMoveTable(size: number, kind: CoordinateKind, neededMoves: readonly number[] = ALL_MOVES): Uint16Array {
  const table = new Uint16Array(size * 18);
  const needed = new Uint8Array(18);
  for (const move of neededMoves) needed[move] = 1;
  const representative = new Cubie();
  const current = new Cubie();
  const scratch = new Cubie();
  for (let value = 0; value < size; value++) {
    resetCubie(representative);
    setCoordinate(representative, kind, value);
    for (let face = 0; face < 6; face++) {
      current.copyFrom(representative);
      for (let power = 0; power < 3; power++) {
        multiplyCubies(current, FACE_TURNS[face], scratch);
        current.copyFrom(scratch);
        const move = face * 3 + power;
        if (needed[move] === 1) table[value * 18 + move] = coordinateOf(current, kind);
      }
    }
  }
  return table;
}

function buildProductPruning(sizeA: number, sizeB: number, moveA: Uint16Array, moveB: Uint16Array, moves: readonly number[], queue: Int32Array, maxDepth = 15): Uint8Array {
  const size = sizeA * sizeB;
  const table = new Uint8Array(size);
  table.fill(255);
  table[0] = 0;
  queue[0] = 0;
  let head = 0;
  let tail = 1;
  if ((sizeB & (sizeB - 1)) === 0) {
    const shift = Math.log2(sizeB) | 0;
    const mask = sizeB - 1;
    while (head < tail) {
      const index = queue[head++];
      const nextDistance = table[index] + 1;
      if (nextDistance < maxDepth) {
        const a = index >>> shift;
        const b = index & mask;
        const baseA = a * 18;
        const baseB = b * 18;
        for (let mi = 0; mi < moves.length; mi++) {
          const move = moves[mi];
          const joined = (moveA[baseA + move] << shift) | moveB[baseB + move];
          if (table[joined] === 255) {
            table[joined] = nextDistance;
            queue[tail++] = joined;
          }
        }
      }
    }
  } else {
    while (head < tail) {
      const index = queue[head++];
      const nextDistance = table[index] + 1;
      if (nextDistance < maxDepth) {
        const a = (index / sizeB) | 0;
        const b = index - a * sizeB;
        const baseA = a * 18;
        const baseB = b * 18;
        for (let mi = 0; mi < moves.length; mi++) {
          const move = moves[mi];
          const joined = moveA[baseA + move] * sizeB + moveB[baseB + move];
          if (table[joined] === 255) {
            table[joined] = nextDistance;
            queue[tail++] = joined;
          }
        }
      }
    }
  }
  if (maxDepth < 15) for (let i = 0; i < size; i++) if (table[i] === 255) table[i] = maxDepth;
  return table;
}

export interface SolverTables {
  twistMove: Uint16Array;
  flipMove: Uint16Array;
  sliceMove: Uint16Array;
  cpMove: Uint16Array;
  epMove: Uint16Array;
  spMove: Uint16Array;
  combMove: Uint16Array;
  epInverse: Uint16Array;
  cpInverseComb: Uint8Array;
  sliceTwistPrune: Uint8Array;
  sliceFlipPrune: Uint8Array;
  twistFlipPrune: Uint8Array;
  cpMpPrune: Uint8Array;
  epCombPrune: Uint8Array;
}

function packPruning(table: Uint8Array): Uint8Array {
  const packed = new Uint8Array((table.length + 1) >> 1);
  for (let i = 0; i < table.length; i++) {
    const value = table[i];
    if (value > 15) throw new Error('pruning value does not fit in a nibble');
    packed[i >> 1] |= value << ((i & 1) << 2);
  }
  return packed;
}

let cachedTables: SolverTables | null = null;

export function solverTables(): SolverTables {
  if (cachedTables !== null) return cachedTables;
  const twistMove = buildMoveTable(N_TWIST, 'twist');
  const flipMove = buildMoveTable(N_FLIP, 'flip');
  const sliceMove = buildMoveTable(N_SLICE, 'slice');
  const cpMove = buildMoveTable(N_PERM, 'cp', PHASE2_MOVES);
  const epMove = buildMoveTable(N_PERM, 'ep', PHASE2_MOVES);
  const spMove = buildMoveTable(N_MPERM, 'sp', PHASE2_MOVES);
  const combMove = buildMoveTable(N_COMB, 'comb', PHASE2_MOVES);

  const largestProduct = Math.max(N_TWIST * N_FLIP, N_PERM * N_COMB);
  const queue = new Int32Array(largestProduct);
  const sliceTwistPrune = packPruning(buildProductPruning(N_TWIST, N_SLICE, twistMove, sliceMove, ALL_MOVES, queue, 8));
  const sliceFlipPrune = packPruning(buildProductPruning(N_FLIP, N_SLICE, flipMove, sliceMove, ALL_MOVES, queue, 8));
  const twistFlipPrune = packPruning(buildProductPruning(N_TWIST, N_FLIP, twistMove, flipMove, ALL_MOVES, queue, 8));
  const cpMpPrune = packPruning(buildProductPruning(N_PERM, N_MPERM, cpMove, spMove, PHASE2_MOVES, queue));
  const epCombPrune = packPruning(buildProductPruning(N_PERM, N_COMB, epMove, combMove, PHASE2_MOVES, queue));

  const epInverse = new Uint16Array(N_PERM);
  const cpInverseComb = new Uint8Array(N_PERM);
  for (let value = 0; value < N_PERM; value++) {
    const permutation = permutationByIndex(8, value);
    const inverse = new Array<number>(8);
    for (let i = 0; i < 8; i++) inverse[permutation[i]] = i;
    epInverse[value] = permutationIndex(inverse, 8);
    const selected = new Array<boolean>(8);
    for (let i = 0; i < 8; i++) selected[i] = inverse[i] < 4;
    cpInverseComb[value] = combinationIndex(selected, 4);
  }

  cachedTables = {
    twistMove,
    flipMove,
    sliceMove,
    cpMove,
    epMove,
    spMove,
    combMove,
    epInverse,
    cpInverseComb,
    sliceTwistPrune,
    sliceFlipPrune,
    twistFlipPrune,
    cpMpPrune,
    epCombPrune,
  };
  return cachedTables;
}
