/**
 * Deterministic seeded PRNG (mulberry32) — this package never reaches for
 * built-in non-deterministic randomness (ARCHITECTURE.md §3.1). Same seed
 * always yields the same sequence, forever.
 */
export interface Rng {
  /** Next float in [0, 1). */
  next(): number;
  /** Next integer in [0, bound). */
  nextInt(bound: number): number;
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const nextFloat = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next: nextFloat,
    nextInt: (bound: number) => Math.floor(nextFloat() * bound),
  };
}
