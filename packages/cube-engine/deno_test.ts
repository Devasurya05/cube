// Deno compatibility smoke test (ARCHITECTURE.md §3.1 / ROADMAP.md Phase 1):
// proves the *built* package runs unmodified under Deno, ahead of Phase 5
// importing it into a Supabase Edge Function. Run against dist/ (not src/)
// so it exercises exactly what an Edge Function would import. Not a
// re-implementation of the Vitest suite — that suite is the source of
// truth for correctness; this only guards platform compatibility.
import {
  applyAlg,
  createSolvedState,
  deserialize,
  formatAlg,
  generateScramble,
  invertAlg,
  isSolved,
  parseAlg,
  serialize,
  validateAttempt,
} from './dist/index.js';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`assertion failed: ${message}`);
  }
}

const SOLVED_FACELETS = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

Deno.test('createSolvedState serializes to the documented solved string', () => {
  assert(serialize(createSolvedState()) === SOLVED_FACELETS, 'solved facelet string mismatch');
});

Deno.test('scramble -> solve -> isSolved round trip', () => {
  const scramble = generateScramble({ type: 'random-move', seed: 7, length: 20 });
  const scrambled = applyAlg(createSolvedState(), scramble);
  assert(!isSolved(scrambled), 'scrambled state should not be solved');
  const solved = applyAlg(scrambled, invertAlg(scramble));
  assert(isSolved(solved), 'applying the inverse scramble should solve the cube');
});

Deno.test('deserialize(serialize(state)) round-trips a scrambled state', () => {
  const scramble = generateScramble({ type: 'random-move', seed: 11, length: 15 });
  const state = applyAlg(createSolvedState(), scramble);
  const roundTripped = deserialize(serialize(state));
  assert(JSON.stringify(roundTripped) === JSON.stringify(state), 'round trip mismatch');
});

Deno.test('parseAlg throws on an unsupported wide move', () => {
  let threw = false;
  try {
    parseAlg('Rw');
  } catch {
    threw = true;
  }
  assert(threw, 'parseAlg should throw on "Rw"');
});

Deno.test('validateAttempt accepts a synthetic valid attempt', () => {
  const scramble = generateScramble({ type: 'random-move', seed: 3, length: 3 });
  const solution = invertAlg(scramble);
  const events = [
    {
      id: 'e0',
      type: 'ATTEMPT_CREATED' as const,
      t: 0,
      payload: {
        scramble: { alg: formatAlg(scramble), seed: 3, source: 'client' as const },
        engineVersion: '0.0.0',
      },
    },
    { id: 'e1', type: 'TIMER_STARTED' as const, t: 1000, payload: {} },
    ...solution.map((m, i) => ({
      id: `m${i}`,
      type: 'MOVE' as const,
      t: 1000 + (i + 1) * 100,
      payload: { move: formatAlg([m]) },
    })),
    { id: 'e2', type: 'TIMER_STOPPED' as const, t: 2000, payload: {} },
  ];
  const result = validateAttempt({ events });
  assert(result.valid === true, `expected valid attempt, got: ${JSON.stringify(result)}`);
});
