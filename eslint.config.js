import js from '@eslint/js';
import globals from 'globals';
import { defineConfig, globalIgnores } from 'eslint/config';
import eslintConfigPrettier from 'eslint-config-prettier/flat';

export default defineConfig([
  globalIgnores([
    // Build artifacts
    'dist/',
    'dist-ssr/',

    // Test artifacts
    'coverage/',
    '.vitest/',
    'playwright-report/',
    'test-results/',
    'playwright/.cache/',
    'playwright/.auth/',

    // Private data and documentation
    'backups/',
    'private-data/',
    'docs/internal/',

    // Editor settings
    '.vscode/',
    '.idea/',
  ]),

  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
  },

  {
    files: ['src/main.js', 'src/presentation/**/*.js'],
    languageOptions: {
      globals: globals.browser,
    },
  },

  eslintConfigPrettier,
]);
