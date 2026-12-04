// Gestionnaire de salles : l'adaptateur entre le moteur pur et le monde réel.
// Il détient l'état de chaque salle, les jetons, les minuteurs (setTimeout), la présence
// des joueurs et le nettoyage des salles inactives. Il ne connaît pas Socket.IO : il envoie
// les messages par une fonction `send(channel, event, payload)` fournie par la passerelle.
// Horloge, aléa, générateur de jetons et minuteurs sont injectables pour les tests.

import { randomUUID } from 'node:crypto';
import {
  createRoomState,
  applyAction,
  buildSync,
  roomStatePayload,
  currentSound,
  getAdventure,
  ROOM,
  PRE_GAME_PHASES
} from '@malbrume/engine';

/** Noms des salons Socket.IO (docs/protocol.md §1). */
export const channels = {
  room: (code) => `room:${code}`,
  tv: (code) => `tv:${code}`,
  player: (code, playerId) => `player:${code}:${playerId}`
};

// Événements minutés : le serveur ajoute `deadline`, l'échéance absolue (horloge du serveur, ms).
const DEADLINE_FROM_REMAINING = new Set(['vote:open', 'puzzle:open']);
const DEADLINE_FROM_DURATION = new Set(['narration:line', 'vote:result', 'death:announce']);

export class RoomManager {
  /**
   * @param {object} options
   * @param {Map<string, object>} options.catalog aventures jouables (id -> aventure)
   * @param {(channel: string, event: string, payload: object) => void} [options.send]
   * @param {() => number} [options.clock] horloge en ms
   * @param {() => number} [options.random] aléa dans [0, 1[
   * @param {() => string} [options.uuid] générateur de jetons opaques
   * @param {{ setTimeout: Function, clearTimeout: Function }} [options.timers]
   * @param {number} [options.idleTtlMs] suppression d'une salle sans aucune connexion
   * @param {number} [options.graceMs] délai avant qu'un joueur coupé ne soit plus attendu au vote
   * @param {number} [options.hostTransferMs] délai avant transmission du rôle d'hôte
   * @param {number} [options.maxRooms] nombre maximal de salles ouvertes
   * @param {(code: string, reason: string) => void} [options.onRoomClosed]
   * @param {Pick<Console, 'info'|'warn'|'error'>} [options.logger]
   */
  constructor(options = {}) {
    this.catalog = options.catalog ?? new Map();
    this.send = options.send ?? (() => {});
    this.clock = options.clock ?? Date.now;
    this.random = options.random ?? Math.random;
    this.uuid = options.uuid ?? randomUUID;
    this.timers = options.timers ?? { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };
    this.idleTtlMs = options.idleTtlMs ?? ROOM.IDLE_TTL_MS;
    this.graceMs = options.graceMs ?? ROOM.DISCONNECT_GRACE_MS;
    this.hostTransferMs = options.hostTransferMs ?? ROOM.HOST_TRANSFER_MS;
    this.maxRooms = options.maxRooms ?? 500;
    this.onRoomClosed = options.onRoomClosed ?? (() => {});
    this.logger = options.logger ?? console;
    /** @type {Map<string, object>} */
    this.rooms = new Map();
  }

  env() {
    return { catalog: this.catalog, random: this.random, now: this.clock() };
  }

  // -------------------------------------------------------------------------
  // Salles
  // -------------------------------------------------------------------------

  generateCode() {
    const alphabet = ROOM.CODE_ALPHABET;
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      let code = '';
      for (let i = 0; i < ROOM.CODE_LENGTH; i += 1) {
        const r = Number(this.random());
        const idx = Math.min(alphabet.length - 1, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * alphabet.length)));
        code += alphabet[idx];
      }
      if (!this.rooms.has(code)) return code;
    }
    return null;
  }

  /** Crée une salle et renvoie l'enregistrement, ou null si le serveur est saturé. */
  createRoom() {
    if (this.rooms.size >= this.maxRooms) return null;
    const code = this.generateCode();
    if (!code) return null;
    const now = this.clock();
    const room = {
      code,
      state: createRoomState({ code }),
      tvToken: this.uuid(),
      tvSocketId: null,
      tokens: new Map(), // jeton -> playerId
      playerTokens: new Map(), // playerId -> jeton
      sockets: new Map(), // playerId -> socketId courant
      presence: new Map(), // playerId -> { awayTimer, hostTimer, disconnectedAt }
      timer: null, // { id, handle } minuteur de jeu armé
      nextPlayerNumber: 1,
      createdAt: now,
      idleSince: now
    };
    this.rooms.set(code, room);
    return room;
  }

  /**
   * Serveur saturé : libère une salle abandonnée (aucune connexion, partie non lancée), la moins
   * peuplée puis la plus ancienne. Sans cela, un seul client créant des salles en boucle bloque
   * tout le monde pendant `idleTtlMs`. Une partie lancée n'est jamais sacrifiée.
   */
  reclaimRoom() {
    const [victim] = [...this.rooms.values()]
      .filter((r) => r.idleSince !== null && PRE_GAME_PHASES.includes(r.state.phase))
      .sort((a, b) => a.state.players.length - b.state.players.length || a.idleSince - b.idleSince);
    return victim ? this.closeRoom(victim.code, 'expired') : false;
  }

  getRoom(code) {
    return (typeof code === 'string' && this.rooms.get(code)) || null;
  }

  /** Supprime une salle : minuteurs annulés, `room:closed` envoyé à la salle. */
  closeRoom(code, reason = 'expired') {
    const room = this.rooms.get(code);
    if (!room) return false;
    this.clearGameTimer(room);
    for (const playerId of room.presence.keys()) this.clearPresence(room, playerId);
    this.rooms.delete(code);
    this.send(channels.room(code), 'room:closed', { reason });
    this.onRoomClosed(code, reason);
    return true;
  }

  closeAll(reason = 'shutdown') {
    for (const code of [...this.rooms.keys()]) this.closeRoom(code, reason);
  }

  /** Supprime les salles sans aucune connexion depuis `idleTtlMs`. Renvoie les codes supprimés. */
  sweep() {
    const now = this.clock();
    const removed = [];
    for (const room of [...this.rooms.values()]) {
      if (room.idleSince !== null && now - room.idleSince >= this.idleTtlMs) {
        this.closeRoom(room.code, 'expired');
        removed.push(room.code);
      }
    }
    return removed;
  }

  updateIdle(room) {
    const connected = room.tvSocketId !== null || room.sockets.size > 0;
    if (connected) room.idleSince = null;
    else if (room.idleSince === null) room.idleSince = this.clock();
  }

  // -------------------------------------------------------------------------
  // Moteur : application d'une action, routage des messages, minuteurs
  // -------------------------------------------------------------------------

  /**
   * Applique une action au moteur et met à jour l'état et les minuteurs, sans rien envoyer.
   * @returns {{ error: null|{code:string,message:string}, messages: object[], ack: object|null, now: number }}
   */
  apply(room, action) {
    const now = this.clock();
    let result;
    try {
      result = applyAction(room.state, { ...action, now }, { catalog: this.catalog, random: this.random, now });
    } catch (e) {
      this.logger.error(`[salle ${room.code}] Erreur du moteur sur ${action.type} : ${e.stack || e.message}`);
      return { error: { code: 'INTERNAL', message: 'Erreur interne du serveur.' }, messages: [], ack: null, now };
    }
    if (result.error) return { error: result.error, messages: [], ack: null, now };
    const messages = this.withMusicUpdate(room.state, result.state, result.messages);
    room.state = result.state;
    this.syncGameTimer(room);
    return { error: null, messages, ack: result.ack, now };
  }

  soundOf(state) {
    return currentSound(getAdventure(this.catalog, state.adventureId), state);
  }

  /**
   * Ajoute `sound:music` (télé seule) quand la musique ou le palier de Menace change sans
   * qu'un `scene:state` ou un `ending:show` du même lot ne l'ait déjà annoncé.
   */
  withMusicUpdate(before, after, messages) {
    const next = this.soundOf(after);
    if (!next) return messages;
    const announced = messages.findLast((m) => m.event === 'scene:state' || m.event === 'ending:show');
    const known = announced ? announced.payload.sound : this.soundOf(before);
    if (!known || (known.music === next.music && known.menaceTier === next.menaceTier)) return messages;
    const payload = { music: next.music, menaceTier: next.menaceTier, menace: after.menace };
    return [...messages, { to: 'tv', event: 'sound:music', payload }];
  }

  /** Envoie les messages du moteur sur les bons salons, enrichis de l'échéance absolue. */
  route(room, messages, now = this.clock()) {
    for (const { to, event, payload } of messages) {
      let channel;
      if (to === 'room') channel = channels.room(room.code);
      else if (to === 'tv') channel = channels.tv(room.code);
      else if (to && typeof to === 'object' && typeof to.playerId === 'string') channel = channels.player(room.code, to.playerId);
      else {
        this.logger.warn(`[salle ${room.code}] Destinataire inconnu pour ${event}`);
        continue;
      }
      this.send(channel, event, this.withDeadline(room, event, payload, now));
    }
  }

  withDeadline(room, event, payload, now) {
    if (!payload || typeof payload !== 'object') return payload;
    if (DEADLINE_FROM_REMAINING.has(event) && typeof payload.remainingMs === 'number') {
      return { ...payload, deadline: now + payload.remainingMs };
    }
    if (DEADLINE_FROM_DURATION.has(event) && typeof payload.durationMs === 'number') {
      return { ...payload, deadline: now + payload.durationMs };
    }
    if (event === 'game:resumed') return { ...payload, deadline: room.state.timerDeadline ?? null };
    return payload;
  }

  /** apply + route. */
  dispatch(room, action) {
    const r = this.apply(room, action);
    if (!r.error) this.route(room, r.messages, r.now);
    return r;
  }

  /** Arme ou annule le setTimeout du serveur selon `state.timer` (docs/architecture.md §2.1). */
  syncGameTimer(room) {
    const t = room.state.timer;
    if (room.timer && (!t || t.id !== room.timer.id)) this.clearGameTimer(room);
    if (t && !room.timer) {
      const deadline = room.state.timerDeadline ?? this.clock() + t.durationMs;
      const delay = Math.max(0, deadline - this.clock());
      const handle = this.timers.setTimeout(() => this.onGameTimer(room.code, t.id), delay);
      room.timer = { id: t.id, handle };
    }
  }

  clearGameTimer(room) {
    if (room.timer) this.timers.clearTimeout(room.timer.handle);
    room.timer = null;
  }

  onGameTimer(code, timerId) {
    const room = this.rooms.get(code);
    if (!room || !room.timer || room.timer.id !== timerId) return;
    room.timer = null;
    this.dispatch(room, { type: 'TIMEOUT', timerId });
  }

  // -------------------------------------------------------------------------
  // Télé
  // -------------------------------------------------------------------------

  /** Associe le socket de la télé ; renvoie l'ancien socket (à prévenir), ou null. */
  attachTv(room, socketId) {
    const previous = room.tvSocketId && room.tvSocketId !== socketId ? room.tvSocketId : null;
    room.tvSocketId = socketId;
    this.updateIdle(room);
    return previous;
  }

  detachTv(room, socketId) {
    if (room.tvSocketId !== socketId) return;
    room.tvSocketId = null;
    this.updateIdle(room);
  }

  // -------------------------------------------------------------------------
  // Joueurs
  // -------------------------------------------------------------------------

  /**
   * Fait entrer un joueur. Ne route pas les messages (l'accusé doit partir d'abord).
   * @returns {{ error, messages, now, playerId?, token? }}
   */
  join(room, name) {
    const playerId = `p${room.nextPlayerNumber}`;
    const r = this.apply(room, { type: 'PLAYER_JOIN', playerId, name });
    if (r.error) return r;
    room.nextPlayerNumber += 1;
    const token = this.uuid();
    room.tokens.set(token, playerId);
    room.playerTokens.set(playerId, token);
    return { ...r, playerId, token };
  }

  playerIdForToken(room, token) {
    return room.tokens.get(token) ?? null;
  }

  /** Associe un socket à un joueur ; renvoie l'ancien socket (à remplacer), ou null. */
  attachPlayer(room, playerId, socketId) {
    const old = room.sockets.get(playerId);
    room.sockets.set(playerId, socketId);
    this.clearPresence(room, playerId);
    this.updateIdle(room);
    return old && old !== socketId ? old : null;
  }

  /**
   * Reprise d'un joueur (jeton valide) : il redevient connecté.
   * Ne route pas les messages (l'accusé et session:sync partent d'abord).
   */
  reconnect(room, playerId) {
    const player = room.state.players.find((p) => p.id === playerId);
    if (!player || player.connected) return { error: null, messages: [], ack: null, now: this.clock() };
    return this.apply(room, { type: 'PLAYER_CONNECTION', playerId, connected: true });
  }

  /** Coupure du socket courant d'un joueur : grâce de 15 s puis transfert d'hôte à 60 s. */
  playerDisconnected(room, playerId, socketId) {
    if (room.sockets.get(playerId) !== socketId) return;
    room.sockets.delete(playerId);
    this.updateIdle(room);
    const player = room.state.players.find((p) => p.id === playerId);
    if (!player) return;
    this.dispatch(room, { type: 'PLAYER_CONNECTION', playerId, connected: false });
    this.clearPresence(room, playerId);
    const presence = { disconnectedAt: this.clock(), awayTimer: null, hostTimer: null };
    presence.awayTimer = this.timers.setTimeout(() => {
      presence.awayTimer = null;
      const current = this.rooms.get(room.code);
      if (current) this.dispatch(current, { type: 'PLAYER_AWAY', playerId });
    }, this.graceMs);
    room.presence.set(playerId, presence);
    if (player.isHost) this.armHostTimer(room, playerId, this.hostTransferMs);
  }

  /** Programme la transmission du rôle d'hôte d'un joueur coupé. */
  armHostTimer(room, playerId, delayMs) {
    const presence = room.presence.get(playerId);
    if (!presence || presence.hostTimer) return;
    presence.hostTimer = this.timers.setTimeout(() => {
      presence.hostTimer = null;
      const current = this.rooms.get(room.code);
      if (current) this.dispatch(current, { type: 'HOST_TIMEOUT', playerId });
    }, delayMs);
  }

  clearPresence(room, playerId) {
    const presence = room.presence.get(playerId);
    if (!presence) return;
    if (presence.awayTimer) this.timers.clearTimeout(presence.awayTimer);
    if (presence.hostTimer) this.timers.clearTimeout(presence.hostTimer);
    room.presence.delete(playerId);
  }

  /**
   * À appeler après une arrivée, une reprise ou un départ. Si l'hôte est coupé depuis plus de
   * `hostTransferMs` (personne n'était connecté pour reprendre le rôle à l'échéance), le rôle
   * passe maintenant au joueur connecté le plus ancien. S'il est coupé depuis moins longtemps
   * sans minuteur (rôle reçu alors qu'il était déjà hors ligne), le minuteur est armé.
   */
  checkStaleHost(room) {
    const host = room.state.players.find((p) => p.isHost);
    if (!host || host.connected) return;
    const presence = room.presence.get(host.id);
    if (!presence || presence.hostTimer) return;
    const remainingMs = this.hostTransferMs - (this.clock() - presence.disconnectedAt);
    if (remainingMs <= 0) this.dispatch(room, { type: 'HOST_TIMEOUT', playerId: host.id });
    else this.armHostTimer(room, host.id, remainingMs);
  }

  /**
   * Départ volontaire (avant lancement ou en fin de partie). Le jeton est invalidé.
   * Ne route pas les messages.
   * @returns {{ error, messages, now, socketId?: string|null }}
   */
  leave(room, playerId) {
    const r = this.apply(room, { type: 'PLAYER_LEAVE', playerId });
    if (r.error) return r;
    const token = room.playerTokens.get(playerId);
    if (token) room.tokens.delete(token);
    room.playerTokens.delete(playerId);
    const socketId = room.sockets.get(playerId) ?? null;
    room.sockets.delete(playerId);
    this.clearPresence(room, playerId);
    this.updateIdle(room);
    return { ...r, socketId };
  }

  // -------------------------------------------------------------------------
  // Instantanés
  // -------------------------------------------------------------------------

  /** Charge utile de session:sync, avec l'heure du serveur et l'échéance du minuteur courant. */
  sync(room, viewer) {
    const now = this.clock();
    return {
      ...buildSync(room.state, viewer, { catalog: this.catalog, now }),
      serverTime: now,
      deadline: room.state.timerDeadline ?? null
    };
  }

  roomState(room) {
    return roomStatePayload(room.state);
  }

  stats() {
    let players = 0;
    for (const room of this.rooms.values()) players += room.state.players.length;
    return { rooms: this.rooms.size, players };
  }
}
