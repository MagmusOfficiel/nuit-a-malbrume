// Fabrique du serveur : Express (santé, fichiers statiques des clients) + Socket.IO.
// Sans effet de bord à l'import : src/index.js lit l'environnement et démarre.

import { createServer as createHttpServer } from 'node:http';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { RoomManager } from './rooms.js';
import { attachGateway, publicBaseUrl } from './gateway.js';
import { downloadPage } from './download.js';
import { loadServerCatalog } from './catalog.js';
import { PROTOCOL_VERSION } from './validation.js';
import { createRegistry, defaultGameModules } from './games.js';

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_PHONE_DIST = resolve(here, '..', '..', 'client-phone', 'dist');
export const DEFAULT_TV_DIST = resolve(here, '..', '..', 'client-tv', 'dist');

// Origines toujours autorisées : WebView Capacitor de l'appli Android TV.
const CAPACITOR_ORIGINS = ['https://localhost', 'http://localhost', 'capacitor://localhost'];
const DEV_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

/** Construit la fonction d'autorisation CORS de Socket.IO. */
export function originChecker({ publicUrl = null, extraOrigins = [] } = {}) {
  const allowed = new Set([...CAPACITOR_ORIGINS, ...extraOrigins.map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean)]);
  if (publicUrl) {
    try {
      allowed.add(new URL(publicUrl).origin);
    } catch {
      // PUBLIC_URL mal formée : ignorée.
    }
  }
  return (origin, callback) => {
    // Pas d'en-tête Origin : même origine ou client natif.
    if (!origin || allowed.has(origin) || DEV_ORIGIN_RE.test(origin)) return callback(null, true);
    return callback(null, false);
  };
}

/** Sert un build Vite (SPA) sous `base`, ou une page d'attente s'il n'est pas construit. */
function serveClient(app, base, dist, label) {
  app.use(base, express.static(dist, { index: 'index.html', maxAge: '1h' }));
  const index = join(dist, 'index.html');
  const fallback = (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (existsSync(index)) return res.sendFile(index);
    return res
      .status(503)
      .type('text/plain; charset=utf-8')
      .send(`${label} non construit. Lancez la construction du client (npm run build).`);
  };
  return fallback;
}

/**
 * Crée le serveur complet.
 * @param {object} [options]
 * @param {Map<string, object>} [options.catalog] catalogue déjà chargé (sinon lu dans adventuresDir)
 * @param {string} [options.adventuresDir] dossier des aventures (défaut : adventures/catalog)
 * @param {string|null} [options.publicUrl] adresse publique pour le QR (PUBLIC_URL)
 * @param {string[]} [options.corsOrigins] origines supplémentaires autorisées
 * @param {string} [options.phoneDist] build du client téléphone (servi sur /)
 * @param {string} [options.tvDist] build du client télé (servi sur /tv/)
 * @param {number} [options.sweepIntervalMs] période du nettoyage des salles inactives
 * @param {object} [options.manager] options passées au RoomManager (clock, random, délais…)
 * @param {object[]} [options.games] modules de jeu ajoutés à ceux de packages/games (tests)
 * @param {Map<string, object>} [options.registry] registre complet, à la place du registre par défaut
 * @param {Console} [options.logger]
 */
export function createGameServer(options = {}) {
  const logger = options.logger ?? console;
  const catalog = options.catalog ?? loadServerCatalog({ dir: options.adventuresDir, logger });
  const startedAt = Date.now();

  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    // L'adresse du QR contient le code de salle : il ne doit pas fuir par le référent.
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Registre des jeux : modules de packages/games/* (aventure comprise), plus ceux fournis (tests).
  const registry = options.registry ?? createRegistry([...defaultGameModules, ...(options.games ?? [])]);
  const manager = new RoomManager({ catalog, logger, registry, ...(options.manager || {}) });

  app.get('/health', (req, res) => {
    // Lecture publique (compteurs seulement) : l'APK TV l'interroge depuis https://localhost.
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json({
      status: 'ok',
      protocol: PROTOCOL_VERSION,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      adventures: catalog.size,
      games: registry.size,
      // Commit déployé (variable fournie par Render) : permet de prouver un redéploiement.
      commit: (process.env.RENDER_GIT_COMMIT || 'inconnu').slice(0, 7),
      ...manager.stats()
    });
  });

  // Page d'installation de l'appli télé GameNight.
  app.get(['/download', '/download/'], (req, res) => {
    res.type('text/html; charset=utf-8').send(downloadPage(publicBaseUrl(options.publicUrl ?? null, req)));
  });

  const tvFallback = serveClient(app, '/tv', options.tvDist ?? DEFAULT_TV_DIST, 'Client télé');
  app.get(['/tv', '/tv/*'], tvFallback);
  const phoneFallback = serveClient(app, '/', options.phoneDist ?? DEFAULT_PHONE_DIST, 'Client téléphone');
  app.get('*', phoneFallback);

  // Jamais de pile d'appels ni de chemin du serveur dans une réponse (gestionnaire par défaut d'Express).
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) logger.error(`[http] ${err.stack || err.message}`);
    return res
      .status(status)
      .type('text/plain; charset=utf-8')
      .send(status === 500 ? 'Erreur interne du serveur.' : 'Requête invalide.');
  });

  const httpServer = createHttpServer(app);
  const io = new Server(httpServer, {
    cors: { origin: originChecker({ publicUrl: options.publicUrl, extraOrigins: options.corsOrigins ?? [] }) },
    maxHttpBufferSize: 16 * 1024,
    serveClient: false
  });
  attachGateway(io, manager, { publicUrl: options.publicUrl ?? null, logger });

  const sweepTimer = setInterval(() => {
    const removed = manager.sweep();
    if (removed.length) logger.info(`[salles] Salles inactives supprimées : ${removed.join(', ')}`);
  }, options.sweepIntervalMs ?? 60 * 1000);
  sweepTimer.unref();

  return {
    app,
    httpServer,
    io,
    manager,
    catalog,
    /** Démarre l'écoute ; résout avec le port effectif. */
    listen(port = 0, host) {
      return new Promise((resolvePort, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(port, host, () => {
          httpServer.off('error', reject);
          resolvePort(httpServer.address().port);
        });
      });
    },
    /** Ferme les salles, les sockets et le serveur HTTP. */
    close() {
      clearInterval(sweepTimer);
      manager.closeAll('shutdown');
      return new Promise((done) => {
        io.close(() => done());
      });
    }
  };
}
