import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      shared: resolve('../../packages/shared/src/index.ts'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 15000,
    coverage: {
      provider: 'v8',
      allowExternal: true,
      include: [
        'src/takeout/takeout.{rules,service,access,command,daily,roster,projection,queries}.ts',
        'src/common/utils/school-date.ts',
        'src/auth/identity.ts',
        'src/auth/auth.controller.ts',
        'src/auth/strategies/jwt.strategy.ts',
        '../../packages/shared/src/takeout/{validation,calendar}.ts',
        'src/common/utils/homeroom-scope.ts',
        'src/modules/_template/template.service.ts',
      ].map((pattern) => resolve(pattern)),
      reporter: ['text', 'lcov'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
