# Rubik's Cube solver

A deterministic, dependency-free Node 22 two-phase Rubik's Cube solver written for short half-turn-metric solutions under a shared ten-cube time budget.

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/verrysimatupang99/makefun-rubik-big-12070345/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/verrysimatupang99/makefun-rubik-big-12070345/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

## Design

- Fresh cubie-model implementation: facelet parsing and validation, exact cubie multiplication, coordinate indexing, and move replay are all in the entry.
- Two-phase Kociemba-style search over three cube reorientations and both inverse forms, with deterministic pre-move expansion and shorter-phase-one probes.
- Typed-array move and pruning tables built at startup; the search is bounded by deterministic node counters rather than wall-clock reads.
- Lazy endpoint reconstruction, early pruning-bound exits, and conditional orientation arithmetic keep the JavaScript search within the competition's one-CPU sandbox.
- Every search path is deterministic: no randomness, network access, native code, external files, or time-dependent behavior.
