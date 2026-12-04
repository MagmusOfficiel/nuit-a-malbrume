import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Liste des images présentes dans assets/, relatives à ce dossier : la télé ne demande que
// celles-là (src/game/assets.js). Relancer le build (ou `npm run dev`) après un ajout.
const assetsDir = fileURLToPath(new URL('../../assets', import.meta.url));
const images = existsSync(assetsDir)
  ? readdirSync(assetsDir, { recursive: true })
      .map((file) => file.replace(/\\/g, '/'))
      .filter((file) => /\.(jpe?g|png|webp|gif|svg|avif)$/i.test(file))
      .sort()
  : [];

// En développement, Vite relaie le serveur local (npm start, port 3000).
const target = process.env.SERVER_URL || 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  // Chemins relatifs : le même build est servi sur /tv/ par le serveur et embarqué dans l'APK.
  base: './',
  // Images et sons partagés (docs/architecture.md §17 et §18) : copiés dans dist, donc servis sur /tv/
  // et embarqués dans l'APK.
  publicDir: '../../assets',
  define: { __MB_IMAGES__: JSON.stringify(images) },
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
