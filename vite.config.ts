import { defineConfig } from 'vite';

// base './' keeps asset paths relative, so the build works from any GitHub Pages sub-path.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: ['es2020', 'safari15']
  }
});
