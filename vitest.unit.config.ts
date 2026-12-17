import { defineConfig } from 'vitest/config';

// Unit tests (no emulator needed). The Firestore rules test has its own config and script: `bun run test:rules`.
export default defineConfig({
  test: { include: ['src/**/*.test.ts'], testTimeout: 10000 },
});
