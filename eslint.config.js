import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import eslintConfigPrettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/dev-dist/**', '**/node_modules/**', '**/coverage/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  eslintConfigPrettier,
  {
    // One-way import boundary (ARCHITECTURE.md §2): the engine is pure logic
    // and must never depend on the web app.
    files: ['packages/cube-engine/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/apps/**', 'apps/*', 'apps'],
              message:
                'packages/cube-engine MUST NOT import from apps/ (ARCHITECTURE.md §2 — one-way import boundary).',
            },
          ],
        },
      ],
    },
  },
  {
    // ARCHITECTURE.md §5: the renderer is a pure observer — it reads the
    // store and draws it, but never computes engine transitions itself.
    // Test files are exempt: they legitimately cross-check rendering
    // helpers against real engine output (see purity.test.ts's own
    // same exemption).
    files: ['apps/web/src/scene/**/*.{ts,tsx}'],
    ignores: ['apps/web/src/scene/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'cube-engine',
              importNames: ['applyMove', 'applyAlg'],
              message:
                'apps/web/src/scene MUST NOT call applyMove/applyAlg (ARCHITECTURE.md §5 — the renderer is a pure observer; the store computes state).',
            },
          ],
        },
      ],
    },
  },
);
