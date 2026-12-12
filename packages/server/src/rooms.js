// Gestionnaire de salles : l'adaptateur entre le moteur pur et le monde réel.
// Il détient l'état de chaque salle, les jetons, les minuteurs (setTimeout), la présence
// des joueurs et le nettoyage des salles inactives. Il ne connaît pas Socket.IO : il envoie
// les messages par une fonction `send(channel, event, payload)` fournie par la passerelle.
// Horloge, aléa, générateur de jetons et minuteurs sont injectables pour les tests.

import { randomUUID } from 'node:crypto';
import { buildSync, roomStatePayload, currentSound, getAdventure, ROOM, PRE_GAME_PHASES } from '@malbrume/engine';
import { createRegistry, BASE_GAME_ID, resolveSettings, menuEntry, playerRange } from './games.js';

/** Noms des salons Socket.IO (docs/protocol.md §1). */
export const channels = {
  room: (code) => `room:${code}`,
  tv: (code) => `tv:${code}`,
  player: (code, playerId) => `player:${code}:${playerId}`
};

// Événements minutés : le serveur ajoute `deadline`, l'échéance absolue (horloge du serveur, ms).
const DEADLINE_FROM_REMAINING = new Set(['vote:open', 'puzzle:open']);
const DEADLINE_FROM_DURATION = new Set(['narration:line', 'vote:result', 'death:announce']);

/**
 * Événements porteurs d'une information réservée à un joueur : ils ne partent que vers le salon
 * `player:<code>:<playerId>`, qui ne contient que le socket courant de ce joueur. Un message de
 * ce type adressé à la salle ou à la télé est refusé par route() (garde-fou, jamais de broadcast).
 */
export const PRIVATE_EVENTS = new Set([
  'secret:reveal',
  'puzzle:private',
  'action:result',
  'action:expired',
  'inventory:update',
  'player:state',
  'game:private'
]);

/** Actions qui changent la liste des joueurs ou leur présence : les modules en sont prévenus. */
const ROSTER_ACTIONS = new Set(['PLAYER_CONNECTION', 'PLAYER_AWAY', 'HOST_TIMEOUT', 'PLAYER_LEAVE']);
/** Actions du module de base encore permises pendant un autre jeu (salle, présence, son). */
const ALWAYS_ALLOWED = new Set([...ROSTER_ACTIONS, 'PLAYER_JOIN', 'TIMEOUT', 'SOUND_SETTINGS']);

function failure(code, message, now, details) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return { error, messages: [], ack: null, now };
}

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
   * @param {Map<string, object>} [options.registry] registre des modules de jeu (games.js)
   * @param {object[]} [options.games] modules ajoutés au module de base si `registry` est absent
   */
  constructor(options = {}) {
    this.registry = options.registry ?? createRegistry(options.games ?? []);
    /** Module de base « aventure » : son état porte la salle (joueurs, hôte, connexions). */
    this.base = this.registry.get(BASE_GAME_ID);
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

  /** Capacité d'une salle au menu : le plus grand maxPlayers des modules (le menu filtre ensuite). */
  roomCapacity() {
    let cap = 0;
    for (const mod of this.registry.values()) cap = Math.max(cap, mod.maxPlayers);
    return cap;
  }

  /** Crée une salle et renvoie l'enregistrement, ou null si le serveur est saturé. */
  createRoom() {
    if (this.rooms.size >= this.maxRooms) return null;
    const code = this.generateCode();
    if (!code) return null;
    const now = this.clock();
    const room = {
      code,
      state: this.base.createRoomState({ code }),
      game: null, // autre module en cours : { id, module, state, settings, run, scored, privateCache }
      gameRuns: 0,
      scores: {}, // playerId -> points cumulés d'un jeu à l'autre
      history: [], // { gameId, name, gained } par partie terminée
      menuHighlight: null, // jeu que l'hôte regarde dans le menu (mis en avant sur la télé)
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
      .filter((r) => r.idleSince !== null && !r.game && PRE_GAME_PHASES.includes(r.state.phase))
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
    // Pendant un autre jeu, le moteur de l'aventure reste au menu : seules la présence et le son passent.
    if (room.game && !ALWAYS_ALLOWED.has(action.type)) return failure('WRONG_PHASE', 'Un autre jeu est en cours.', now);
    let result;
    try {
      result = this.base.reduce(room.state, { ...action, now }, { catalog: this.catalog, random: this.random, now, roomCapacity: this.roomCapacity() });
    } catch (e) {
      this.logger.error(`[salle ${room.code}] Erreur du moteur sur ${action.type} : ${e.stack || e.message}`);
      return failure('INTERNAL', 'Erreur interne du serveur.', now);
    }
    if (result.error) return { error: result.error, messages: [], ack: null, now };
    const before = room.state;
    const messages = this.withMusicUpdate(before, result.state, result.messages);
    room.state = result.state;
    this.syncGameTimer(room);
    // Fin de l'aventure : les points sont ajoutés une fois, à l'arrivée sur l'écran de fin.
    if (!room.game && this.base.isOver(room.state) && !this.base.isOver(before)) {
      messages.push(...this.awardScores(room, this.base, room.state, this.moduleCtx(room, now)));
    }
    if (room.game && ROSTER_ACTIONS.has(action.type)) {
      const r = this.runModule(room, (mod, state, ctx) => (mod.onPlayersChanged ? mod.onPlayersChanged(state, ctx) : null));
      messages.push(...r.messages);
    }
    return { error: null, messages, ack: result.ack, now };
  }

  // -------------------------------------------------------------------------
  // Plateforme : menu, modules de jeu, scores (docs/architecture.md §20)
  // -------------------------------------------------------------------------

  /** Entrées du menu (sans fonctions), pour la télé et les téléphones. */
  menuGames() {
    return [...this.registry.values()].map((mod) => menuEntry(mod, { catalog: this.catalog }));
  }

  /** Liste des joueurs vue par un module (copie). */
  roster(room) {
    return room.state.players.map((p) => ({
      id: p.id,
      name: p.name,
      connected: p.connected,
      away: p.away,
      isHost: p.isHost
    }));
  }

  moduleCtx(room, now = this.clock()) {
    return {
      players: this.roster(room),
      settings: room.game ? { ...room.game.settings } : {},
      now,
      random: this.random,
      catalog: this.catalog
    };
  }

  /** Jeu en cours (module actif, ou aventure sortie du menu), ou null au menu. */
  currentGame(room) {
    if (room.game) {
      const g = room.game;
      return { id: g.id, name: g.module.name, settings: { ...g.settings }, over: Boolean(g.module.isOver(g.state)) };
    }
    if (this.base.isActive(room.state)) {
      return { id: this.base.id, name: this.base.name, settings: { ...(room.baseSettings ?? {}) }, over: this.base.isOver(room.state) };
    }
    return null;
  }

  /** Champs de plateforme ajoutés à room:state (phase « game » pendant un autre module). */
  withPlatform(room, payload) {
    return {
      ...payload,
      phase: room.game ? 'game' : payload.phase,
      menu: !room.game && this.base.isMenu(room.state),
      menuHighlight: room.menuHighlight ?? null,
      game: this.currentGame(room),
      scores: { ...room.scores }
    };
  }

  /**
   * L'hôte parcourt le menu sur son téléphone : le jeu regardé est mis en avant sur la télé
   * (menu:highlight). `gameId` null efface la mise en avant. Ne route pas les messages.
   */
  highlightGame(room, playerId, gameId) {
    const now = this.clock();
    const host = room.state.players.find((p) => p.id === playerId);
    if (!host) return failure('BAD_REQUEST', 'Joueur inconnu.', now);
    if (!host.isHost) return failure('NOT_HOST', "Seul l'hôte peut faire cela.", now);
    if (room.game || !this.base.isMenu(room.state)) return failure('WRONG_PHASE', "Le menu n'est pas ouvert.", now);
    if (gameId !== null && !this.registry.has(gameId)) return failure('UNKNOWN_GAME', 'Jeu inconnu.', now);
    room.menuHighlight = gameId;
    return { error: null, messages: [{ to: 'room', event: 'menu:highlight', payload: { gameId } }], ack: null, now };
  }

  /** Ajoute les points d'une partie terminée aux scores cumulés et prépare scores:update. */
  awardScores(room, mod, state, ctx) {
    let gained = {};
    try {
      gained = mod.scores(state, ctx) ?? {};
    } catch (e) {
      this.logger.error(`[salle ${room.code}] Erreur du module ${mod.id} (scores) : ${e.stack || e.message}`);
    }
    const clean = {};
    for (const p of room.state.players) {
      const pts = Number(gained[p.id]);
      clean[p.id] = Number.isFinite(pts) ? Math.round(pts) : 0;
      room.scores[p.id] = (room.scores[p.id] ?? 0) + clean[p.id];
    }
    room.history.push({ gameId: mod.id, name: mod.name, gained: { ...clean } });
    return [{ to: 'room', event: 'scores:update', payload: { gameId: mod.id, name: mod.name, gained: clean, totals: { ...room.scores } } }];
  }

  /**
   * Exécute une fonction pure du module actif et en tire les messages : ceux du module, la vue
   * publique (game:state, toute la salle), les vues privées qui ont changé (game:private, chacune
   * vers son seul joueur), puis les scores si la partie vient de se terminer.
   */
  runModule(room, fn) {
    const now = this.clock();
    const g = room.game;
    if (!g) return failure('WRONG_PHASE', 'Aucun jeu en cours.', now);
    const ctx = this.moduleCtx(room, now);
    let r;
    try {
      r = fn(g.module, g.state, ctx);
    } catch (e) {
      this.logger.error(`[salle ${room.code}] Erreur du module ${g.id} : ${e.stack || e.message}`);
      return failure('INTERNAL', 'Erreur interne du serveur.', now);
    }
    if (!r) return { error: null, messages: [], ack: null, now };
    if (r.error) return { error: r.error, messages: [], ack: null, now };
    if (r.state !== undefined) g.state = r.state;
    const messages = [...(r.messages || []), ...this.moduleViews(room, ctx)];
    if (!g.scored && g.module.isOver(g.state)) {
      g.scored = true;
      messages.push(...this.awardScores(room, g.module, g.state, ctx));
      messages.push({ to: 'room', event: 'room:state', payload: roomStatePayload(room.state) });
    }
    this.syncGameTimer(room);
    return { error: null, messages, ack: r.ack ?? null, now };
  }

  /**
   * game:state pour toute la salle si la vue publique a changé, game:private pour chaque joueur
   * dont la vue a changé. Anti-triche : une action secrète (nuit des Loups, etc.) qui ne change
   * pas la vue publique ne produit aucune émission vers la salle, donc aucun signal de timing.
   */
  moduleViews(room, ctx) {
    const g = room.game;
    const messages = [];
    const publicView = g.module.publicView(g.state, ctx);
    const publicKey = JSON.stringify(publicView);
    if (g.publicCache !== publicKey) {
      g.publicCache = publicKey;
      messages.push({ to: 'room', event: 'game:state', payload: { gameId: g.id, view: publicView } });
    }
    for (const p of room.state.players) {
      const view = g.module.privateView(g.state, p.id, ctx) ?? null;
      const key = JSON.stringify(view);
      if (g.privateCache.get(p.id) === key) continue;
      g.privateCache.set(p.id, key);
      messages.push({ to: { playerId: p.id }, event: 'game:private', payload: { gameId: g.id, view } });
    }
    return messages;
  }

  /**
   * L'hôte choisit un jeu et ses réglages depuis le menu. Le nombre de joueurs est vérifié selon
   * le jeu. Ne route pas les messages.
   */
  selectGame(room, playerId, gameId, rawSettings) {
    const now = this.clock();
    const host = room.state.players.find((p) => p.id === playerId);
    if (!host) return failure('BAD_REQUEST', 'Joueur inconnu.', now);
    if (!host.isHost) return failure('NOT_HOST', "Seul l'hôte peut faire cela.", now);
    if (room.game || !this.base.isMenu(room.state)) return failure('WRONG_PHASE', 'Revenez au menu pour choisir un jeu.', now);
    const mod = this.registry.get(gameId);
    if (!mod) return failure('UNKNOWN_GAME', 'Jeu inconnu.', now);
    const count = room.state.players.filter((p) => p.connected !== false).length;
    const { min, max } = playerRange(mod, { catalog: this.catalog });
    if (count < min || count > max) {
      const bounds = min === max ? `${min} joueurs` : `${min} à ${max} joueurs`;
      return failure('PLAYER_COUNT_MISMATCH', `« ${mod.name} » se joue à ${bounds}.`, now, { actuel: count, min, max });
    }
    const resolved = resolveSettings(mod, rawSettings, { catalog: this.catalog });
    if (resolved.error) return failure('BAD_REQUEST', resolved.error, now);
    const { settings } = resolved;
    const selected = { to: 'room', event: 'game:selected', payload: { gameId: mod.id, name: mod.name, settings: { ...settings } } };

    if (mod.base) {
      let r;
      try {
        r = mod.createState({ roomState: room.state, settings, hostId: playerId, now, random: this.random, catalog: this.catalog });
      } catch (e) {
        this.logger.error(`[salle ${room.code}] Erreur du module ${mod.id} : ${e.stack || e.message}`);
        return failure('INTERNAL', 'Erreur interne du serveur.', now);
      }
      if (r.error) return { error: r.error, messages: [], ack: null, now };
      room.state = r.state;
      room.baseSettings = { ...settings };
      room.menuHighlight = null;
      this.syncGameTimer(room);
      return { error: null, messages: [selected, ...r.messages], ack: { gameId: mod.id }, now };
    }

    const ctx = { players: this.roster(room), settings: { ...settings }, now, random: this.random, catalog: this.catalog };
    let r;
    try {
      r = mod.createState({
        players: ctx.players,
        settings: { ...settings },
        hostId: playerId,
        now,
        random: this.random,
        catalog: this.catalog,
        memory: room.gameMemory?.[mod.id] ?? null
      });
    } catch (e) {
      this.logger.error(`[salle ${room.code}] Erreur du module ${mod.id} : ${e.stack || e.message}`);
      return failure('INTERNAL', 'Erreur interne du serveur.', now);
    }
    if (!r || r.error) return failure(r?.error?.code ?? 'BAD_REQUEST', r?.error?.message ?? 'Lancement impossible.', now);
    room.gameRuns += 1;
    room.game = { id: mod.id, module: mod, state: r.state, settings, run: room.gameRuns, scored: false, privateCache: new Map() };
    room.menuHighlight = null;
    const messages = [selected, { to: 'room', event: 'room:state', payload: roomStatePayload(room.state) }, ...(r.messages || [])];
    messages.push(...this.moduleViews(room, ctx));
    if (mod.isOver(room.game.state)) {
      room.game.scored = true;
      messages.push(...this.awardScores(room, mod, room.game.state, ctx));
    }
    this.syncGameTimer(room);
    return { error: null, messages, ack: { gameId: mod.id }, now };
  }

  /** Action de jeu d'un joueur pour le module actif (événement game:action). Ne route pas. */
  gameAction(room, playerId, type, data) {
    const now = this.clock();
    const g = room.game;
    if (!g) return failure('WRONG_PHASE', 'Aucun jeu en cours.', now);
    if (!room.state.players.some((p) => p.id === playerId)) return failure('BAD_REQUEST', 'Joueur inconnu.', now);
    const handler = Object.prototype.hasOwnProperty.call(g.module.actions, type) ? g.module.actions[type] : null;
    if (!handler) return failure('BAD_REQUEST', 'Action inconnue pour ce jeu.', now);
    return this.runModule(room, (mod, state, ctx) => handler(state, { type, playerId, data: data ?? {}, now }, ctx));
  }

  /**
   * Action de la télé pour le module actif (événement tv:action), parmi celles que le module
   * déclare dans `tvActions` (ex. carte suivante à l'appui sur la télécommande). Ne route pas.
   */
  tvAction(room, type, data) {
    const now = this.clock();
    const g = room.game;
    if (!g) return failure('WRONG_PHASE', 'Aucun jeu en cours.', now);
    const table = g.module.tvActions ?? {};
    const handler = Object.prototype.hasOwnProperty.call(table, type) ? table[type] : null;
    if (!handler) return failure('BAD_REQUEST', 'Action inconnue pour la télé.', now);
    return this.runModule(room, (mod, state, ctx) => handler(state, { type, playerId: null, data: data ?? {}, now }, ctx));
  }

  /**
   * L'hôte ramène le groupe au menu, sans quitter la salle : fin de partie (tout module), ou
   * aventure pas encore lancée. Joueurs, jetons et scores sont conservés. Ne route pas.
   */
  returnToMenu(room, playerId) {
    const now = this.clock();
    const host = room.state.players.find((p) => p.id === playerId);
    if (!host) return failure('BAD_REQUEST', 'Joueur inconnu.', now);
    if (!host.isHost) return failure('NOT_HOST', "Seul l'hôte peut faire cela.", now);
    const opened = { to: 'room', event: 'menu:opened', payload: { games: this.menuGames() } };
    room.menuHighlight = null;
    if (room.game) {
      if (!room.game.module.isOver(room.game.state)) return failure('WRONG_PHASE', "La partie n'est pas terminée.", now);
      // Mémoire de salle : ce que le module veut retenir d'une partie à l'autre (ex. paires déjà jouées).
      if (typeof room.game.module.remember === 'function') {
        room.gameMemory = { ...(room.gameMemory ?? {}), [room.game.id]: room.game.module.remember(room.game.state) };
      }
      room.game = null;
      this.clearGameTimer(room);
      return { error: null, messages: [{ to: 'room', event: 'room:state', payload: roomStatePayload(room.state) }, opened], ack: null, now };
    }
    if (!this.base.isActive(room.state)) return failure('WRONG_PHASE', 'Vous êtes déjà au menu.', now);
    let r;
    try {
      r = this.base.returnToMenu(room.state, { hostId: playerId, now, random: this.random, catalog: this.catalog });
    } catch (e) {
      this.logger.error(`[salle ${room.code}] Erreur du module ${this.base.id} : ${e.stack || e.message}`);
      return failure('INTERNAL', 'Erreur interne du serveur.', now);
    }
    if (r.error) return { error: r.error, messages: [], ack: null, now };
    room.state = r.state;
    room.baseSettings = null;
    this.syncGameTimer(room);
    return { error: null, messages: [...r.messages, opened], ack: null, now };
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
      if (PRIVATE_EVENTS.has(event) && !(to && typeof to === 'object')) {
        this.logger.error(`[salle ${room.code}] ${event} refusé : information privée adressée à « ${to} »`);
        continue;
      }
      const out = event === 'room:state' ? this.withPlatform(room, payload) : payload;
      this.send(channel, event, this.withDeadline(room, event, out, now));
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
    // Un seul minuteur par salle : celui du module actif, sinon celui de l'aventure.
    const holder = room.game ? room.game.state : room.state;
    const scope = room.game ? `game:${room.game.run}` : 'base';
    const t = holder?.timer ?? null;
    if (room.timer && (!t || t.id !== room.timer.id || room.timer.scope !== scope)) this.clearGameTimer(room);
    if (t && !room.timer) {
      const deadline = holder.timerDeadline ?? this.clock() + t.durationMs;
      const delay = Math.max(0, deadline - this.clock());
      const handle = this.timers.setTimeout(() => this.onGameTimer(room.code, t.id, scope), delay);
      room.timer = { id: t.id, scope, handle };
    }
  }

  clearGameTimer(room) {
    if (room.timer) this.timers.clearTimeout(room.timer.handle);
    room.timer = null;
  }

  onGameTimer(code, timerId, scope = 'base') {
    const room = this.rooms.get(code);
    if (!room || !room.timer || room.timer.id !== timerId || room.timer.scope !== scope) return;
    room.timer = null;
    if (scope === 'base') {
      this.dispatch(room, { type: 'TIMEOUT', timerId });
      return;
    }
    const r = this.runModule(room, (mod, state, ctx) => (mod.onTimeout ? mod.onTimeout(state, timerId, ctx) : null));
    if (!r.error) this.route(room, r.messages, r.now);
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
    if (room.game) return failure('GAME_IN_PROGRESS', 'La partie est déjà lancée.', this.clock());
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
    if (room.game && !room.game.module.isOver(room.game.state)) {
      return failure('WRONG_PHASE', "Impossible de quitter pendant la partie.", this.clock());
    }
    const r = this.apply(room, { type: 'PLAYER_LEAVE', playerId });
    if (r.error) return r;
    delete room.scores[playerId];
    room.game?.privateCache.delete(playerId);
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
    const base = buildSync(room.state, viewer, { catalog: this.catalog, now });
    const g = room.game;
    let gameState = null;
    let gamePrivate = null;
    if (g) {
      const ctx = this.moduleCtx(room, now);
      gameState = g.module.publicView(g.state, ctx);
      if (viewer?.role === 'player' && room.state.players.some((p) => p.id === viewer.playerId)) {
        gamePrivate = g.module.privateView(g.state, viewer.playerId, ctx) ?? null;
        g.privateCache.set(viewer.playerId, JSON.stringify(gamePrivate));
      }
    }
    return {
      ...base,
      room: this.withPlatform(room, base.room),
      // Plateforme : menu, jeu en cours, vues du module actif, scores cumulés.
      games: this.menuGames(),
      menu: !g && this.base.isMenu(room.state),
      game: this.currentGame(room),
      gameState,
      gamePrivate,
      scores: { ...room.scores },
      serverTime: now,
      deadline: (g ? g.state.timerDeadline : room.state.timerDeadline) ?? null
    };
  }

  roomState(room) {
    return this.withPlatform(room, roomStatePayload(room.state));
  }

  stats() {
    let players = 0;
    for (const room of this.rooms.values()) players += room.state.players.length;
    return { rooms: this.rooms.size, players };
  }
}
