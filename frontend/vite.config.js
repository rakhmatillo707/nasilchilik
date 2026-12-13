import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // эски телефонларда ҳам очилсин (Android Chrome 87+, iPhone iOS 14+)
  build: { target: ['es2020', 'chrome87', 'safari14'] },
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:4000' },
  },
});
