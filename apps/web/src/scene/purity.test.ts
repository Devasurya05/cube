import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * ARCHITECTURE.md §5 / ROADMAP.md Phase 2: "Renderer code contains zero
 * calls to applyMove/applyAlg/store setters." The ESLint rule in
 * eslint.config.js blocks importing applyMove/applyAlg here; this test is
 * the second half — a grep-proof check (like cube-engine's own
 * src/purity.test.ts) that also catches store-mutation calls, which aren't
 * expressible as an import restriction since the scene legitimately
 * imports useCubeStore/useSettingsStore to *read* from them.
 */
const SCENE_DIR = join(__dirname);

const FORBIDDEN_PATTERNS = [
  /\bapplyMove\s*\(/,
  /\bapplyAlg\s*\(/,
  /\.dispatchMove\s*\(/,
  /\.dispatchAlg\s*\(/,
  /\.scramble\s*\(/,
  /\.reset\s*\(/,
  /useCubeStore\.setState/,
  /useSettingsStore\.setState/,
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return sourceFiles(join(dir, entry.name));
    if (!/\.(ts|tsx)$/.test(entry.name)) return [];
    if (/\.test\.(ts|tsx)$/.test(entry.name)) return []; // test files legitimately cross-check against the engine
    return [join(dir, entry.name)];
  });
}

describe('scene directory purity (renderer is a pure observer)', () => {
  it.each(sourceFiles(SCENE_DIR))('%s calls no engine mutators or store setters', (file) => {
    const content = readFileSync(file, 'utf8');
    for (const pattern of FORBIDDEN_PATTERNS) {
      expect(pattern.test(content), `${file} matched forbidden pattern ${pattern}`).toBe(false);
    }
  });
});
