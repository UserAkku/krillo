import { build } from 'esbuild';
import { copyFileSync } from 'node:fs';
const cliOnly = process.argv.includes('--cli-only');
const common = { bundle: true, format: 'esm', target: 'es2022', platform: 'neutral',
  mainFields: ['module','main'], conditions: ['worker','browser'], logLevel: 'warning' };
await build({ ...common, entryPoints: ['src/cli.ts'], outfile: 'dist/cli.mjs' });
if (!cliOnly) {
  await build({ ...common, platform: 'node', entryPoints: ['src/server/server.ts'], outfile: 'dist/server.mjs' });
  await build({ ...common, entryPoints: ['src/server/worker.ts'], outfile: 'dist/worker.mjs' });
    await build({ ...common, platform: 'node', format: 'esm', conditions: ['node', 'import'],
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    entryPoints: ['src/server/vercel.ts'], outfile: 'api/index.js' });
  await build({ ...common, entryPoints: ['src/assets/client.ts'], outfile: 'public/app.js', format: 'iife', minify: true });
  copyFileSync('src/assets/styles.css', 'public/styles.css');
}
console.log('built');
