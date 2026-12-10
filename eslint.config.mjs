import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const NO_API = {
  group: ['**/api', '**/api/**'],
  allowTypeImports: true,
  message: 'Features and UI components never call the API: take data as props.',
};

const NO_SHELL = {
  group: ['**/shell', '**/shell/**'],
  message: 'Pages, features and components must not import from src/shell/.',
};

export default [
  // Generated output, including Playwright's reports, is not linted.
  { ignores: ['dist/**', 'docs/**', '.superpowers/**', 'playwright-report/**', 'test-results/**'] },

  js.configs.recommended,

  // Application source, in TypeScript: type-checked rules, and the layering of the spec ("Layers").
  ...tseslint.configs.recommendedTypeChecked.map((config) => ({
    ...config,
    files: ['src/**/*.{ts,tsx}'],
  })),
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['src/**/*.tsx'],
    languageOptions: { globals: globals.browser },
    settings: { react: { version: 'detect' } },
    plugins: { react, 'react-hooks': reactHooks },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      'react/prop-types': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  // Only src/api/ talks to the network.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/api/**'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...['fetch', 'XMLHttpRequest', 'EventSource', 'WebSocket'].map((name) => ({
          name,
          message: 'Only src/api/ talks to the network. Get data from a route loader.',
        })),
      ],
      'no-restricted-properties': [
        'error',
        ...['window', 'globalThis', 'self'].map((object) => ({
          object,
          property: 'fetch',
          message: 'Only src/api/ talks to the network. Get data from a route loader.',
        })),
      ],
    },
  },
  // Content never depends on the shell, so the shell can be switched off. Features and UI
  // components also never call the API: data comes in as props. Types may be shared. The two
  // groups are separate because a later no-restricted-imports replaces an earlier one.
  {
    files: ['src/pages/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', { patterns: [NO_SHELL] }],
    },
  },
  {
    files: ['src/features/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', { patterns: [NO_SHELL, NO_API] }],
    },
  },

  // Root configuration files and scripts
  {
    files: ['*.{js,mjs}', 'scripts/**/*.{js,mjs}', 'api/**/*.js', 'vite/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node,
    },
  },

  // Formatting belongs to Prettier.
  prettier,
];
