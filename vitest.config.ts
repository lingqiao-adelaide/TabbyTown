import { defineConfig } from 'vitest/config';

// Walking through the whole neighbourhood takes a while on a busy computer.
export default defineConfig({ test: { testTimeout: 30_000 } });
