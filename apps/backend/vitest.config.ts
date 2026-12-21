import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 15000,
    coverage: {
      provider: 'v8',
      include: [
        'src/takeout/takeout.rules.ts',
        'src/takeout/takeout.service.ts',
        'src/common/utils/homeroom-scope.ts',
        'src/modules/_template/template.service.ts',
      ],
      reporter: ['text', 'lcov'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
