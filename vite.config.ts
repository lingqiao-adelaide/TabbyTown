import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import { roomServer } from './server/plugin.ts';

/** One short name for everything in public/assets as it is now. */
function assetsVersion(): string {
  const hash = createHash('sha256');
  const files = readdirSync('public/assets', { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).sort();
  for (const file of files) hash.update(file).update(readFileSync(file));
  return hash.digest('hex').slice(0, 10);
}

export default defineConfig(({ command, mode }) => ({
  plugins: [roomServer()],
  define: { __ASSETS__: JSON.stringify(command === 'build' && mode !== 'test' ? assetsVersion() : 'dev') },
}));
