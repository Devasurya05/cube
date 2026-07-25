import { InvalidAlgError } from './errors.js';
import type { Move, MoveBase, MoveSuffix } from './types.js';

const VALID_BASES: ReadonlySet<string> = new Set([
  'U',
  'D',
  'L',
  'R',
  'F',
  'B',
  'M',
  'E',
  'S',
  'x',
  'y',
  'z',
]);

function isMoveBase(s: string): s is MoveBase {
  return VALID_BASES.has(s);
}

/** Parses a whitespace-separated algorithm string per ARCHITECTURE.md §3.3. */
export function parseAlg(s: string): Move[] {
  const tokens = s
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0);
  if (tokens.length === 0) {
    throw new InvalidAlgError(s, 'empty token — algorithm string has no moves');
  }

  return tokens.map((token) => {
    const base = token[0]!;
    const rest = token.slice(1);

    if (!isMoveBase(base)) {
      throw new InvalidAlgError(
        token,
        `unknown move base "${base}" — only U, D, L, R, F, B, M, E, S, x, y, z are supported`,
      );
    }

    let suffix: MoveSuffix;
    if (rest === '') {
      suffix = undefined;
    } else if (rest === "'" || rest === '2') {
      suffix = rest;
    } else {
      throw new InvalidAlgError(
        token,
        `invalid suffix "${rest}" — slice moves, wide moves, and multi-layer notation are not supported (v1 grammar)`,
      );
    }

    return { base, suffix };
  });
}

export function formatAlg(moves: readonly Move[]): string {
  return moves.map((m) => m.base + (m.suffix ?? '')).join(' ');
}
