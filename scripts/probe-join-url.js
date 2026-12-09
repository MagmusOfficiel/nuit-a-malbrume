// Contrôle de production : crée une salle sur le serveur et affiche le joinUrl reçu (contenu du QR).
// Usage : node scripts/probe-join-url.js [adresse-du-serveur]
// La salle créée reste vide ; le serveur la supprime de lui-même après inactivité.
import { createRequire } from 'node:module';

// socket.io-client est une dépendance des clients du monorepo (hissée dans node_modules).
const require = createRequire(import.meta.url);
const { io } = require('socket.io-client');

const server = (process.argv[2] ?? 'https://game-night-qnj2.onrender.com').replace(/\/+$/, '');
// Le délai couvre le réveil de l'offre gratuite de Render.
const TIMEOUT_MS = 90000;
const startedAt = Date.now();
const socket = io(server, { reconnectionDelayMax: 5000, timeout: TIMEOUT_MS });

function finish(exitCode) {
  clearTimeout(timer);
  socket.disconnect();
  process.exitCode = exitCode;
}

const timer = setTimeout(() => {
  console.error(`Échec : aucune réponse de ${server} en ${TIMEOUT_MS / 1000} s.`);
  finish(1);
}, TIMEOUT_MS);

socket.on('connect_error', (error) => console.error(`Connexion impossible pour l'instant : ${error.message}`));

socket.once('connect', () => {
  socket.emit('tv:create', { protocol: 1 }, (ack) => {
    if (!ack?.ok) {
      console.error(`Échec de tv:create : ${JSON.stringify(ack?.error ?? ack)}`);
      finish(1);
      return;
    }
    const expected = `${server}/?code=${ack.code}`;
    console.log(`Code de la salle : ${ack.code}`);
    console.log(`joinUrl : ${ack.joinUrl}`);
    console.log(`Délai total : ${((Date.now() - startedAt) / 1000).toFixed(1)} s`);
    console.log(ack.joinUrl === expected ? 'OK : joinUrl conforme.' : `ÉCART : attendu ${expected}`);
    finish(ack.joinUrl === expected ? 0 : 1);
  });
});
