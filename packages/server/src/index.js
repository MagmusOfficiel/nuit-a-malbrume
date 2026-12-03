// Point d'entrée du serveur « Nuit à Malbrume » (Render ou local).
// Variables : PORT (fournie par Render), PUBLIC_URL (à défaut RENDER_EXTERNAL_URL),
// CORS_ORIGINS (origines supplémentaires, séparées par des virgules), ADVENTURES_DIR.

import { createGameServer } from './server.js';

const port = Number.parseInt(process.env.PORT ?? '', 10) || 3000;
const publicUrl = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || null;
const corsOrigins = (process.env.CORS_ORIGINS || '').split(',').filter(Boolean);

const server = createGameServer({
  publicUrl,
  corsOrigins,
  adventuresDir: process.env.ADVENTURES_DIR || undefined
});

const actualPort = await server.listen(port, '0.0.0.0');
console.info(`[serveur] Nuit à Malbrume écoute sur le port ${actualPort}${publicUrl ? ` (${publicUrl})` : ''}`);

let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.info(`[serveur] ${signal} reçu, arrêt…`);
  await server.close();
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
