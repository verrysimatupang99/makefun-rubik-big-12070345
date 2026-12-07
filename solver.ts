import { Cubie, MOVE_CUBIES, multiplyCubies } from './cubie.ts';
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

const NEXT_FACES = Array.from({ length: 7 }, (_, last) => {
  const faces: number[] = [];
  for (let face = 0; face < 6; face++) {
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

const MAX_PREMOVES = 20;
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
  private readonly preChain: Cubie[] = [];
  private readonly preMoveSequence: number[] = [];
  private readonly finalPremoves: number[] = new Array<number>(MAX_PREMOVES);
  private activeState: OrientedState | null = null;
  private activeMaxDep2 = 0;
  private activeExtra = 0;
  private activeAllowShorter = false;
  private best: number[] | null = null;
  private bestLabel = -1;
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
    return { moves: this.best, label: this.bestLabel, probes: this.probes, nodes: this.nodes };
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
      tables.sliceTwistPrune[twist * N_SLICE + slice],
      tables.sliceFlipPrune[flip * N_SLICE + slice],
      tables.twistFlipPrune[twist * N_FLIP + flip],
    );
  }

  private phase2Distance(cp: number, ep: number, sp: number, comb: number): number {
    const tables = this.tables;
    return Math.max(
      tables.cpMpPrune[cp * N_MPERM + sp],
      tables.epCombPrune[ep * N_COMB + comb],
      tables.epCombPrune[tables.epInverse[ep] * N_COMB + tables.cpInverseComb[cp]],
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
        this.searchPremoves(state, length1, MAX_PREMOVES, 6);
        if (this.stopped) break;
      }
    }
    return this.result();
  }

  private searchPremoves(state: OrientedState, length1: number, remainingPre: number, lastFace: number): void {
    if (this.stopped) return;
    const preLen = MAX_PREMOVES - remainingPre;
    const availablePhase1 = length1 - preLen;
    if (availablePhase1 >= 0) {
      const premoved = this.preChain[preLen];
      if (this.phase1Distance(flipOf(premoved), twistOf(premoved), sliceOf(premoved)) > availablePhase1) return;
    }
    if (remainingPre !== 0 && preLen + MIN_PHASE1_WITH_PREMOVE < length1) {
      const finalNext = remainingPre === 1 || preLen + 1 + MIN_PHASE1_WITH_PREMOVE >= length1;
      for (const face of NEXT_FACES[lastFace]) {
        for (let power = 0; power < 3; power++) {
          const move = face * 3 + power;
          if (finalNext && FINAL_PREMOVES[move] !== 1) continue;
          multiplyCubies(MOVE_CUBIES[move], this.preChain[preLen], this.preChain[preLen + 1]);
          this.preMoveSequence[preLen] = move;
          this.searchPremoves(state, length1, remainingPre - 1, face);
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
    this.runPhase1(state, cube, depth1, preLen, this.finalPremoves, maxDep2);
  }

  private runPhase1(state: OrientedState, cube: Cubie, depth1: number, extra: number, premoves: number[], maxDep2: number): void {
    this.phase1Root.copyFrom(cube);
    this.activeState = state;
    this.activeMaxDep2 = maxDep2;
    this.activeExtra = extra;
    this.activeAllowShorter = depth1 === MIN_PHASE1_WITH_PREMOVE && extra !== 0;
    const rootFlip = flipOf(cube);
    const rootTwist = twistOf(cube);
    const rootSlice = sliceOf(cube);
    this.phase1(0, depth1, rootFlip, rootTwist, rootSlice, 6, this.phase1Distance(rootFlip, rootTwist, rootSlice), premoves);
  }

  private phase1(
    depth: number,
    remaining: number,
    flip: number,
    twist: number,
    slice: number,
    lastFace: number,
    currentLower: number,
    premoves: number[],
  ): void {
    if (this.stopped || this.countNode()) return;
    if (flip === 0 && twist === 0 && slice === 0 && remaining < 5) {
      if (
        (remaining === 0 || this.activeAllowShorter) &&
        (depth === 0 || !IN_PHASE2[this.movePath[depth - 1]])
      ) {
        this.initPhase2(this.activeState!, depth, this.activeMaxDep2, this.activeExtra, premoves);
      }
      return;
    }
    if (remaining === 0) return;
    if (currentLower > remaining) return;
    const tables = this.tables;
    for (const face of NEXT_FACES[lastFace]) {
      for (let power = 0; power < 3; power++) {
        const move = face * 3 + power;
        const nextFlip = tables.flipMove[flip * 18 + move];
        const nextTwist = tables.twistMove[twist * 18 + move];
        const nextSlice = tables.sliceMove[slice * 18 + move];
        let lower = tables.sliceTwistPrune[nextTwist * N_SLICE + nextSlice];
        if (lower >= remaining) continue;
        const flipLower = tables.sliceFlipPrune[nextFlip * N_SLICE + nextSlice];
        if (flipLower > lower) lower = flipLower;
        if (lower >= remaining) continue;
        const twistFlipLower = tables.twistFlipPrune[nextTwist * N_FLIP + nextFlip];
        if (twistFlipLower > lower) lower = twistFlipLower;
        if (lower >= remaining) continue;
        this.movePath[depth] = move;
        this.phase1(depth + 1, remaining - 1, nextFlip, nextTwist, nextSlice, face, lower, premoves);
        if (this.stopped) return;
      }
    }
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
    const cp = cornerPermOf(end);
    const ep = udEdgePermOf(end);
    const sp = slicePermOf(end);
    const comb = cornerCombOf(end);
    const lower = this.phase2Distance(cp, ep, sp, comb);
    if (lower > maxDep2) return;
    for (let depth2 = maxDep2; depth2 >= lower; depth2--) {
      const leftOver = this.phase2(depth2, cp, ep, sp, comb, lastFace, 0);
      if (this.stopped) return;
      if (leftOver < 0) return;
      const used = depth2 - leftOver;
      const total = depth1 + used + extra;
      if (total < this.solutionLength) {
        const moves = new Array<number>(total);
        for (let i = 0; i < depth1; i++) moves[i] = this.movePath[i];
        for (let i = 0; i < used; i++) moves[depth1 + i] = this.phase2Path[i];
        for (let i = 0; i < extra; i++) moves[depth1 + used + i] = premoves[i];
        this.best = moves;
        this.bestLabel = state.label;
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
      let lower = tables.cpMpPrune[nextCp * N_MPERM + nextSp];
      if (lower >= remaining) continue;
      const directLower = tables.epCombPrune[nextEp * N_COMB + nextComb];
      if (directLower > lower) lower = directLower;
      if (lower >= remaining) continue;
      const inverseLower = tables.epCombPrune[tables.epInverse[nextEp] * N_COMB + tables.cpInverseComb[nextCp]];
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
