// Passerelle Socket.IO : traduit les événements des clients (docs/protocol.md) en actions
// du moteur via le RoomManager, et associe chaque socket à sa télé ou à son joueur.
// Un client n'envoie jamais son playerId : il est déduit du socket.

import { channels } from './rooms.js';
import {
  ProtocolError,
  ERROR_MESSAGES,
  payloadObject,
  checkProtocol,
  roomCode,
  token as parseToken,
  playerName,
  identifier,
  optionalIdentifier,
  stepId,
  assignMode,
  answer,
  audioSettings
} from './validation.js';

/** Événements de jeu envoyés par un téléphone : charge utile -> action du moteur. */
const GAME_EVENTS = {
  'host:openAdventures': () => ({ type: 'OPEN_ADVENTURES' }),
  'host:back': () => ({ type: 'BACK' }),
  'adventure:select': (p) => ({ type: 'SELECT_ADVENTURE', adventureId: identifier(p.adventureId, 'Aventure') }),
  'character:mode': (p) => ({ type: 'SET_ASSIGN_MODE', mode: assignMode(p.mode) }),
  'character:choose': (p) => ({ type: 'CHOOSE_CHARACTER', characterId: optionalIdentifier(p.characterId, 'Personnage') }),
  'game:start': () => ({ type: 'START' }),
  'game:skip': (p) => ({ type: 'SKIP', stepId: stepId(p.stepId) }),
  'game:pause': () => ({ type: 'PAUSE' }),
  'game:resume': () => ({ type: 'RESUME' }),
  'game:restart': () => ({ type: 'RESTART' }),
  'audio:set': (p) => ({ type: 'SOUND_SETTINGS', ...audioSettings(p) }),
  'vote:cast': (p) => ({ type: 'VOTE', voteId: identifier(p.voteId, 'Vote'), choiceId: identifier(p.choiceId, 'Choix') }),
  'action:perform': (p) => ({
    type: 'PERSONAL_ACTION',
    voteId: identifier(p.voteId, 'Vote'),
    actionId: identifier(p.actionId, 'Action')
  }),
  'item:examine': (p) => ({ type: 'ITEM_EXAMINE', itemId: identifier(p.itemId, 'Objet') }),
  'item:show': (p) => ({ type: 'ITEM_SHOW', itemId: identifier(p.itemId, 'Objet') }),
  'puzzle:answer': (p) => ({ type: 'ANSWER', puzzleId: identifier(p.puzzleId, 'Énigme'), answer: answer(p.answer) }),
  'puzzle:requestHint': (p) => ({ type: 'HINT', puzzleId: identifier(p.puzzleId, 'Énigme') })
};

const HOST_RE = /^[a-z0-9.\-]+(:\d{1,5})?$|^\[[0-9a-f:]+\](:\d{1,5})?$/i;

function errorReply(code, message, details) {
  const error = { code, message: message ?? ERROR_MESSAGES[code] ?? code };
  if (details !== undefined) error.details = details;
  return { ok: false, error };
}

/**
 * Adresse publique (contenu du QR) : PUBLIC_URL si fournie, sinon déduite de la requête.
 */
export function publicBaseUrl(publicUrl, handshake) {
  if (publicUrl) return publicUrl.replace(/\/+$/, '');
  const headers = handshake?.headers ?? {};
  const forwardedHost = typeof headers['x-forwarded-host'] === 'string' ? headers['x-forwarded-host'].split(',')[0].trim() : '';
  const rawHost = forwardedHost || (typeof headers.host === 'string' ? headers.host : '');
  const host = HOST_RE.test(rawHost) ? rawHost : 'localhost';
  const forwardedProto = typeof headers['x-forwarded-proto'] === 'string' ? headers['x-forwarded-proto'].split(',')[0].trim() : '';
  const proto = forwardedProto === 'https' || forwardedProto === 'http' ? forwardedProto : handshake?.secure ? 'https' : 'http';
  return `${proto}://${host}`;
}

/**
 * Branche les gestionnaires d'événements sur un serveur Socket.IO.
 * @param {import('socket.io').Server} io
 * @param {import('./rooms.js').RoomManager} manager
 * @param {{ publicUrl?: string|null, rateLimit?: { windowMs: number, max: number }, logger?: Console }} [options]
 */
export function attachGateway(io, manager, options = {}) {
  const logger = options.logger ?? console;
  const rate = options.rateLimit ?? { windowMs: 2000, max: 40 };

  manager.send = (channel, event, payload) => io.to(channel).emit(event, payload);
  manager.onRoomClosed = (code) => {
    for (const socket of io.of('/').sockets.values()) {
      if (socket.data.session?.code === code) unbind(socket);
    }
  };

  function socketById(id) {
    return io.of('/').sockets.get(id) ?? null;
  }

  function bindTv(socket, room) {
    socket.join([channels.room(room.code), channels.tv(room.code)]);
    socket.data.session = { code: room.code, role: 'tv' };
  }

  function bindPlayer(socket, room, playerId) {
    socket.join([channels.room(room.code), channels.player(room.code, playerId)]);
    socket.data.session = { code: room.code, role: 'player', playerId };
  }

  function unbind(socket) {
    const s = socket.data.session;
    if (!s) return;
    socket.leave(channels.room(s.code));
    if (s.role === 'tv') socket.leave(channels.tv(s.code));
    else socket.leave(channels.player(s.code, s.playerId));
    socket.data.session = null;
  }

  /** Coupe l'association courante du socket (déconnexion, ou nouvelle salle). */
  function detach(socket) {
    const s = socket.data.session;
    if (!s) return;
    const room = manager.getRoom(s.code);
    unbind(socket);
    if (!room) return;
    if (s.role === 'tv') manager.detachTv(room, socket.id);
    else manager.playerDisconnected(room, s.playerId, socket.id);
  }

  /** Prévient et détache un ancien socket remplacé par une reprise ailleurs. */
  function replace(oldSocketId) {
    const old = socketById(oldSocketId);
    if (!old) return;
    unbind(old);
    old.emit('session:replaced', { reason: 'resumed_elsewhere' });
  }

  /** Session joueur active du socket, ou erreur. */
  function playerSession(socket) {
    const s = socket.data.session;
    if (!s) throw new ProtocolError('BAD_REQUEST', ERROR_MESSAGES.NO_SESSION);
    if (s.role !== 'player') throw new ProtocolError('NOT_ALLOWED', ERROR_MESSAGES.NOT_ALLOWED);
    const room = manager.getRoom(s.code);
    if (!room) throw new ProtocolError('ROOM_NOT_FOUND', ERROR_MESSAGES.ROOM_NOT_FOUND);
    if (room.sockets.get(s.playerId) !== socket.id) throw new ProtocolError('BAD_TOKEN', ERROR_MESSAGES.BAD_TOKEN);
    return { room, playerId: s.playerId };
  }

  /** Session télé active du socket (playerId null), ou erreur. */
  function tvSession(socket) {
    const s = socket.data.session;
    const room = manager.getRoom(s.code);
    if (!room) throw new ProtocolError('ROOM_NOT_FOUND', ERROR_MESSAGES.ROOM_NOT_FOUND);
    if (room.tvSocketId !== socket.id) throw new ProtocolError('BAD_TOKEN', ERROR_MESSAGES.BAD_TOKEN);
    return { room, playerId: null };
  }

  io.on('connection', (socket) => {
    socket.data.session = null;
    const hits = [];

    /** Enveloppe commune : accusé facultatif, charge utile objet, limite de débit, erreurs. */
    function on(event, handler) {
      socket.on(event, (payload, ack) => {
        if (typeof payload === 'function' && ack === undefined) {
          ack = payload;
          payload = undefined;
        }
        const reply = typeof ack === 'function' ? ack : () => {};
        const now = Date.now();
        while (hits.length && now - hits[0] > rate.windowMs) hits.shift();
        if (hits.length >= rate.max) {
          reply(errorReply('RATE_LIMITED', 'Trop de requêtes, ralentissez.'));
          return;
        }
        hits.push(now);
        try {
          handler(payloadObject(payload), reply);
        } catch (e) {
          if (e instanceof ProtocolError) reply(errorReply(e.code, e.message));
          else {
            logger.error(`[socket] Erreur sur ${event} : ${e.stack || e.message}`);
            reply(errorReply('INTERNAL', 'Erreur interne du serveur.'));
          }
        }
      });
    }

    // --- Télé ---------------------------------------------------------------

    on('tv:create', (p, reply) => {
      checkProtocol(p);
      let room = manager.createRoom();
      if (!room && manager.reclaimRoom()) room = manager.createRoom();
      if (!room) throw new ProtocolError('BAD_REQUEST', ERROR_MESSAGES.SERVER_BUSY);
      detach(socket);
      manager.attachTv(room, socket.id);
      bindTv(socket, room);
      const joinUrl = `${publicBaseUrl(options.publicUrl, socket.handshake)}/?code=${room.code}`;
      reply({ ok: true, code: room.code, tvToken: room.tvToken, joinUrl, games: manager.menuGames() });
      socket.emit('room:state', manager.roomState(room));
    });

    on('tv:resume', (p, reply) => {
      checkProtocol(p);
      const code = roomCode(p.code);
      const tvToken = parseToken(p.tvToken);
      const room = manager.getRoom(code);
      if (!room) throw new ProtocolError('ROOM_NOT_FOUND', ERROR_MESSAGES.ROOM_NOT_FOUND);
      if (room.tvToken !== tvToken) throw new ProtocolError('BAD_TOKEN', ERROR_MESSAGES.BAD_TOKEN);
      const s = socket.data.session;
      if (!(s && s.role === 'tv' && s.code === code)) detach(socket);
      const previous = manager.attachTv(room, socket.id);
      if (previous) replace(previous);
      bindTv(socket, room);
      reply({ ok: true });
      socket.emit('session:sync', manager.sync(room, { role: 'tv' }));
    });

    // Appui sur la télécommande : action de jeu déclarée par le module (tvActions).
    on('tv:action', (p, reply) => {
      const type = identifier(p.type, 'Action');
      const data = p.data === undefined || p.data === null ? {} : payloadObject(p.data);
      const s = socket.data.session;
      if (!s || s.role !== 'tv') throw new ProtocolError('NOT_ALLOWED', ERROR_MESSAGES.NOT_ALLOWED);
      const room = manager.getRoom(s.code);
      if (!room) throw new ProtocolError('ROOM_NOT_FOUND', ERROR_MESSAGES.ROOM_NOT_FOUND);
      if (room.tvSocketId !== socket.id) throw new ProtocolError('BAD_TOKEN', ERROR_MESSAGES.BAD_TOKEN);
      const r = manager.tvAction(room, type, data);
      if (r.error) return reply(errorReply(r.error.code, r.error.message, r.error.details));
      reply({ ok: true, ...(r.ack || {}) });
      manager.route(room, r.messages, r.now);
      return undefined;
    });

    // --- Téléphone : arrivée, reprise, départ --------------------------------

    on('player:join', (p, reply) => {
      checkProtocol(p);
      const code = roomCode(p.code);
      const name = playerName(p.name);
      const room = manager.getRoom(code);
      if (!room) throw new ProtocolError('ROOM_NOT_FOUND', ERROR_MESSAGES.ROOM_NOT_FOUND);
      // Un téléphone = une place : pas de joueurs fantômes depuis un socket déjà assis.
      const s = socket.data.session;
      if (s?.role === 'player' && s.code === code) throw new ProtocolError('NOT_ALLOWED', ERROR_MESSAGES.ALREADY_SEATED);
      const r = manager.join(room, name);
      if (r.error) return reply(errorReply(r.error.code, r.error.message, r.error.details));
      detach(socket);
      manager.attachPlayer(room, r.playerId, socket.id);
      bindPlayer(socket, room, r.playerId);
      reply({ ok: true, playerId: r.playerId, token: r.token });
      socket.emit('session:sync', manager.sync(room, { role: 'player', playerId: r.playerId }));
      manager.route(room, r.messages, r.now);
      manager.checkStaleHost(room);
      return undefined;
    });

    on('player:resume', (p, reply) => {
      checkProtocol(p);
      const code = roomCode(p.code);
      const tok = parseToken(p.token);
      const room = manager.getRoom(code);
      if (!room) throw new ProtocolError('ROOM_NOT_FOUND', ERROR_MESSAGES.ROOM_NOT_FOUND);
      const playerId = manager.playerIdForToken(room, tok);
      if (!playerId) throw new ProtocolError('BAD_TOKEN', ERROR_MESSAGES.BAD_TOKEN);
      const s = socket.data.session;
      if (!(s && s.role === 'player' && s.code === code && s.playerId === playerId)) detach(socket);
      const previous = manager.attachPlayer(room, playerId, socket.id);
      if (previous) replace(previous);
      bindPlayer(socket, room, playerId);
      const r = manager.reconnect(room, playerId);
      reply({ ok: true, playerId });
      socket.emit('session:sync', manager.sync(room, { role: 'player', playerId }));
      if (!r.error) manager.route(room, r.messages, r.now);
      manager.checkStaleHost(room);
    });

    on('player:leave', (p, reply) => {
      const { room, playerId } = playerSession(socket);
      const r = manager.leave(room, playerId);
      if (r.error) return reply(errorReply(r.error.code, r.error.message, r.error.details));
      unbind(socket);
      reply({ ok: true });
      manager.route(room, r.messages, r.now);
      manager.checkStaleHost(room);
      return undefined;
    });

    // --- Téléphone : menu de la plateforme et modules de jeu (protocol §16) ----

    on('menu:list', (p, reply) => {
      playerSession(socket);
      reply({ ok: true, games: manager.menuGames() });
    });

    on('menu:select', (p, reply) => {
      const gameId = identifier(p.gameId, 'Jeu');
      const settings = p.settings === undefined || p.settings === null ? {} : payloadObject(p.settings);
      // La télécommande (OK sur une carte) lance le jeu au nom de l'hôte ; mêmes contrôles ensuite.
      let { room, playerId } = socket.data.session?.role === 'tv' ? tvSession(socket) : playerSession(socket);
      if (playerId === null) {
        const host = room.state.players.find((p) => p.isHost);
        if (!host) throw new ProtocolError('BAD_REQUEST', 'Aucun joueur dans la salle.');
        playerId = host.id;
      }
      const r = manager.selectGame(room, playerId, gameId, settings);
      if (r.error) return reply(errorReply(r.error.code, r.error.message, r.error.details));
      reply({ ok: true, ...(r.ack || {}) });
      manager.route(room, r.messages, r.now);
      return undefined;
    });

    // L'hôte parcourt le menu : la télé met en avant le jeu regardé (gameId null = aucun).
    on('menu:highlight', (p, reply) => {
      const gameId = optionalIdentifier(p.gameId, 'Jeu');
      const { room, playerId } = playerSession(socket);
      const r = manager.highlightGame(room, playerId, gameId);
      if (r.error) return reply(errorReply(r.error.code, r.error.message, r.error.details));
      reply({ ok: true });
      manager.route(room, r.messages, r.now);
      return undefined;
    });

    on('menu:return', (p, reply) => {
      const { room, playerId } = playerSession(socket);
      const r = manager.returnToMenu(room, playerId);
      if (r.error) return reply(errorReply(r.error.code, r.error.message, r.error.details));
      reply({ ok: true });
      manager.route(room, r.messages, r.now);
      return undefined;
    });

    on('game:action', (p, reply) => {
      const type = identifier(p.type, 'Action');
      const data = p.data === undefined || p.data === null ? {} : payloadObject(p.data);
      const { room, playerId } = playerSession(socket);
      const r = manager.gameAction(room, playerId, type, data);
      if (r.error) return reply(errorReply(r.error.code, r.error.message, r.error.details));
      reply({ ok: true, ...(r.ack || {}) });
      manager.route(room, r.messages, r.now);
      return undefined;
    });

    // --- Téléphone : actions de jeu (aventure) --------------------------------

    for (const [event, toAction] of Object.entries(GAME_EVENTS)) {
      on(event, (p, reply) => {
        const action = toAction(p);
        const { room, playerId } = playerSession(socket);
        const r = manager.apply(room, { ...action, playerId });
        if (r.error) return reply(errorReply(r.error.code, r.error.message, r.error.details));
        reply({ ok: true, ...(r.ack || {}) });
        manager.route(room, r.messages, r.now);
        return undefined;
      });
    }

    socket.on('disconnect', () => detach(socket));
  });
}
