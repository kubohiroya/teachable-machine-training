import { defineConfig } from 'vite';

// base './' keeps asset paths relative, so the build works from any GitHub Pages sub-path.
// Pages: pose.html (pose model), image.html (image model), audio.html (audio model), and index.html, which forwards to pose.html with the query kept. Both go into dist/ and are published together.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: ['es2020', 'safari15'],
    rollupOptions: {
      input: {
        index: 'index.html',
        pose: 'pose.html',
        image: 'image.html',
        audio: 'audio.html'
      }
    }
  }
});
