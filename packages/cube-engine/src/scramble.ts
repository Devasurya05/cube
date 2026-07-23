import { parseAlg } from './alg.js';
import caseDataJson from './caseData.json' with { type: 'json' };
import { invertAlg } from './moves.js';
import { createRng } from './prng.js';
import type { Move, MoveBase, ScrambleOptions } from './types.js';

interface CaseEntry {
  readonly id: string;
  readonly type: string;
  readonly alg: string;
}
const caseData = caseDataJson as readonly CaseEntry[];

const FACE_MOVES: readonly MoveBase[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const AXIS_OF: Record<string, number> = { U: 0, D: 0, L: 1, R: 1, F: 2, B: 2 };
const SUFFIXES: ReadonlyArray<Move['suffix']> = [undefined, "'", '2'];

const DEFAULT_RANDOM_MOVE_LENGTH = 25;

function randomMoveScramble(length: number, seed: number): Move[] {
  const rng = createRng(seed);
  const moves: Move[] = [];
  let lastFace: MoveBase | null = null;
  let lastAxis: number | null = null;
  let axisRun = 0;

  for (let i = 0; i < length; i++) {
    let face: MoveBase;
    do {
      face = FACE_MOVES[rng.nextInt(FACE_MOVES.length)]!;
    } while (face === lastFace || (AXIS_OF[face] === lastAxis && axisRun >= 2));

    const suffix = SUFFIXES[rng.nextInt(SUFFIXES.length)]!;
    moves.push({ base: face, suffix });

    axisRun = AXIS_OF[face] === lastAxis ? axisRun + 1 : 1;
    lastAxis = AXIS_OF[face]!;
    lastFace = face;
  }

  return moves;
}

function caseScramble(caseId: string, seed: number): Move[] {
  const entry = caseData.find((c) => c.id === caseId);
  if (!entry) {
    throw new Error(`unknown case id "${caseId}"`);
  }

  const rng = createRng(seed);
  const preAuf = rng.nextInt(4);
  const postAuf = rng.nextInt(4);
  const inverted = invertAlg(parseAlg(entry.alg));

  const uMove: Move = { base: 'U', suffix: undefined };
  return [...Array(preAuf).fill(uMove), ...inverted, ...Array(postAuf).fill(uMove)];
}

/** Deterministic by seed — same seed always yields the same scramble. */
export function generateScramble(opts: ScrambleOptions): Move[] {
  if (opts.type === 'random-move') {
    return randomMoveScramble(opts.length ?? DEFAULT_RANDOM_MOVE_LENGTH, opts.seed);
  }
  return caseScramble(opts.caseId, opts.seed);
}
