import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { devApi } from './dev/api.js';

export default defineConfig({
  plugins: [react(), devApi()],
  build: { rollupOptions: { input: ['index.html', 'plugin-check.html'] } },
});
