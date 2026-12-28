import type { Linter } from 'eslint'

import js from '@eslint/js'
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript'
import { importX } from 'eslint-plugin-import-x'
import jsdoc from 'eslint-plugin-jsdoc'
import n from 'eslint-plugin-n'
import perfectionist from 'eslint-plugin-perfectionist'
import * as regexp from 'eslint-plugin-regexp'
import sonarjs from 'eslint-plugin-sonarjs'
import unicorn from 'eslint-plugin-unicorn'
import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'

import { SHARED } from './pi/shared.mts'

/**
 * The panel's modules, inner ones first. A module may import only from the
 * groups before its own, so drawing and logic never depend on the hooks, and
 * no import cycle can form. `make inventory` fails on a module that is not listed, and
 * on an import spelled in a way this rule cannot see.
 */
export const LAYERS = [
  ['theme', 'text', 'backoff', 'single-flight', 'title', 'request'],
  ['row', 'terminal', 'section', 'command', 'saved-choices'],
  ['bar', 'mcp', 'choices', 'facts', 'look'],
  ['bar-view', 'sidebar', 'tools'],
  ['sidebar-view'],
  ['drawing'],
  ['register'],
]

const hooks = (names: readonly string[]): string[] =>
  names.map(name => `plugin/hooks/${name}.{ts,tsx}`)

/** Refuses an import that matches, and says why. */
const refuse = (...patterns: { regex: string; message: string }[]): Linter.RulesRecord => ({
  'no-restricted-imports': ['error', { patterns }],
})

const layers: Linter.Config[] = LAYERS.flatMap((modules, i) => {
  const outer = {
    regex: String.raw`^\./(${LAYERS.slice(i).flat().join('|')})$`,
    message: 'Import only from an inner layer. See LAYERS in eslint.config.mts.',
  }
  const unshared = {
    regex: String.raw`^(?!\.\./types$|\./(?:${SHARED.join('|')})$)`,
    message: 'Pi runs this module too. See pi/shared.mts.',
  }
  const shared = modules.filter(name => SHARED.includes(name))

  return [
    { files: hooks(modules), rules: refuse(outer) },
    ...(shared.length > 0 ? [{ files: hooks(shared), rules: refuse(outer, unshared) }] : []),
  ]
})

/** How a file may export. */
const EXPORTS = [
  { selector: 'ExportAllDeclaration', message: 'Name what is exported.' },
  {
    selector: 'ExportNamedDeclaration[declaration=null][source=null]',
    message: 'Export it where it is declared.',
  },
]

export default defineConfig(
  { ignores: ['node_modules/**', '.direnv/**', '.tmp/**', '**/.claude-plugin/types/**'] },
  {
    files: ['**/*.{ts,tsx,mts}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      unicorn.configs.recommended,
      regexp.configs['flat/recommended'],
      jsdoc.configs['flat/recommended-typescript-error'],
    ],
    plugins: { 'import-x': importX, n, perfectionist, sonarjs },
    settings: {
      // Without these the plugin cannot read a TypeScript file, and finds no cycle.
      ...importX.flatConfigs.typescript.settings,
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          project: ['tsconfig.json', 'tools/tsconfig.json', 'pi/tsconfig.json'],
          noWarnOnMultipleProjects: true,
        }),
      ],
    },
    // Fix the code, not the finding: no file may switch a rule off for itself.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.json', './tools/tsconfig.json', './pi/tsconfig.json'],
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
      // A function that only passes a promise on needs no `async`, which adds a wait.
      '@typescript-eslint/promise-function-async': 'off',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/strict-boolean-expressions': [
        'error',
        { allowNullableString: true, allowNullableObject: true },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/consistent-type-exports': 'error',
      '@typescript-eslint/no-unnecessary-condition': ['error', { checkTypePredicates: true }],
      '@typescript-eslint/no-unnecessary-type-conversion': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { caughtErrors: 'all' }],

      // What typescript-eslint, Pi and TanStack Query check beyond the presets.
      'logical-assignment-operators': 'error',
      'no-else-return': ['error', { allowElseIf: false }],
      'no-implicit-coercion': ['error', { boolean: false }],
      'no-lonely-if': 'error',
      'no-mixed-operators': 'error',
      'no-process-exit': 'error',
      'no-restricted-syntax': ['error', ...EXPORTS],
      'no-unassigned-vars': 'error',
      'no-unreachable-loop': 'error',
      'no-useless-assignment': 'error',
      'no-useless-call': 'error',
      'no-useless-computed-key': 'error',
      'no-useless-concat': 'error',
      'no-useless-rename': 'error',
      'no-var': 'error',
      'no-void': ['error', { allowAsStatement: true }],
      'object-shorthand': 'error',
      'one-var': ['error', 'never'],
      'operator-assignment': 'error',
      'prefer-arrow-callback': 'error',
      'prefer-const': 'error',
      'prefer-object-has-own': 'error',
      'prefer-object-spread': 'error',
      'prefer-template': 'error',
      radix: 'error',
      'import-x/consistent-type-specifier-style': 'error',
      'import-x/first': 'error',
      'import-x/newline-after-import': 'error',
      'import-x/no-absolute-path': 'error',
      'import-x/no-cycle': 'error',
      'import-x/no-default-export': 'error',
      'import-x/no-duplicates': 'error',
      'import-x/no-mutable-exports': 'error',
      'import-x/no-named-default': 'error',
      'import-x/no-self-import': 'error',
      'n/no-extraneous-import': 'error',
      'perfectionist/sort-imports': 'error',

      // An export says what it is for. Its signature already says the rest.
      'jsdoc/informative-docs': 'error',
      'jsdoc/require-jsdoc': [
        'error',
        {
          publicOnly: true,
          require: { ClassDeclaration: true },
          contexts: ['TSInterfaceDeclaration', 'TSTypeAliasDeclaration', 'VariableDeclaration'],
        },
      ],
      'jsdoc/require-param': 'off',
      'jsdoc/require-returns': 'off',

      // A mod lives in its module's variables, and a queue has to chain promises.
      'unicorn/no-top-level-assignment-in-function': 'off',
      'unicorn/prefer-await': 'off',
      // `then(a, b)` runs one of the two; `then(a).catch(b)` can run both.
      'unicorn/prefer-then-catch': 'off',
      // Prettier writes hexadecimal in lower case.
      'unicorn/number-literal-case': 'off',
      // Unicode ranges read as they do in the Unicode tables.
      'unicorn/numeric-separators-style': 'off',
      // JSDoc's own form: one line where it fits, and a star on each line where not.
      'unicorn/no-asterisk-prefix-in-documentation-comments': 'off',
      'unicorn/single-line-block-comment-style': 'off',
      // `args`, `i` and `props` are names that every reader knows.
      'unicorn/name-replacements': 'off',
      // `readWanted` says more than `isWanted`, and `enabled` is Biff's own word.
      'unicorn/consistent-boolean-name': 'off',
      // A private method follows the public one that it helps.
      'unicorn/consistent-class-member-order': 'off',
      // `import { join }` shows what a file uses.
      'unicorn/import-style': 'off',
      // A name for a value that is read once, for one field, adds nothing.
      'unicorn/no-await-expression-member': 'off',
    },
  },
  // Contracts add to interfaces the engine declares, which a type cannot do.
  // Pi's stand-in for the engine declares them empty.
  {
    files: ['**/*.d.ts'],
    rules: {
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/no-empty-object-type': ['error', { allowInterfaces: 'always' }],
    },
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
  {
    files: ['tools/**'],
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: ['tools/**', 'pi/tests/**'],
    rules: {
      // Node declares `assert.equal` and its kin as type guards, so this would
      // report every assertion whose types already agree.
      '@typescript-eslint/no-unnecessary-condition': ['error', { checkTypePredicates: false }],
    },
  },
  {
    // Claude Code calls `register`, so no check can see that another export is unused.
    files: ['**/hooks/register.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...EXPORTS,
        {
          selector: 'ExportNamedDeclaration:not([declaration.declarations.0.id.name="register"])',
          message: 'Export only `register`.',
        },
      ],
    },
  },
  // ESLint and Pi each require a default export at their entry point.
  { files: ['eslint.config.mts', 'pi/index.ts'], rules: { 'import-x/no-default-export': 'off' } },
)
