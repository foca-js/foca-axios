import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  sourcemap: true,
  target: 'es2020',
  fixedExtension: false,
  outExtensions: () => ({ js: '.js' }),
  format: {
    cjs: { outDir: 'dist' },
    esm: {
      outDir: 'dist/esm',
      onSuccess: 'echo \'{"type": "module"}\' > dist/esm/package.json',
    },
  },
});
