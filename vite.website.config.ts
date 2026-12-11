import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  base: './',
  publicDir: false,
  build: {
    outDir: path.resolve(__dirname, 'landing/assets/v2'),
    emptyOutDir: true,
    sourcemap: false,
    minify: 'esbuild',
    target: 'es2020',
    cssCodeSplit: false,
    rollupOptions: {
      input: {
        core: path.resolve(__dirname, 'website/src/core.ts'),
        home: path.resolve(__dirname, 'website/src/home.ts'),
        pages: path.resolve(__dirname, 'website/src/pages.ts'),
      },
      output: {
        format: 'es',
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          if (assetInfo.name && assetInfo.name.endsWith('.css')) {
            return 'sculkdock.css';
          }
          return 'assets/[name]-[hash][extname]';
        },
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three-vendor';
          if (id.includes('node_modules/skinview3d')) return 'skinview-vendor';
          return undefined;
        },
      },
    },
  },
});
