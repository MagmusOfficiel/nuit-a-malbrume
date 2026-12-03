import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En développement, Vite relaie Socket.IO vers le serveur local (npm start, port 3000).
const target = process.env.SERVER_URL || 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      '/socket.io': { target, ws: true },
      '/health': { target }
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Safari iOS 14 et Chrome Android récents.
    target: ['es2020', 'safari14', 'chrome87']
  }
});
