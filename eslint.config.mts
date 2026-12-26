import { defineConfig } from 'eslint/config'
import type { Linter } from 'eslint'
import js from '@eslint/js'
import sonarjs from 'eslint-plugin-sonarjs'
import tseslint from 'typescript-eslint'

/**
 * The panel's modules, inner ones first. A module may import only from the
 * groups before its own, so drawing and logic never depend on the hooks, and
 * no import cycle can form. `make lint` fails on a module that is not listed, and
 * on an import spelled in a way this rule cannot see.
 */
export const LAYERS = [
  ['theme', 'text', 'backoff', 'single-flight'],
  ['row', 'terminal', 'section'],
  ['bar', 'mcp', 'choices', 'facts'],
  ['bar-view', 'sidebar', 'tools'],
  ['sidebar-view'],
  ['register'],
]

const layers: Linter.Config[] = LAYERS.map((modules, i) => ({
  files: modules.map(name => `plugin/hooks/${name}.{ts,tsx}`),
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            regex: `^\\./(${LAYERS.slice(i).flat().join('|')})$`,
            message: 'Import only from an inner layer. See LAYERS in eslint.config.mts.',
          },
        ],
      },
    ],
  },
}))

export default defineConfig(
  { ignores: ['node_modules/**', '.direnv/**', '.tmp/**', '**/.claude-plugin/types/**'] },
  {
    files: ['**/*.{ts,tsx,mts}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    plugins: { sonarjs },
    // Fix the code, not the finding: no file may switch a rule off for itself.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.json', './tools/tsconfig.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // The limits Punt Labs sets for Python, for TypeScript.
      'max-lines': ['error', { max: 300 }],
      'max-classes-per-file': ['error', 3],
      'max-params': 'off',
      '@typescript-eslint/max-params': ['error', { max: 4 }],
      'max-depth': ['error', 3],
      'max-lines-per-function': ['error', { max: 50, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 10],
      'sonarjs/cognitive-complexity': ['error', 10],
      'sonarjs/no-identical-functions': 'error',
      'sonarjs/no-duplicated-branches': 'error',
      'sonarjs/slow-regex': 'error',
      'consistent-return': 'error',
      curly: ['error', 'multi-line'],
      eqeqeq: 'error',
      'no-console': 'error',
      'no-param-reassign': 'error',
      'no-shadow': 'off',
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/no-floating-promises': ['error', { ignoreVoid: true }],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      '@typescript-eslint/no-unsafe-type-assertion': 'error',
      '@typescript-eslint/prefer-readonly': 'error',
      '@typescript-eslint/promise-function-async': 'off',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/strict-boolean-expressions': [
        'error',
        { allowNullableString: true, allowNullableObject: true },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
    },
  },
  // Contracts add to interfaces the engine declares, which a type cannot do.
  {
    files: ['**/*.d.ts'],
    rules: { '@typescript-eslint/consistent-type-definitions': 'off' },
  },
  ...layers,
  {
    files: ['providers/*/hooks/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '^\\.\\./', message: 'A provider ships alone. Import from its own hooks.' },
          ],
        },
      ],
    },
  },
  { files: ['tools/**'], rules: { 'no-console': 'off' } },
)
