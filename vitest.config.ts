import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      include: [
        'src/shared/domain/**/*.ts',
        'src/modules/*/domain/**/*.ts',
        'src/shared/application/**/*.ts',
        'src/modules/*/application/**/*.ts',
      ],
      exclude: ['**/*.spec.ts'],
      reporter: ['text', 'html', 'lcov'],
      thresholds: {
        statements: 80,
        branches: 80,
        functions: 80,
        lines: 80,
      },
    },
  },
});
