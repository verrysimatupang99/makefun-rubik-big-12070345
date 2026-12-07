import { invertCubie, invertMoveSequence, parseFacelets } from './cubie.ts';
import { URF_FRAMES, movesToOriginalFrame, reorientFacelets } from './orientation.ts';
import { searchInputs } from './solver.ts';
import type { SearchInput } from './solver.ts';

export interface SolveReport {
  moves: number[] | null;
  label: number;
  probes: number;
  nodes: number;
  depth1?: number;
  depth2?: number;
  premoves?: number;
}

export interface OrientedInput extends SearchInput {
  axis: number;
  inverse: boolean;
}

export function orientedInputs(facelets: string): OrientedInput[] {
  const inputs: OrientedInput[] = [];
  for (const inverse of [false, true]) {
    for (let axis = 0; axis < 3; axis++) {
      const rotated = reorientFacelets(facelets, URF_FRAMES[axis]);
      let cube = parseFacelets(rotated);
      if (cube === null) throw new Error('cube.txt names no cube');
      if (inverse) cube = invertCubie(cube);
      inputs.push({ cube, label: (inverse ? 3 : 0) + axis, axis, inverse });
    }
  }
  return inputs;
}

export function unorientSolution(moves: readonly number[], label: number, facelets: string): number[] {
  const inverse = label >= 3;
  const axis = label % 3;
  const oriented = inverse ? invertMoveSequence(moves) : moves.slice();
  return movesToOriginalFrame(oriented, URF_FRAMES[axis]);
}

export function solveFacelets(
  facelets: string,
  probeMax = 100000,
  probeMin = 0,
  maxDepth = 21,
  nodeMax = Infinity,
  targetLength = 0,
): SolveReport {
  const inputs = orientedInputs(facelets);
  const perAxisNodes = Math.ceil(nodeMax / inputs.length);
  let bestMoves: number[] | null = null;
  let bestLabel = -1;
  let probes = 0;
  let nodes = 0;
  let depth1 = -1;
  let depth2 = -1;
  let premoves = 0;
  for (const input of inputs) {
    const result = searchInputs([input], maxDepth, probeMax, probeMin, perAxisNodes, targetLength);
    probes += result.probes;
    nodes += result.nodes;
    if (result.moves !== null && (bestMoves === null || result.moves.length < bestMoves.length)) {
      bestMoves = result.moves;
      bestLabel = result.label;
      depth1 = result.depth1 ?? -1;
      depth2 = result.depth2 ?? -1;
      premoves = result.premoves ?? 0;
    }
    if (bestMoves !== null && bestMoves.length <= targetLength) break;
  }
  if (bestMoves === null) return { moves: null, label: bestLabel, probes, nodes };
  return {
    moves: unorientSolution(bestMoves, bestLabel, facelets),
    label: bestLabel,
    probes,
    nodes,
    depth1,
    depth2,
    premoves,
  };
}
