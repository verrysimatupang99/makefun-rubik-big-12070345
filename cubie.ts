export const FACES = 'URFDLB';

const faceIndex = (face: string, oneBased: number) => 9 * FACES.indexOf(face) + oneBased - 1;

const CORNER_SLOTS = [
  [faceIndex('U', 9), faceIndex('R', 1), faceIndex('F', 3)],
  [faceIndex('U', 7), faceIndex('F', 1), faceIndex('L', 3)],
  [faceIndex('U', 1), faceIndex('L', 1), faceIndex('B', 3)],
  [faceIndex('U', 3), faceIndex('B', 1), faceIndex('R', 3)],
  [faceIndex('D', 3), faceIndex('F', 9), faceIndex('R', 7)],
  [faceIndex('D', 1), faceIndex('L', 9), faceIndex('F', 7)],
  [faceIndex('D', 7), faceIndex('B', 9), faceIndex('L', 7)],
  [faceIndex('D', 9), faceIndex('R', 9), faceIndex('B', 7)],
];

const EDGE_SLOTS = [
  [faceIndex('U', 6), faceIndex('R', 2)],
  [faceIndex('U', 8), faceIndex('F', 2)],
  [faceIndex('U', 4), faceIndex('L', 2)],
  [faceIndex('U', 2), faceIndex('B', 2)],
  [faceIndex('D', 6), faceIndex('R', 8)],
  [faceIndex('D', 2), faceIndex('F', 8)],
  [faceIndex('D', 4), faceIndex('L', 8)],
  [faceIndex('D', 8), faceIndex('B', 8)],
  [faceIndex('F', 6), faceIndex('R', 4)],
  [faceIndex('F', 4), faceIndex('L', 6)],
  [faceIndex('B', 6), faceIndex('L', 4)],
  [faceIndex('B', 4), faceIndex('R', 6)],
];

const CORNER_COLORS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLORS = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export interface TurnData {
  cp: ArrayLike<number>;
  co: ArrayLike<number>;
  ep: ArrayLike<number>;
  eo: ArrayLike<number>;
}

export const FACE_TURNS: readonly TurnData[] = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: new Array(12).fill(0) },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: new Array(12).fill(0) },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: new Array(12).fill(0) },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: new Array(12).fill(0) },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

export class Cubie {
  cp = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7]);
  co = new Uint8Array(8);
  ep = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  eo = new Uint8Array(12);

  copyFrom(other: Cubie): void {
    for (let i = 0; i < 8; i++) {
      this.cp[i] = other.cp[i];
      this.co[i] = other.co[i];
    }
    for (let i = 0; i < 12; i++) {
      this.ep[i] = other.ep[i];
      this.eo[i] = other.eo[i];
    }
  }

  clone(): Cubie {
    const copy = new Cubie();
    copy.copyFrom(this);
    return copy;
  }
}

export function multiplyCubies(a: Cubie | TurnData, b: Cubie | TurnData, out: Cubie): void {
  for (let i = 0; i < 8; i++) {
    const from = b.cp[i];
    out.cp[i] = a.cp[from];
    const orientation = a.co[from] + b.co[i];
    out.co[i] = orientation >= 3 ? orientation - 3 : orientation;
  }
  for (let i = 0; i < 12; i++) {
    const from = b.ep[i];
    out.ep[i] = a.ep[from];
    out.eo[i] = (a.eo[from] + b.eo[i]) & 1;
  }
}

function makeMoveCubies(): Cubie[] {
  const moves: Cubie[] = [];
  const scratch = new Cubie();
  for (let face = 0; face < 6; face++) {
    for (let power = 0; power < 3; power++) {
      const move = new Cubie();
      for (let n = 0; n <= power; n++) {
        multiplyCubies(move, FACE_TURNS[face], scratch);
        move.copyFrom(scratch);
      }
      moves.push(move);
    }
  }
  return moves;
}

export const MOVE_CUBIES = makeMoveCubies();

export function applyMove(cube: Cubie, move: number, out: Cubie): void {
  multiplyCubies(cube, MOVE_CUBIES[move], out);
}

export function applyMoveInPlace(cube: Cubie, move: number, scratch: Cubie): void {
  multiplyCubies(cube, MOVE_CUBIES[move], scratch);
  cube.copyFrom(scratch);
}

export function leftApplyMove(move: number, cube: Cubie, out: Cubie): void {
  multiplyCubies(MOVE_CUBIES[move], cube, out);
}

export function invertCubie(cube: Cubie): Cubie {
  const inv = new Cubie();
  for (let i = 0; i < 8; i++) {
    const piece = cube.cp[i];
    inv.cp[piece] = i;
    inv.co[piece] = (3 - cube.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    const piece = cube.ep[i];
    inv.ep[piece] = i;
    inv.eo[piece] = cube.eo[i];
  }
  return inv;
}

export function invertMoveSequence(moves: readonly number[]): number[] {
  const inverse = new Array<number>(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const move = moves[moves.length - 1 - i];
    inverse[i] = ((move / 3) | 0) * 3 + (2 - (move % 3));
  }
  return inverse;
}

export function faceletsOf(cube: Cubie): string {
  const out = new Array<string>(54);
  for (let face = 0; face < 6; face++) out[face * 9 + 4] = FACES[face];
  for (let slot = 0; slot < 8; slot++) {
    const colors = CORNER_COLORS[cube.cp[slot]];
    for (let n = 0; n < 3; n++) out[CORNER_SLOTS[slot][(n + cube.co[slot]) % 3]] = colors[n];
  }
  for (let slot = 0; slot < 12; slot++) {
    const colors = EDGE_COLORS[cube.ep[slot]];
    for (let n = 0; n < 2; n++) out[EDGE_SLOTS[slot][(n + cube.eo[slot]) & 1]] = colors[n];
  }
  return out.join('');
}

export function parseFacelets(text: string): Cubie | null {
  const s = text.trim();
  if (!/^[URFDLB]{54}$/.test(s)) return null;
  for (let face = 0; face < 6; face++) if (s[face * 9 + 4] !== FACES[face]) return null;
  const cube = new Cubie();
  let seenCorners = 0;
  for (let slot = 0; slot < 8; slot++) {
    let orientation = 0;
    while (orientation < 3 && s[CORNER_SLOTS[slot][orientation]] !== 'U' && s[CORNER_SLOTS[slot][orientation]] !== 'D') orientation++;
    if (orientation === 3) return null;
    const a = s[CORNER_SLOTS[slot][orientation]];
    const b = s[CORNER_SLOTS[slot][(orientation + 1) % 3]];
    const c = s[CORNER_SLOTS[slot][(orientation + 2) % 3]];
    let piece = -1;
    for (let j = 0; j < 8; j++) {
      if (CORNER_COLORS[j][0] === a && CORNER_COLORS[j][1] === b && CORNER_COLORS[j][2] === c) {
        piece = j;
        break;
      }
    }
    if (piece < 0 || (seenCorners & (1 << piece)) !== 0) return null;
    seenCorners |= 1 << piece;
    cube.cp[slot] = piece;
    cube.co[slot] = orientation;
  }
  let seenEdges = 0;
  for (let slot = 0; slot < 12; slot++) {
    const a = s[EDGE_SLOTS[slot][0]];
    const b = s[EDGE_SLOTS[slot][1]];
    let piece = -1;
    let orientation = 0;
    for (let j = 0; j < 12; j++) {
      if (EDGE_COLORS[j][0] === a && EDGE_COLORS[j][1] === b) {
        piece = j;
        break;
      }
      if (EDGE_COLORS[j][0] === b && EDGE_COLORS[j][1] === a) {
        piece = j;
        orientation = 1;
        break;
      }
    }
    if (piece < 0 || (seenEdges & (1 << piece)) !== 0) return null;
    seenEdges |= 1 << piece;
    cube.ep[slot] = piece;
    cube.eo[slot] = orientation;
  }
  return faceletsOf(cube) === s ? cube : null;
}

export const moveName = (move: number) => FACES[(move / 3) | 0] + ['', '2', "'"][move % 3];

export function formatMoves(moves: readonly number[]): string {
  return moves.map(moveName).join(' ');
}

export function parseMoveTokens(text: string): number[] | null {
  const moves: number[] = [];
  for (const token of text.trim().split(/\s+/)) {
    if (token === '') continue;
    const match = /^([URFDLB])([2']?)$/.exec(token);
    if (match === null) return null;
    moves.push(FACES.indexOf(match[1]) * 3 + (match[2] === '' ? 0 : match[2] === '2' ? 1 : 2));
  }
  return moves;
}

export function isSolved(cube: Cubie): boolean {
  for (let i = 0; i < 8; i++) if (cube.cp[i] !== i || cube.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (cube.ep[i] !== i || cube.eo[i] !== 0) return false;
  return true;
}
