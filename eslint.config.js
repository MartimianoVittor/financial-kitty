import js from '@eslint/js';
import globals from 'globals';
import { defineConfig, globalIgnores } from 'eslint/config';
import eslintConfigPrettier from 'eslint-config-prettier/flat';

export default defineConfig([
  globalIgnores([
    'dist/',
    'coverage/',
    '.vitest/',
    'playwright-report/',
    'test-results/',
    'playwright/.cache/',
    'playwright/.auth/',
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
