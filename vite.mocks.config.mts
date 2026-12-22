import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Standalone dev server for the clickable view mocks (`npm run mocks`).
export default defineConfig({
  root: 'mocks',
  plugins: [react(), tailwindcss()],
  server: { port: 5190, strictPort: true, fs: { allow: ['..'] } },
});
