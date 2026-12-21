import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import javascript from '@eslint/js';
import nextTypescript from 'eslint-config-next/typescript';

// 保持升级前的 Hooks 检查范围；本项目尚未启用 React Compiler。
const hooksCompatibilityRules = Object.fromEntries(
  nextVitals
    .flatMap((config) => Object.keys(config.rules ?? {}))
    .filter(
      (rule) =>
        rule.startsWith('react-hooks/') &&
        !['react-hooks/rules-of-hooks', 'react-hooks/exhaustive-deps'].includes(rule),
    )
    .map((rule) => [rule, 'off']),
);

export default defineConfig([
  javascript.configs.recommended,
  ...nextVitals,
  ...nextTypescript.map((config) => ({ ...config, files: ['**/*.{ts,tsx}'] })),
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      ...hooksCompatibilityRules,
      // ESLint 9 推荐集调整后，继续保留原有基础规则。
      'no-extra-semi': 'error',
      'no-inner-declarations': 'error',
      'no-mixed-spaces-and-tabs': 'error',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-expressions': 'error',
    },
  },
  globalIgnores(['.next/**', 'out/**', 'next-env.d.ts', 'coverage/**']),
]);
