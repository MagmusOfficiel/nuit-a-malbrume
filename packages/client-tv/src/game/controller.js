// Contrôleur de la télé : crée ou reprend la salle, alimente le réducteur.
// Indépendant de React (socket et stockage injectés) pour être testé contre le vrai serveur.

import { initialState, reducer, SERVER_EVENT_NAMES } from './reducer.js';

export const PROTOCOL_VERSION = 1;
export const ROOM_KEY = 'malbrume.tv.room';
const ACK_TIMEOUT_MS = 8000;
const RETRY_MS = 2500;

// Un stockage indisponible ne doit pas empêcher de jouer.
function loadRoom(storage, serverUrl) {
  try {
    const saved = JSON.parse(storage.getItem(ROOM_KEY));
    return saved?.code && saved.tvToken && saved.serverUrl === serverUrl ? saved : null;
  } catch {
    return null;
  }
}

function saveRoom(storage, value) {
  try {
    if (value) storage.setItem(ROOM_KEY, JSON.stringify(value));
    else storage.removeItem(ROOM_KEY);
  } catch {
    // La salle ne sera pas reprise après un redémarrage de la télé.
  }
}

/**
 * @param {object} options
 * @param {import('socket.io-client').Socket} options.socket créé avec autoConnect: false
 * @param {Storage} options.storage
 * @param {string} options.serverUrl un jeton n'est repris que sur le serveur qui l'a émis
 */
export function createTvController({ socket, storage, serverUrl, now = Date.now }) {
  const listeners = new Set();
  let retry = null;
  let session = loadRoom(storage, serverUrl);

  let snapshot = {
    game: initialState,
    // home : accueil · opening : création ou reprise · room : salle ouverte · replaced
    screen: session ? 'opening' : 'home',
    connection: 'connecting',
    joinUrl: session?.joinUrl ?? null,
    notice: null
  };

  function update(patch) {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach((l) => l());
  }

  function forget(patch) {
    session = null;
    saveRoom(storage, null);
    update({ game: initialState, screen: 'home', joinUrl: null, ...patch });
  }

  function request(event, payload) {
    return new Promise((resolve) => {
      socket.timeout(ACK_TIMEOUT_MS).emit(event, payload, (err, ack) => {
        resolve(err || !ack ? { ok: false, error: { code: 'TIMEOUT' } } : ack);
      });
    });
  }

  async function open() {
    clearTimeout(retry);
    if (!socket.connected) return;
    const resuming = Boolean(session);
    const ack = resuming
      ? await request('tv:resume', { protocol: PROTOCOL_VERSION, code: session.code, tvToken: session.tvToken })
      : await request('tv:create', { protocol: PROTOCOL_VERSION });
    if (snapshot.screen === 'home' || snapshot.screen === 'replaced') return;
    if (ack.ok) {
      if (!resuming) {
        session = { code: ack.code, tvToken: ack.tvToken, joinUrl: ack.joinUrl, serverUrl };
        saveRoom(storage, session);
      }
      const game = Array.isArray(ack.games) ? reducer(snapshot.game, { type: 'games', games: ack.games }) : snapshot.game;
      update({ screen: 'room', joinUrl: session.joinUrl, notice: null, game });
      return;
    }
    const code = ack.error?.code;
    if (resuming && (code === 'ROOM_NOT_FOUND' || code === 'BAD_TOKEN')) {
      forget({ notice: "La salle précédente n'existe plus." });
    } else if (code === 'TIMEOUT' || code === 'RATE_LIMITED') {
      retry = setTimeout(open, RETRY_MS);
    } else {
      forget({ notice: ack.error?.message ?? 'Impossible de créer la salle.' });
    }
  }

  for (const event of SERVER_EVENT_NAMES) {
    socket.on(event, (payload) => {
      if (snapshot.screen === 'home') return;
      const game = reducer(snapshot.game, { type: 'server', event, payload, now: now() });
      if (game !== snapshot.game) update({ game });
    });
  }

  socket.on('connect', () => {
    update({ connection: 'online' });
    if (snapshot.screen === 'opening' || snapshot.screen === 'room') open();
  });
  socket.on('disconnect', (reason) => {
    if (snapshot.screen === 'replaced') return;
    update({ connection: 'offline' });
    if (reason === 'io server disconnect') socket.connect();
  });
  socket.on('connect_error', () => {
    if (snapshot.connection !== 'offline') update({ connection: 'offline' });
  });
  socket.on('session:replaced', () => {
    update({ screen: 'replaced' });
    socket.disconnect();
  });
  socket.on('room:closed', () => forget({ notice: 'La salle a été fermée.' }));

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    /** Au montage : reprend la salle mémorisée, s'il y en a une. */
    start() {
      if (session) socket.connect();
    },
    createRoom() {
      if (snapshot.screen !== 'home') return;
      update({ screen: 'opening', notice: null, connection: 'connecting' });
      if (socket.connected) open();
      else socket.connect();
    },
    /** Abandonne la salle depuis la télé : le serveur la supprimera, faute de connexion. */
    closeRoom() {
      clearTimeout(retry);
      forget({ notice: null });
      socket.disconnect();
    },
    /** Action de jeu de la télé (tv:action), ex. carte suivante à l'appui sur la télécommande. */
    tvAction(type, data = {}) {
      if (snapshot.screen !== 'room' || !socket.connected) return Promise.resolve({ ok: false, error: { code: 'OFFLINE' } });
      return request('tv:action', { type, data });
    },
    /** OK sur une carte du menu : lance le jeu (menu:select, au nom de l'hôte). */
    selectGame(gameId, settings = {}) {
      if (snapshot.screen !== 'room' || !socket.connected) return Promise.resolve({ ok: false, error: { code: 'OFFLINE' } });
      return request('menu:select', { gameId, settings });
    },
    takeBack() {
      session = loadRoom(storage, serverUrl);
      update({ screen: session ? 'opening' : 'home', connection: 'connecting' });
      if (session) socket.connect();
    },
    destroy() {
      clearTimeout(retry);
      socket.removeAllListeners();
      socket.disconnect();
    }
  };
}
