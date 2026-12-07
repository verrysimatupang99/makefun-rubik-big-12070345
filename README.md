# Rubik's Cube solver

A deterministic, dependency-free Node 22 two-phase Rubik's Cube solver written for short half-turn-metric solutions under a shared ten-cube time budget.

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/verrysimatupang99/makefun-rubik-big-12070345/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/verrysimatupang99/makefun-rubik-big-12070345/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

## Design

- Fresh cubie-model implementation: facelet parsing and validation, exact cubie multiplication, coordinate indexing, and move replay are all in the entry.
- Two-phase Kociemba-style search over three cube reorientations and both inverse forms. The six orientations are raced as bounded independent searches rather than sharing one shallow frontier, which gives each orientation enough depth to expose short representations.
- Deterministic trailing-move expansion, shorter-phase-one probes, yaw-conjugate pruning, and quarter-turn switch variants at the phase boundary widen the set of solution shapes without relying on wall-clock time.
- Solutions are assembled with commutation-aware cancellation, so half-turn-metric length is charged after adjacent and opposite-face cleanup rather than after raw phase concatenation.
- Typed-array move tables and nibble-packed product pruning tables are generated exactly at startup. Phase-one tables are capped at their useful frontier, cutting initialization while preserving admissible lower bounds.
- Work is bounded by deterministic node and probe counters, never by clock reads: no randomness, network access, native code, external files, or time-dependent behavior.

## Verification

Practice-set score with the kit checker: **806,875**, passed 10/10, against **585,405** for the kit's house two-phase baseline measured in the same harness. One grader-style Node 22 run completed in **20.29 s** with **132 MiB** peak RSS in this container; repeated runs exit 0 and write byte-identical solutions. Solution strings were independently replayed on the parsed cubie model.
