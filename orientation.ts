import { Cubie, FACES, invertCubie, multiplyCubies } from './cubie.ts';

type Vec3 = [number, number, number];
type Mat3 = number[][];

export interface CubeFrame {
  stickerImage: Uint8Array;
  colorImage: Map<string, string>;
  colorSource: Map<string, string>;
}

const axisValues = [-1, 0, 1];

function stickerPosition(face: string, indexInFace: number): Vec3 {
  const row = (indexInFace / 3) | 0;
  const col = indexInFace % 3;
  const x = axisValues[col];
  const y = axisValues[row];
  if (face === 'U') return [x, 1, y];
  if (face === 'D') return [x, -1, -y];
  if (face === 'F') return [x, -y, 1];
  if (face === 'B') return [-x, -y, -1];
  if (face === 'R') return [1, -y, -x];
  return [-1, -y, x];
}

function stickerNormal(face: string): Vec3 {
  if (face === 'U') return [0, 1, 0];
  if (face === 'D') return [0, -1, 0];
  if (face === 'R') return [1, 0, 0];
  if (face === 'L') return [-1, 0, 0];
  if (face === 'F') return [0, 0, 1];
  return [0, 0, -1];
}

const vecKey = (v: Vec3) => `${v[0]},${v[1]},${v[2]}`;

function multiplyMatrixVector(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

function multiplyMatrices(a: Mat3, b: Mat3): Mat3 {
  const out: Mat3 = [];
  for (let r = 0; r < 3; r++) {
    out[r] = [];
    for (let c = 0; c < 3; c++) out[r][c] = a[r][0] * b[0][c] + a[r][1] * b[1][c] + a[r][2] * b[2][c];
  }
  return out;
}

function buildFrame(rotation: Mat3): CubeFrame {
  const positions: Vec3[] = new Array(54);
  const normals: Vec3[] = new Array(54);
  const byPair = new Map<string, number>();
  const faceByNormal = new Map<string, string>();
  for (let f = 0; f < 6; f++) {
    const face = FACES[f];
    for (let n = 0; n < 9; n++) {
      const index = f * 9 + n;
      positions[index] = stickerPosition(face, n);
      normals[index] = stickerNormal(face);
      byPair.set(vecKey(positions[index]) + '|' + vecKey(normals[index]), index);
    }
    faceByNormal.set(vecKey(stickerNormal(face)), face);
  }
  const stickerImage = new Uint8Array(54);
  const colorImage = new Map<string, string>();
  const colorSource = new Map<string, string>();
  for (let i = 0; i < 54; i++) {
    const movedPosition = multiplyMatrixVector(rotation, positions[i]);
    const movedNormal = multiplyMatrixVector(rotation, normals[i]);
    const image = byPair.get(vecKey(movedPosition) + '|' + vecKey(movedNormal));
    if (image === undefined) throw new Error('invalid cube rotation');
    stickerImage[i] = image;
  }
  for (const face of FACES) {
    const moved = multiplyMatrixVector(rotation, stickerNormal(face));
    const image = faceByNormal.get(vecKey(moved));
    if (image === undefined) throw new Error('invalid face rotation');
    colorImage.set(face, image);
    colorSource.set(image, face);
  }
  return { stickerImage, colorImage, colorSource };
}

const diagonalTurn: Mat3 = [
  [0, 0, 1],
  [1, 0, 0],
  [0, 1, 0],
];
const diagonalTwice = multiplyMatrices(diagonalTurn, diagonalTurn);
const diagonalThrice = multiplyMatrices(diagonalTurn, diagonalTwice);

export const URF_FRAMES: readonly CubeFrame[] = [buildFrame(diagonalThrice), buildFrame(diagonalTurn), buildFrame(diagonalTwice)];

const yawQuarter: Mat3 = [
  [0, 0, 1],
  [0, 1, 0],
  [-1, 0, 0],
];
const yawHalf = multiplyMatrices(yawQuarter, yawQuarter);
const yawThree = multiplyMatrices(yawQuarter, yawHalf);

export const YAW_FRAME = buildFrame(yawQuarter);
export const YAW_FRAMES: readonly CubeFrame[] = [
  buildFrame([
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]),
  YAW_FRAME,
  buildFrame(yawHalf),
  buildFrame(yawThree),
];

const YAW_CUBIE = new Cubie();
for (let i = 0; i < 4; i++) {
  YAW_CUBIE.cp[i] = (i + 1) & 3;
  YAW_CUBIE.cp[i + 4] = ((i + 1) & 3) + 4;
  YAW_CUBIE.ep[i] = (i + 1) & 3;
  YAW_CUBIE.ep[i + 4] = ((i + 1) & 3) + 4;
  YAW_CUBIE.ep[i + 8] = ((i + 1) & 3) + 8;
  YAW_CUBIE.eo[i + 8] = 1;
}
const YAW_CUBIE_INVERSE = invertCubie(YAW_CUBIE);
const yawScratch = new Cubie();

export function conjugateYaw(cube: Cubie, out: Cubie): void {
  multiplyCubies(YAW_CUBIE_INVERSE, cube, yawScratch);
  multiplyCubies(yawScratch, YAW_CUBIE, out);
}

export const YAW_MOVE_MAP = Uint8Array.from([0, 1, 2, 15, 16, 17, 3, 4, 5, 9, 10, 11, 6, 7, 8, 12, 13, 14]);

export function reorientFacelets(facelets: string, frame: CubeFrame): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 54; i++) out[frame.stickerImage[i]] = frame.colorImage.get(facelets[i])!;
  return out.join('');
}

export function moveToOriginalFrame(move: number, frame: CubeFrame): number {
  const orientedFace = FACES[(move / 3) | 0];
  const originalFace = frame.colorSource.get(orientedFace)!;
  return FACES.indexOf(originalFace) * 3 + (move % 3);
}

export function movesToOriginalFrame(moves: readonly number[], frame: CubeFrame): number[] {
  return moves.map((move) => moveToOriginalFrame(move, frame));
}
