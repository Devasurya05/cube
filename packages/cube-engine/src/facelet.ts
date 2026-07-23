import { FACE_ORDER } from './faceGrid.js';
import { InvalidStateError } from './errors.js';
import { CENTER_SLOTS, CORNER_NAMES, CORNER_SLOTS, EDGE_NAMES, EDGE_SLOTS } from './slots.js';
import type { CubeState } from './types.js';

function sameCharSet(observed: readonly string[], home: string): boolean {
  const homeChars = home.split('');
  if (observed.length !== homeChars.length) return false;
  const sortedObserved = [...observed].sort();
  const sortedHome = homeChars.sort();
  return sortedObserved.every((c, i) => c === sortedHome[i]);
}

/** 54-char facelet string: faces U,R,F,D,L,B, each row-major top-left to bottom-right. */
export function serialize(state: CubeState): string {
  const out = new Array<string>(54);

  CORNER_SLOTS.forEach((slot, i) => {
    const home = CORNER_NAMES[state.cp[i]!]!;
    const o = state.co[i]!;
    slot.facelets.forEach((facelet, j) => {
      out[facelet] = home[(j - o + 3) % 3]!;
    });
  });

  EDGE_SLOTS.forEach((slot, i) => {
    const home = EDGE_NAMES[state.ep[i]!]!;
    const o = state.eo[i]!;
    slot.facelets.forEach((facelet, j) => {
      out[facelet] = home[(j - o + 2) % 2]!;
    });
  });

  CENTER_SLOTS.forEach((slot, i) => {
    out[slot.facelets[0]!] = FACE_ORDER[state.cc[i]!]!;
  });

  return out.join('');
}

/**
 * Structural facelet -> cubie decode (per-slot color matching only — does
 * NOT check permutation parity or twist/flip-sum reachability; that is
 * layered on top by the public `deserialize`). Used internally by move
 * application, where the input is always derived from an already-valid
 * state and is trusted by construction.
 */
export function decodeFacelets(facelets: string): CubeState {
  const cp: number[] = [];
  const co: number[] = [];
  for (const slot of CORNER_SLOTS) {
    const observed = slot.facelets.map((f) => facelets[f]!);
    const k = CORNER_NAMES.findIndex((name) => sameCharSet(observed, name));
    if (k === -1) {
      throw new Error(`invalid corner facelet combination: ${observed.join('')}`);
    }
    const home = CORNER_NAMES[k]!;
    const o = (3 - home.indexOf(observed[0]!)) % 3;
    const consistent = observed.every((c, j) => home[(j - o + 3) % 3] === c);
    if (!consistent) {
      throw new Error(`corner facelets are not a valid rotation: ${observed.join('')}`);
    }
    cp.push(k);
    co.push(o);
  }

  const ep: number[] = [];
  const eo: number[] = [];
  for (const slot of EDGE_SLOTS) {
    const observed = slot.facelets.map((f) => facelets[f]!);
    const k = EDGE_NAMES.findIndex((name) => sameCharSet(observed, name));
    if (k === -1) {
      throw new Error(`invalid edge facelet combination: ${observed.join('')}`);
    }
    const home = EDGE_NAMES[k]!;
    const o = (2 - home.indexOf(observed[0]!)) % 2;
    ep.push(k);
    eo.push(o);
  }

  const cc: number[] = CENTER_SLOTS.map((slot) =>
    (FACE_ORDER as readonly string[]).indexOf(facelets[slot.facelets[0]!]!),
  );

  return { cp, co, ep, eo, cc };
}

function isPermutationOf(arr: readonly number[], length: number): boolean {
  if (arr.length !== length) return false;
  const seen = new Set(arr);
  return seen.size === length && arr.every((v) => v >= 0 && v < length);
}

/** 0 = even, 1 = odd — via cycle decomposition (each length-L cycle is L-1 transpositions). */
function permutationParity(perm: readonly number[]): 0 | 1 {
  const visited = new Array(perm.length).fill(false) as boolean[];
  let transpositions = 0;
  for (let start = 0; start < perm.length; start++) {
    if (visited[start]) continue;
    let cycleLength = 0;
    let i = start;
    while (!visited[i]) {
      visited[i] = true;
      i = perm[i]!;
      cycleLength++;
    }
    transpositions += cycleLength - 1;
  }
  return (transpositions % 2) as 0 | 1;
}

/**
 * Parse a 54-char facelet string into a `CubeState`, rejecting malformed
 * or physically unreachable input: wrong length/characters, a facelet
 * combination that doesn't identify a real corner/edge, a corner shown in
 * a mirrored (non-rotational) arrangement, a non-permutation cp/ep, a
 * corner/edge permutation parity mismatch, a corner twist sum not
 * divisible by 3, or an edge flip sum not divisible by 2.
 */
export function deserialize(facelets: string): CubeState {
  if (facelets.length !== 54) {
    throw new InvalidStateError(`facelet string must be 54 characters, got ${facelets.length}`);
  }
  const validChars = new Set(FACE_ORDER as readonly string[]);
  for (const c of facelets) {
    if (!validChars.has(c)) {
      throw new InvalidStateError(`invalid facelet character "${c}" (expected one of U,R,F,D,L,B)`);
    }
  }
  for (const face of FACE_ORDER) {
    const count = facelets.split('').filter((c) => c === face).length;
    if (count !== 9) {
      throw new InvalidStateError(`face "${face}" appears ${count} times, expected 9`);
    }
  }

  let state: CubeState;
  try {
    state = decodeFacelets(facelets);
  } catch (e) {
    throw new InvalidStateError((e as Error).message);
  }

  if (!isPermutationOf(state.cp, 8)) {
    throw new InvalidStateError('corner permutation is not a valid rearrangement of the 8 corners');
  }
  if (!isPermutationOf(state.ep, 12)) {
    throw new InvalidStateError('edge permutation is not a valid rearrangement of the 12 edges');
  }
  if (!isPermutationOf(state.cc, 6)) {
    throw new InvalidStateError('center permutation is not a valid rearrangement of the 6 centers');
  }

  // Reachability parity check across all three piece groups, not just
  // corners/edges: because the v1 grammar includes whole-cube rotations
  // (x/y/z) that also permute the 6 centers against fixed world-space
  // slots, the combined 26-piece permutation (corners + edges + centers)
  // must be even overall — corner-turn-only theory's "corner parity must
  // equal edge parity" is the special case of this where centers never
  // move. Confirmed empirically: a lone `x`/`y`/`z` from solved is corner
  // parity even, edge parity odd, center parity odd (even XOR odd XOR odd
  // = even), which the 2-way check incorrectly rejected as unreachable.
  const combinedParity =
    permutationParity(state.cp) ^ permutationParity(state.ep) ^ permutationParity(state.cc);
  if (combinedParity !== 0) {
    throw new InvalidStateError(
      'corner/edge/center permutation parity is odd overall — unreachable state',
    );
  }

  const cornerTwistSum = state.co.reduce((a, b) => a + b, 0);
  if (cornerTwistSum % 3 !== 0) {
    throw new InvalidStateError(`corner orientation sum ${cornerTwistSum} is not divisible by 3`);
  }

  const edgeFlipSum = state.eo.reduce((a, b) => a + b, 0);
  if (edgeFlipSum % 2 !== 0) {
    throw new InvalidStateError(`edge orientation sum ${edgeFlipSum} is not divisible by 2`);
  }

  return state;
}
