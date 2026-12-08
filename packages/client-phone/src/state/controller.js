// Contrôleur : relie le socket au réducteur et expose les commandes de la manette.
// Indépendant de React (le socket et le stockage sont injectés) pour être testable
// contre le vrai serveur.

import { initialState, reducer, SERVER_EVENT_NAMES } from './reducer.js';
import { messageFor, SILENT_CODES } from '../messages.js';

export const PROTOCOL_VERSION = 1;
const ACK_TIMEOUT_MS = 8000;
const TOAST_MS = 3000;
const BACK_MS = 2000;
const HOST_BANNER_MS = 4000;

const failure = (code) => ({ ok: false, error: { code, message: code } });

/**
 * @param {object} options
 * @param {import('socket.io-client').Socket} options.socket créé avec autoConnect: false
 * @param {ReturnType<import('./storage.js').createSessionStorage>} options.storage
 * @param {string|null} [options.urlCode] code lu dans ?code= (QR)
 * @param {() => number} [options.now]
 */
export function createController({ socket, storage, urlCode = null, now = Date.now }) {
  const listeners = new Set();
  const timers = new Map();
  const code = urlCode ? String(urlCode).trim().toUpperCase().slice(0, 4) : null;

  // Un QR d'une autre salle l'emporte sur l'ancien jeton.
  const stored = storage.load();
  let session = stored && (!code || stored.code === code) ? stored : null;

  let snapshot = {
    game: initialState,
    // join : formulaire · resuming : reprise · room : dans la salle · closed · replaced
    screen: session ? 'resuming' : 'join',
    connection: 'connecting', // connecting · online · offline
    justBack: false,
    toast: null,
    becameHost: false,
    joinError: null,
    joining: false,
    initialCode: code ?? stored?.code ?? ''
  };

  function update(patch) {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach((l) => l());
  }

  function later(key, ms, fn) {
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(fn, ms));
  }

  function dispatch(action) {
    const before = snapshot.game;
    const game = reducer(before, action);
    if (game === before) return;
    update({ game });
    watchHost(before, game);
  }

  /** Bandeau « Vous êtes maintenant l'hôte » quand le rôle change de mains. */
  function watchHost(before, after) {
    const was = before.room?.players.find((p) => p.id === before.playerId);
    const is = after.room?.players.find((p) => p.id === after.playerId);
    if (was && is && !was.isHost && is.isHost) {
      update({ becameHost: true });
      later('host', HOST_BANNER_MS, () => update({ becameHost: false }));
    }
  }

  function toast(text) {
    update({ toast: text });
    later('toast', TOAST_MS, () => update({ toast: null }));
  }

  function forget(patch) {
    session = null;
    storage.clear();
    update({ game: initialState, screen: 'join', joining: false, justBack: false, ...patch });
  }

  /** Émet un événement et résout avec l'accusé (jamais de rejet). */
  function request(event, payload = {}) {
    // Hors ligne, rien n'est mis en file : une action rejouée plus tard serait périmée.
    if (!socket.connected) return Promise.resolve(failure('OFFLINE'));
    return new Promise((resolve) => {
      socket.timeout(ACK_TIMEOUT_MS).emit(event, payload, (err, ack) => {
        resolve(err ? failure('TIMEOUT') : (ack ?? failure('INTERNAL')));
      });
    });
  }

  /**
   * Émet une commande ; un refus s'affiche dans le bandeau. `serverText` : pour ces codes, le
   * texte précis du serveur est affiché (ex. « Manches : valeur hors bornes. »).
   */
  async function command(event, payload, serverText = []) {
    const ack = await request(event, payload);
    if (!ack.ok && !SILENT_CODES.includes(ack.error?.code)) {
      const code = ack.error?.code;
      toast(serverText.includes(code) && ack.error?.message ? ack.error.message : messageFor(code));
    }
    return ack;
  }

  async function resume() {
    if (!session) return;
    const ack = await request('player:resume', { protocol: PROTOCOL_VERSION, code: session.code, token: session.token });
    if (ack.ok) {
      dispatch({ type: 'joined', playerId: ack.playerId });
      update({ screen: 'room', initialCode: session?.code ?? snapshot.initialCode });
      return;
    }
    const errorCode = ack.error?.code;
    if (errorCode === 'ROOM_NOT_FOUND' || errorCode === 'BAD_TOKEN') {
      forget({ joinError: { field: 'code', text: messageFor(errorCode) } });
    } else if (errorCode !== 'OFFLINE') {
      later('resume', 2500, resume);
    }
  }

  // ---- Socket ---------------------------------------------------------------

  for (const event of SERVER_EVENT_NAMES) {
    socket.on(event, (payload) => {
      // Après un départ, les messages encore en vol sont ignorés.
      if (snapshot.screen === 'join' && !snapshot.joining) return;
      dispatch({ type: 'server', event, payload, now: now() });
      if (event === 'session:sync' && snapshot.screen === 'resuming') update({ screen: 'room' });
    });
  }

  socket.on('connect', () => {
    const wasOffline = snapshot.connection === 'offline';
    update({ connection: 'online' });
    if (wasOffline && session) {
      update({ justBack: true });
      later('back', BACK_MS, () => update({ justBack: false }));
    }
    resume();
  });

  socket.on('disconnect', (reason) => {
    if (snapshot.screen === 'replaced') return;
    update({ connection: 'offline', justBack: false, joining: false });
    // Coupure décidée par le serveur : Socket.IO ne se reconnecte pas tout seul.
    if (reason === 'io server disconnect') socket.connect();
  });

  socket.on('connect_error', () => {
    if (snapshot.connection !== 'offline') update({ connection: snapshot.game.room ? 'offline' : 'connecting' });
  });

  socket.on('session:replaced', () => {
    // La place est ouverte ailleurs : on s'arrête, sans effacer le jeton partagé entre onglets.
    session = null;
    update({ screen: 'replaced' });
    socket.disconnect();
  });

  socket.on('room:closed', () => {
    forget({ screen: 'closed', joinError: null, initialCode: '' });
  });

  // ---- Commandes ------------------------------------------------------------

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,

    connect() {
      socket.connect();
    },
    /** Retour au premier plan (Safari coupe les sockets des onglets en veille). */
    wake() {
      if (snapshot.screen !== 'replaced' && !socket.connected) socket.connect();
    },
    destroy() {
      timers.forEach(clearTimeout);
      timers.clear();
      socket.removeAllListeners();
      socket.disconnect();
    },

    async join(roomCode, name) {
      if (snapshot.joining) return;
      update({ joining: true, joinError: null });
      const wanted = roomCode.trim().toUpperCase();
      const ack = await request('player:join', { protocol: PROTOCOL_VERSION, code: wanted, name: name.trim() });
      if (ack.ok) {
        session = { code: wanted, token: ack.token };
        storage.save(session);
        dispatch({ type: 'joined', playerId: ack.playerId });
        update({ screen: 'room', joining: false, initialCode: wanted });
        return;
      }
      const errorCode = ack.error?.code;
      const field = errorCode === 'NAME_INVALID' || errorCode === 'NAME_TAKEN' ? 'name' : 'code';
      update({ joining: false, joinError: { field, text: messageFor(errorCode) } });
    },

    async leave() {
      const ack = await command('player:leave');
      if (ack.ok) forget({ joinError: null });
    },

    /** Depuis l'écran « salle fermée ». */
    joinAnother() {
      update({ screen: 'join', joinError: null });
    },

    /** Reprendre la main après « place ouverte ailleurs ». */
    takeBack() {
      session = storage.load();
      update({ screen: session ? 'resuming' : 'join', connection: 'connecting' });
      socket.connect();
    },

    // Menu GameNight (docs/protocol.md §16).
    /** Hôte : jeu regardé dans le menu, mis en avant sur la télé (null : retour à la liste). */
    highlightGame: (gameId) => request('menu:highlight', { gameId }),
    /** Hôte : lance le jeu avec ses réglages. */
    selectGame: (gameId, settings) => command('menu:select', { gameId, settings }, ['BAD_REQUEST', 'PLAYER_COUNT_MISMATCH']),
    /** Hôte : retour au menu après une partie (ou avant le lancement de l'aventure). */
    returnToMenu: () => command('menu:return'),
    /** Action de jeu d'un module autre que l'aventure. */
    gameAction: (type, data = {}) => command('game:action', { type, data }, ['BAD_REQUEST']),

    openAdventures: () => command('host:openAdventures'),
    back: () => command('host:back'),
    selectAdventure: (adventureId) => command('adventure:select', { adventureId }),
    setMode: (mode) => command('character:mode', { mode }),
    chooseCharacter: (characterId) => command('character:choose', { characterId }),
    start: () => command('game:start'),
    skip: () => {
      const stepId = snapshot.game.skipStepId;
      return command('game:skip', stepId === null ? {} : { stepId });
    },
    pause: () => command('game:pause'),
    resumeGame: () => command('game:resume'),
    restart: () => command('game:restart'),

    async vote(voteId, choiceId) {
      const ack = await command('vote:cast', { voteId, choiceId });
      if (ack.ok) dispatch({ type: 'voted', voteId, choiceId });
      return ack;
    },
    answer: (puzzleId, answer) => command('puzzle:answer', { puzzleId, answer }),
    requestHint: (puzzleId) => command('puzzle:requestHint', { puzzleId }),

    async performAction(voteId, actionId) {
      const ack = await command('action:perform', { voteId, actionId });
      if (ack.ok) dispatch({ type: 'acted', voteId, actionId });
      return ack;
    },
    chooseResult: (resultId, choice) => dispatch({ type: 'resultChoice', resultId, choice }),

    async examine(itemId) {
      const ack = await command('item:examine', { itemId });
      if (ack.ok) dispatch({ type: 'examined', itemId, examineText: ack.examineText });
      return ack;
    },
    async showItem(itemId) {
      const ack = await command('item:show', { itemId });
      if (ack.ok) dispatch({ type: 'shown', itemId });
      return ack;
    },
    markInventorySeen: () => dispatch({ type: 'inventorySeen' }),

    /** Hôte : volume (0 à 100) et/ou coupure du son de la télé. */
    setAudio: (settings) => command('audio:set', settings),

    markSecretsRead: () => dispatch({ type: 'secretsRead' }),
    dismissDeath: () => dispatch({ type: 'dismissDeath' }),
    dismissIntro: () => dispatch({ type: 'dismissIntro' }),
    dismissOutcome: () => dispatch({ type: 'dismissOutcome' })
  };
}
