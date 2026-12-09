// Contrôle de production : crée une salle, affiche les événements reçus par la télé (liste des jeux du menu).
// Usage : node scripts/probe-menu.js [adresse-du-serveur]
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { io } = require('socket.io-client');

const server = (process.argv[2] ?? 'https://game-night-qnj2.onrender.com').replace(/\/+$/, '');
const socket = io(server, { timeout: 90000 });
const timer = setTimeout(() => {
  console.error('Échec : aucune réponse en 30 s.');
  socket.disconnect();
  process.exitCode = 1;
}, 30000);

socket.onAny((event, payload) => {
  console.log(`[${event}] ${JSON.stringify(payload)}`);
});

socket.once('connect', () => {
  socket.emit('tv:create', { protocol: 1 }, (ack) => {
    console.log(`[ack tv:create] ${JSON.stringify(ack)}`);
    setTimeout(() => {
      clearTimeout(timer);
      socket.disconnect();
    }, 2000);
  });
});
