import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Unit tests (*.test.ts) and property-based tests (*.prop.ts) live under src/.
    include: ['src/**/*.test.ts', 'src/**/*.prop.ts'],
    environment: 'node',
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
