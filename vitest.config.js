import { defineConfig } from 'vitest/config';

// Configuration Vitest unique pour tout le monorepo.
// Chaque paquet range ses tests dans <paquet>/test/**/*.test.{js,jsx}.
export default defineConfig({
  test: {
    include: [
      'adventures/test/**/*.test.js',
      'packages/*/test/**/*.test.{js,jsx}'
    ],
    environment: 'node',
    passWithNoTests: false
  }
});
