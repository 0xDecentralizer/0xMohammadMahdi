import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  build: {
    target: 'es2022',
    assetsInlineLimit: 4096,
    rollupOptions: {
      input: {
        home: new URL('./index.html', import.meta.url).pathname,
        theLastPuff: new URL('./the-last-puff/index.html', import.meta.url).pathname,
      },
    },
  },
});
