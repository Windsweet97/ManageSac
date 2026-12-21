import javascript from '@eslint/js';
import typescript from '@typescript-eslint/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';

export default defineConfig([
  globalIgnores(['**/dist/**', '**/.next/**', '**/coverage/**', '**/.turbo/**']),
  javascript.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    files: ['**/*.{ts,mts}'],
    extends: typescript.configs['flat/recommended'],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
]);
