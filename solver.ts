import { Cubie, MOVE_CUBIES, multiplyCubies } from './cubie.ts';
import { YAW_MOVE_MAP, conjugateYaw } from './orientation.ts';
import {
  IN_PHASE2,
  N_COMB,
  N_FLIP,
  N_MPERM,
  N_SLICE,
  PHASE2_MOVES,
  cornerCombOf,
  cornerPermOf,
  flipOf,
  sliceOf,
  slicePermOf,
  solverTables,
  twistOf,
  udEdgePermOf,
} from './tables.ts';
import type { SolverTables } from './tables.ts';

export interface SearchInput {
  cube: Cubie;
  label: number;
  premoves?: number[];
}

export interface SearchResult {
  moves: number[] | null;
  label: number;
  probes: number;
  nodes: number;
  depth1?: number;
  depth2?: number;
  premoves?: number;
}

interface OrientedState {
  cube: Cubie;
  label: number;
  premoves: number[];
  extra: number;
  flip: number;
  twist: number;
  slice: number;
}

function pruning(table: Uint8Array, index: number): number {
  return (table[index >> 1] >>> ((index & 1) << 2)) & 15;
}

const NEXT_FACES = Array.from({ length: 7 }, (_, last) => {
  const faces: number[] = [];
  for (const face of [0, 2, 4, 1, 3, 5]) {
    if (last !== 6 && (face === last || face === last - 3)) continue;
    faces.push(face);
  }
  return faces;
});

const NEXT_PHASE2 = Array.from({ length: 7 }, (_, last) => {
  const moves: number[] = [];
  for (const move of PHASE2_MOVES) {
    const face = (move / 3) | 0;
    if (last !== 6 && (face === last || face === last - 3)) continue;
    moves.push(move);
  }
  return moves;
});

function invertQuarterMove(move: number): number {
  return ((move / 3) | 0) * 3 + (2 - (move % 3));
}

function appendCanonicalMove(moves: number[], move: number): void {
  if (moves.length === 0) {
    moves.push(move);
    return;
  }
  const face = (move / 3) | 0;
  const lastFace = (moves[moves.length - 1] / 3) | 0;
  if (face === lastFace) {
    const power = (move % 3 + moves[moves.length - 1] % 3 + 1) % 4;
    if (power === 3) moves.pop();
    else moves[moves.length - 1] = face * 3 + power;
    return;
  }
  if (moves.length > 1 && face % 3 === lastFace % 3 && face === ((moves[moves.length - 2] / 3) | 0)) {
    const power = (move % 3 + moves[moves.length - 2] % 3 + 1) % 4;
    if (power === 3) {
      moves[moves.length - 2] = moves[moves.length - 1];
      moves.pop();
    } else {
      moves[moves.length - 2] = face * 3 + power;
    }
    return;
  }
  moves.push(move);
}

const MAX_PREMOVES = 8;
const MIN_PHASE1_WITH_PREMOVE = 7;
const FINAL_PREMOVES = new Uint8Array(18);
for (const move of [3, 6, 12, 15]) FINAL_PREMOVES[move] = 1;

export class TwoPhaseSearch {
  private readonly tables: SolverTables;
  private readonly states: OrientedState[] = [];
  private readonly movePath = new Int32Array(48);
  private readonly phase2Path = new Int32Array(48);
  private readonly chain: Cubie[] = [];
  private readonly phase1Root = new Cubie();
  private readonly phase1ConjugateRoot = new Cubie();
  private readonly switchScratchA = new Cubie();
  private readonly switchScratchB = new Cubie();
  private readonly preChain: Cubie[] = [];
  private readonly preMoveSequence: number[] = [];
  private readonly finalPremoves: number[] = new Array<number>(MAX_PREMOVES);
  private activeState: OrientedState | null = null;
  private activeMaxDep2 = 0;
  private activeExtra = 0;
  private activeAllowShorter = false;
  private readonly premoveCoordinates = new Map<number, number>();
  private best: number[] | null = null;
  private bestLabel = -1;
  private bestDepth1 = -1;
  private bestDepth2 = -1;
  private bestPremoves = 0;
  private solutionLength: number;
  private probes = 0;
  private nodes = 0;
  private stopped = false;
  private readonly probeMax: number;
  private readonly probeMin: number;
  private readonly nodeMax: number;
  private readonly targetLength: number;

  constructor(inputs: SearchInput[], maxDepth = 21, probeMax = 100000, probeMin = 0, nodeMax = Infinity, targetLength = 0) {
    this.tables = solverTables();
    this.solutionLength = maxDepth + 1;
    this.probeMax = probeMax;
    this.probeMin = Math.min(probeMin, probeMax);
    this.nodeMax = nodeMax;
    this.targetLength = targetLength;
    for (const input of inputs) {
      const premoves = input.premoves ?? [];
      this.states.push({
        cube: input.cube,
        label: input.label,
        premoves,
        extra: premoves.length,
        flip: flipOf(input.cube),
        twist: twistOf(input.cube),
        slice: sliceOf(input.cube),
      });
    }
    for (let i = 0; i < 40; i++) this.chain.push(new Cubie());
    for (let i = 0; i <= MAX_PREMOVES; i++) this.preChain.push(new Cubie());
  }

  result(): SearchResult {
    return {
      moves: this.best,
      label: this.bestLabel,
      probes: this.probes,
      nodes: this.nodes,
      depth1: this.bestDepth1,
      depth2: this.bestDepth2,
      premoves: this.bestPremoves,
    };
  }

  private countNode(): boolean {
    this.nodes++;
    if (this.nodes > this.nodeMax) {
      this.stopped = true;
      return true;
    }
    return false;
  }

  private phase1Distance(flip: number, twist: number, slice: number): number {
    const tables = this.tables;
    return Math.max(
      pruning(tables.sliceTwistPrune, twist * N_SLICE + slice),
      pruning(tables.sliceFlipPrune, flip * N_SLICE + slice),
      pruning(tables.twistFlipPrune, twist * N_FLIP + flip),
    );
  }

  private phase2Distance(cp: number, ep: number, sp: number, comb: number): number {
    const tables = this.tables;
    return Math.max(
      pruning(tables.cpMpPrune, cp * N_MPERM + sp),
      pruning(tables.epCombPrune, ep * N_COMB + comb),
      pruning(tables.epCombPrune, tables.epInverse[ep] * N_COMB + tables.cpInverseComb[cp]),
    );
  }

  private probeLimitReached(): boolean {
    if (this.best !== null && this.best.length <= this.targetLength) return true;
    return this.probes >= (this.best === null ? this.probeMax : this.probeMin);
  }

  search(): SearchResult {
    for (let length1 = 0; length1 < this.solutionLength && !this.stopped; length1++) {
      for (const state of this.states) {
        this.preChain[0].copyFrom(state.cube);
        this.searchPremoves(state, length1, MAX_PREMOVES, 6, 0);
        if (this.stopped) break;
      }
    }
    return this.result();
  }

  private premoveCoordKey(cube: Cubie): number {
    return (flipOf(cube) << 21) | (twistOf(cube) << 9) | sliceOf(cube);
  }

  private unpackPremoveCoord(packed: number): [number, number, number] {
    return [(packed >>> 21) & 2047, (packed >>> 9) & 4095, packed & 511];
  }

  private searchPremoves(state: OrientedState, length1: number, remainingPre: number, lastFace: number, key: number): void {
    if (this.stopped) return;
    const preLen = MAX_PREMOVES - remainingPre;
    const availablePhase1 = length1 - preLen;
    let rootFlip = -1;
    let rootTwist = -1;
    let rootSlice = -1;
    if (availablePhase1 >= 0) {
      const packed = this.premoveCoordinates.get(key);
      if (packed === undefined) {
        const premoved = this.preChain[preLen];
        rootFlip = flipOf(premoved);
        rootTwist = twistOf(premoved);
        rootSlice = sliceOf(premoved);
        this.premoveCoordinates.set(key, (rootFlip << 21) | (rootTwist << 9) | rootSlice);
      } else {
        [rootFlip, rootTwist, rootSlice] = this.unpackPremoveCoord(packed);
      }
      if (this.phase1Distance(rootFlip, rootTwist, rootSlice) > availablePhase1) return;
    }
    if (remainingPre !== 0 && preLen + MIN_PHASE1_WITH_PREMOVE < length1) {
      const finalNext = remainingPre === 1 || preLen + 1 + MIN_PHASE1_WITH_PREMOVE >= length1;
      for (const face of NEXT_FACES[lastFace]) {
        for (let power = 0; power < 3; power++) {
          const move = face * 3 + power;
          if (finalNext && FINAL_PREMOVES[move] !== 1) continue;
          multiplyCubies(MOVE_CUBIES[move], this.preChain[preLen], this.preChain[preLen + 1]);
          this.preMoveSequence[preLen] = move;
          this.searchPremoves(state, length1, remainingPre - 1, face, key * 19 + move + 1);
          if (this.stopped) return;
        }
      }
    }

    const lastMove = preLen === 0 ? -1 : this.preMoveSequence[preLen - 1];
    if (preLen !== 0 && FINAL_PREMOVES[lastMove] !== 1) return;
    const depth1 = length1 - preLen;
    if (depth1 < 0) return;
    const cube = this.preChain[preLen];
    const maxDep2 = Math.min(12, this.solutionLength - length1 - 1);
    if (maxDep2 < 0) return;
    for (let i = 0; i < preLen; i++) this.finalPremoves[i] = this.preMoveSequence[preLen - 1 - i];
    this.runPhase1(state, cube, depth1, preLen, this.finalPremoves, maxDep2, rootFlip, rootTwist, rootSlice);
  }

  private runPhase1(state: OrientedState, cube: Cubie, depth1: number, extra: number, premoves: number[], maxDep2: number, knownFlip = -1, knownTwist = -1, knownSlice = -1): void {
    this.phase1Root.copyFrom(cube);
    this.activeState = state;
    this.activeMaxDep2 = maxDep2;
    this.activeExtra = extra;
    this.activeAllowShorter = depth1 === MIN_PHASE1_WITH_PREMOVE && extra !== 0;
    const rootFlip = knownFlip >= 0 ? knownFlip : flipOf(cube);
    const rootTwist = knownTwist >= 0 ? knownTwist : twistOf(cube);
    const rootSlice = knownSlice >= 0 ? knownSlice : sliceOf(cube);
    conjugateYaw(cube, this.phase1ConjugateRoot);
    const rootConjugateFlip = flipOf(this.phase1ConjugateRoot);
    const rootConjugateTwist = twistOf(this.phase1ConjugateRoot);
    const rootLower = Math.max(
      this.phase1Distance(rootFlip, rootTwist, rootSlice),
      pruning(this.tables.twistFlipPrune, rootConjugateTwist * N_FLIP + rootConjugateFlip),
    );
    this.phase1(0, depth1, rootFlip, rootTwist, rootSlice, rootConjugateFlip, rootConjugateTwist, 6, rootLower, premoves);
  }

  private phase1(
    depth: number,
    remaining: number,
    flip: number,
    twist: number,
    slice: number,
    conjugateFlip: number,
    conjugateTwist: number,
    lastFace: number,
    currentLower: number,
    premoves: number[],
  ): number {
    if (this.stopped || this.countNode()) return 0;
    if (flip === 0 && twist === 0 && slice === 0 && remaining < 5) {
      if (
        (remaining === 0 || this.activeAllowShorter) &&
        (depth === 0 || !IN_PHASE2[this.movePath[depth - 1]])
      ) {
        this.initPhase2(this.activeState!, depth, this.activeMaxDep2, this.activeExtra, premoves);
        return this.stopped ? 0 : 2;
      }
      return 1;
    }
    if (remaining === 0) return 1;
    if (currentLower > remaining) return 1;
    const tables = this.tables;
    for (const face of NEXT_FACES[lastFace]) {
      for (let power = 0; power < 3; power++) {
        const move = face * 3 + power;
        const nextFlip = tables.flipMove[flip * 18 + move];
        const nextTwist = tables.twistMove[twist * 18 + move];
        const nextSlice = tables.sliceMove[slice * 18 + move];
        let lower = pruning(tables.sliceTwistPrune, nextTwist * N_SLICE + nextSlice);
        if (lower >= remaining) continue;
        const flipLower = pruning(tables.sliceFlipPrune, nextFlip * N_SLICE + nextSlice);
        if (flipLower > lower) lower = flipLower;
        if (lower >= remaining) continue;
        const twistFlipLower = pruning(tables.twistFlipPrune, nextTwist * N_FLIP + nextFlip);
        if (twistFlipLower > lower) lower = twistFlipLower;
        if (lower >= remaining) continue;
        const conjugateMove = YAW_MOVE_MAP[move];
        const nextConjugateFlip = tables.flipMove[conjugateFlip * 18 + conjugateMove];
        const nextConjugateTwist = tables.twistMove[conjugateTwist * 18 + conjugateMove];
        const conjugateLower = pruning(tables.twistFlipPrune, nextConjugateTwist * N_FLIP + nextConjugateFlip);
        if (conjugateLower > lower) lower = conjugateLower;
        if (lower >= remaining) {
          if (lower > remaining) break;
          continue;
        }
        this.movePath[depth] = move;
        const childStatus = this.phase1(depth + 1, remaining - 1, nextFlip, nextTwist, nextSlice, nextConjugateFlip, nextConjugateTwist, face, lower, premoves);
        if (childStatus === 0) return 0;
        if (childStatus >= 2) break;
        if (this.stopped) return 0;
      }
    }
    return 1;
  }

  private initPhase2(state: OrientedState, depth1: number, maxDep2: number, extra: number, premoves: number[]): void {
    let end = this.chain[0];
    let scratch = this.chain[1];
    end.copyFrom(this.phase1Root);
    for (let i = 0; i < depth1; i++) {
      multiplyCubies(end, MOVE_CUBIES[this.movePath[i]], scratch);
      const swap = end;
      end = scratch;
      scratch = swap;
    }
    const lastFace = depth1 === 0 ? 6 : (this.movePath[depth1 - 1] / 3) | 0;
    this.probePhase2(state, depth1, maxDep2, extra, premoves, end, lastFace);
  }

  private probePhase2(state: OrientedState, depth1: number, maxDep2: number, extra: number, premoves: number[], end: Cubie, lastFace: number): void {
    if (this.probeLimitReached()) {
      this.stopped = true;
      return;
    }
    this.probes++;
    const canSwitchLast = depth1 > 0 && this.movePath[depth1 - 1] % 3 !== 1;
    const canSwitchPre = extra > 0 && premoves[0] % 3 !== 1;
    const variants: readonly (readonly [boolean, boolean])[] = [
      [false, false],
      [true, false],
      [true, true],
      [false, true],
    ];
    for (const [switchLast, switchPre] of variants) {
      if ((switchLast && !canSwitchLast) || (switchPre && !canSwitchPre)) continue;
      let probeCube = end;
      if (switchLast) {
        const lastMove = this.movePath[depth1 - 1];
        const half = ((lastMove / 3) | 0) * 3 + 1;
        multiplyCubies(probeCube, MOVE_CUBIES[half], this.switchScratchA);
        probeCube = this.switchScratchA;
      }
      if (switchPre) {
        const half = ((premoves[0] / 3) | 0) * 3 + 1;
        multiplyCubies(MOVE_CUBIES[half], probeCube, this.switchScratchB);
        probeCube = this.switchScratchB;
      }
      const cp = cornerPermOf(probeCube);
      const ep = udEdgePermOf(probeCube);
      const sp = slicePermOf(probeCube);
      const comb = cornerCombOf(probeCube);
      this.searchPhase2Variant(state, depth1, maxDep2, extra, premoves, lastFace, cp, ep, sp, comb, switchLast, switchPre);
      if (this.stopped) return;
    }
  }

  private searchPhase2Variant(
    state: OrientedState,
    depth1: number,
    maxDep2: number,
    extra: number,
    premoves: number[],
    lastFace: number,
    cp: number,
    ep: number,
    sp: number,
    comb: number,
    switchLast: boolean,
    switchPre: boolean,
  ): void {
    const lower = this.phase2Distance(cp, ep, sp, comb);
    if (lower > maxDep2) return;
    for (let depth2 = maxDep2; depth2 >= lower; depth2--) {
      const leftOver = this.phase2(depth2, cp, ep, sp, comb, lastFace, 0, lower);
      if (this.stopped) return;
      if (leftOver < 0) return;
      const used = depth2 - leftOver;
      const moves: number[] = [];
      for (let i = 0; i < depth1; i++) {
        const move = this.movePath[i];
        appendCanonicalMove(moves, switchLast && i === depth1 - 1 ? invertQuarterMove(move) : move);
      }
      for (let i = 0; i < used; i++) appendCanonicalMove(moves, this.phase2Path[i]);
      for (let i = 0; i < extra; i++) {
        const move = premoves[i];
        appendCanonicalMove(moves, switchPre && i === 0 ? invertQuarterMove(move) : move);
      }
      const total = moves.length;
      if (total < this.solutionLength) {
        this.best = moves;
        this.bestLabel = state.label;
        this.bestDepth1 = depth1;
        this.bestDepth2 = used;
        this.bestPremoves = extra;
        this.solutionLength = total;
      }
      depth2 = used;
      if (this.probeMin === 0 && this.best !== null) {
        this.stopped = true;
        return;
      }
    }
  }

  private phase2(
    remaining: number,
    cp: number,
    ep: number,
    sp: number,
    comb: number,
    lastFace: number,
    depth: number,
    currentLower: number,
  ): number {
    if (this.stopped || this.countNode()) return -1;
    if (cp === 0 && ep === 0 && sp === 0) return remaining;
    if (remaining === 0) return -1;
    if (currentLower > remaining) return -1;
    const tables = this.tables;
    for (const move of NEXT_PHASE2[lastFace]) {
      const nextCp = tables.cpMove[cp * 18 + move];
      const nextEp = tables.epMove[ep * 18 + move];
      const nextSp = tables.spMove[sp * 18 + move];
      const nextComb = tables.combMove[comb * 18 + move];
      let lower = pruning(tables.cpMpPrune, nextCp * N_MPERM + nextSp);
      if (lower >= remaining) continue;
      const directLower = pruning(tables.epCombPrune, nextEp * N_COMB + nextComb);
      if (directLower > lower) lower = directLower;
      if (lower >= remaining) continue;
      const inverseLower = pruning(tables.epCombPrune, tables.epInverse[nextEp] * N_COMB + tables.cpInverseComb[nextCp]);
      if (inverseLower > lower) lower = inverseLower;
      if (lower >= remaining) continue;
      const answer = this.phase2(remaining - 1, nextCp, nextEp, nextSp, nextComb, (move / 3) | 0, depth + 1, lower);
      if (answer >= 0) {
        this.phase2Path[depth] = move;
        return answer;
      }
      if (this.stopped) return -1;
    }
    return -1;
  }
}

export function searchInputs(inputs: SearchInput[], maxDepth = 21, probeMax = 100000, probeMin = 0, nodeMax = Infinity, targetLength = 0): SearchResult {
  return new TwoPhaseSearch(inputs, maxDepth, probeMax, probeMin, nodeMax, targetLength).search();
}
