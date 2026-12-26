import { defineConfig } from 'vite';

/** Packs the server for the internet into one file that needs nothing but Node. */
export default defineConfig({
  publicDir: false,
  ssr: { noExternal: true },
  build: { ssr: 'server/main.ts', outDir: 'dist-server', target: 'node24', rollupOptions: { output: { entryFileNames: 'server.mjs' } } },
});
