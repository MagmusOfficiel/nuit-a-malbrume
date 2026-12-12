// Fumée de production : pour chaque jeu, une salle, N clients simulés (3 par défaut), menu:select puis lancement.
// Usage : node scripts/smoke-prod.js [adresse-du-serveur] [nombre-de-joueurs]
// Code de sortie 0 si tous les jeux se lancent. Un jeu dont le minimum de joueurs n'est pas atteint
// (Loups : 5) est signalé « refus attendu » et ne compte pas comme un échec.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { io } = require('socket.io-client');

const server = (process.argv[2] ?? 'https://game-night-qnj2.onrender.com').replace(/\/+$/, '');
const nombre = Number(process.argv[3] ?? 3);
const NOMS = ['Camille', 'Sacha', 'Noé', 'Inès', 'Tom', 'Léa'];

const MINIMUM = { aventure: 6, imposteur: 3, loups: 5, manoir: 3, tournee: 2 };
const REGLAGES = {
  aventure: { adventureId: 'nuit-a-malbrume', assignMode: 'choice' },
  imposteur: { imposteurs: 1, parties: 1 },
  loups: { nuitSecondes: 15, debatSecondes: 30, voteSecondes: 30 },
  manoir: { des: 1, tourSecondes: 60, refutationSecondes: 30 },
  tournee: { cartes: 5 },
};

const log = (texte) => console.log(texte);

function connecter() {
  return new Promise((resolve, reject) => {
    const socket = io(server, { timeout: 90000, reconnection: false });
    socket.events = [];
    socket.onAny((event, payload) => socket.events.push({ event, payload }));
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (e) => reject(new Error(`connexion impossible : ${e.message}`)));
  });
}

function envoyer(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} : pas d'accusé en 20 s`)), 20000);
    socket.emit(event, payload, (ack) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function essayer(gameId, joueurs, ids) {
  const clients = [];
  try {
    const tv = await connecter();
    clients.push(tv);
    const cree = await envoyer(tv, 'tv:create', { protocol: 1 });
    if (!cree?.ok) throw new Error(`tv:create refusé : ${JSON.stringify(cree)}`);
    const phones = [];
    for (const name of NOMS.slice(0, joueurs)) {
      const c = await connecter();
      clients.push(c);
      const ack = await envoyer(c, 'player:join', { protocol: 1, code: cree.code.toLowerCase(), name });
      if (!ack?.ok) throw new Error(`player:join refusé : ${JSON.stringify(ack)}`);
      phones.push(c);
    }
    const hote = phones[0];
    const choix = await envoyer(hote, 'menu:select', { gameId, settings: REGLAGES[gameId] });
    if (!choix?.ok) {
      if (choix?.error?.code === 'PLAYER_COUNT_MISMATCH' && joueurs < MINIMUM[gameId]) {
        return `REFUS ATTENDU (minimum ${MINIMUM[gameId]} joueurs, ${joueurs} présents) : ${choix.error.code}`;
      }
      throw new Error(`menu:select refusé : ${JSON.stringify(choix)}`);
    }
    if (gameId === 'aventure') {
      const perso = ids.slice(0, joueurs);
      for (let i = 0; i < phones.length; i += 1) {
        const ack = await envoyer(phones[i], 'character:choose', { characterId: perso[i] });
        if (!ack?.ok) throw new Error(`character:choose refusé : ${JSON.stringify(ack)}`);
      }
      const start = await envoyer(hote, 'game:start', {});
      if (!start?.ok) throw new Error(`game:start refusé : ${JSON.stringify(start)}`);
    }
    await pause(1500);
    const vusTv = tv.events.map((e) => e.event);
    const attendus = gameId === 'aventure' ? ['scene:state', 'narration:line'] : ['game:state'];
    const privesRecus = phones.filter((p) => p.events.some((e) => e.event === 'game:private' || e.event === 'character:state')).length;
    if (!attendus.some((a) => vusTv.includes(a))) {
      throw new Error(`lancement non confirmé, événements télé : ${[...new Set(vusTv)].join(', ')}`);
    }
    return `OK (salle ${cree.code}, événements télé : ${[...new Set(vusTv)].join(', ')} ; téléphones avec vue privée : ${privesRecus}/${joueurs})`;
  } finally {
    for (const c of clients) c.disconnect();
  }
}

async function main() {
  const debut = Date.now();
  log(`Fumée sur ${server} avec ${nombre} clients`);
  // Premier appel : réveille le serveur s'il dort, et lit le /health.
  const sante = await fetch(`${server}/health`, { signal: AbortSignal.timeout(120000) });
  log(`/health ${sante.status} après ${((Date.now() - debut) / 1000).toFixed(1)} s : ${await sante.text()}`);

  // Personnages de l'aventure, lus sur la salle (liste fournie par la télé).
  const tv = await connecter();
  const cree = await envoyer(tv, 'tv:create', { protocol: 1 });
  // Nuit à Malbrume exige exactement 6 joueurs : la sonde en fait entrer 6.
  const sondes = [];
  for (const name of NOMS) {
    const c = await connecter();
    await envoyer(c, 'player:join', { protocol: 1, code: cree.code.toLowerCase(), name });
    sondes.push(c);
  }
  const hote = sondes[0];
  const ack = await envoyer(hote, 'menu:select', { gameId: 'aventure', settings: REGLAGES.aventure });
  await pause(1000);
  const evenement = tv.events.find((e) => e.event === 'adventure:selected');
  const ids = (evenement?.payload?.characters ?? evenement?.payload?.adventure?.characters ?? []).map((c) => c.id);
  tv.disconnect();
  for (const c of sondes) c.disconnect();
  if (!ack?.ok || ids.length === 0) throw new Error(`liste des personnages introuvable : ${JSON.stringify(ack)}`);

  let echecs = 0;
  for (const gameId of Object.keys(REGLAGES)) {
    try {
      log(`- ${gameId} : ${await essayer(gameId, nombre, ids)}`);
    } catch (e) {
      echecs += 1;
      log(`- ${gameId} : ÉCHEC ${e.message}`);
    }
  }
  log(echecs === 0 ? 'Fumée réussie.' : `Fumée en échec : ${echecs} jeu(x).`);
  process.exit(echecs === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(`Échec : ${e.message}`);
  process.exit(1);
});
