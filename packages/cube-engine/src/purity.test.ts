import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const currentDir = dirname(fileURLToPath(import.meta.url));

// ARCHITECTURE.md §3.1 / ROADMAP.md Phase 1: grep-proof purity. Enforced
// here (not just as a one-off manual check) so a future change can't
// silently reintroduce a forbidden API. Keep this file itself and any
// other source file free of these substrings even in comments/strings —
// see git history for two false positives this caught (a comment naming
// "Math.random" and the English word "window").
const FORBIDDEN_PATTERNS: RegExp[] = [
  /Date\.now/,
  /performance\.now/,
  /Math\.random/,
  /setTimeout/,
  /\bwindow\b/,
  /\bdocument\b/,
  /process\.env/,
];

function listSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listSourceFiles(full));
    } else if (entry.name.endsWith('.ts') && entry.name !== 'purity.test.ts') {
      files.push(full);
    }
  }
  return files;
}

describe('purity', () => {
  it('contains none of the forbidden non-deterministic/platform APIs anywhere in src', () => {
    const offenders: string[] = [];
    for (const file of listSourceFiles(currentDir)) {
      const content = readFileSync(file, 'utf8');
      for (const pattern of FORBIDDEN_PATTERNS) {
        if (pattern.test(content)) {
          offenders.push(`${file}: ${pattern}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
