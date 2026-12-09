import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    watch: {
      // Capacitor copies the built web app into android/app/src/main/assets,
      // and OneDrive can lock those files. Watching them crashes Vite with
      // EBUSY, so keep the dev server focused on web/src only.
      ignored: ['**/android/**', '**/dist/**', '**/node_modules/**', '**/*.tsbuildinfo'],
    },
    proxy: {
      '/api': 'http://localhost:4000',
      '/media': 'http://localhost:4000',
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
