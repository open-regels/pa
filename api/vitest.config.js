import { defineConfig } from 'vitest/config';

// API tests run in Node. Responses are checked against openapi.yaml in the tests.
// test/dmn/ holds the decision tests, which need the local Operaton: `npm run test:dmn`.
export default defineConfig({
  test: {
    environment: 'node',
    exclude: ['**/node_modules/**', 'test/dmn/**'],
  },
});
