import { defineConfig } from 'vitest/config';

// DMN tests evaluate the decisions on an Operaton engine (the local one, or a container in CI).
// The files share one engine deployment, so they run one after the other.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/dmn/**/*.test.js'],
    testTimeout: 30000,
    fileParallelism: false,
  },
});
