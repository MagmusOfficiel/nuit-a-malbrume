import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En développement, Vite relaie le serveur local (npm start, port 3000).
const target = process.env.SERVER_URL || 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  // Chemins relatifs : le même build est servi sur /tv/ par le serveur et embarqué dans l'APK.
  base: './',
  server: {
    host: true,
    port: 5174,
    proxy: {
      '/socket.io': { target, ws: true },
      '/health': { target }
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // WebView Android TV et Fire TV parfois anciennes.
    target: ['es2019', 'chrome70']
  }
});
