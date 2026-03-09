import * as esbuild from 'esbuild';

const isWatch = process.argv.includes('--watch');
const isTest = process.argv.includes('--test');

const entryPoints = isTest
  ? { 'test-bundle': 'src/tests/test-bundle.ts' }
  : {
      'service-worker': 'src/background/service-worker.ts',
      'content': 'src/content/index.ts',
      'popup': 'src/popup/popup.ts',
      'options': 'src/options/options.ts',
    };

const buildOptions = {
  entryPoints,
  bundle: true,
  outdir: 'dist',
  format: 'iife',
  target: 'chrome120',
  sourcemap: true,
};

if (isWatch) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  console.log('Watching for changes...');
} else {
  await esbuild.build(buildOptions);
  console.log('Build complete.');
}
