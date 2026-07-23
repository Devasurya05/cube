import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import eslintConfigPrettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**'],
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
);
