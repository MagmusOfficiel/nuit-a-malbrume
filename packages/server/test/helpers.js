// Harnais de test du serveur : horloge et minuteurs simulés, aléa déterministe,
// clients socket.io-client qui journalisent tout ce qu'ils reçoivent.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { io as ioc } from 'socket.io-client';
import { createCatalog } from '@malbrume/engine';
import { validateAdventure } from '@malbrume/adventures';
import { createGameServer } from '../src/server.js';

const here = dirname(fileURLToPath(import.meta.url));
export const EXAMPLES_DIR = join(here, '..', '..', '..', 'adventures', 'examples');

export function miniAdventure() {
  return JSON.parse(readFileSync(join(EXAMPLES_DIR, 'mini-aventure.json'), 'utf8'));
}

export function miniCatalog() {
  return createCatalog([miniAdventure()], { validate: validateAdventure });
}

/**
 * Le JSON de « Nuit à Malbrume » impose 6 joueurs exacts. Les tests de parcours du récit pour
 * 2 à 5 joueurs lèvent cette contrainte sur le catalogue en mémoire (le fichier JSON n'est pas
 * touché). Les tests du nombre exact utilisent le catalogue tel quel.
 */
export function relaxMalbrume(catalog) {
  const adv = catalog.get('nuit-a-malbrume');
  if (adv) catalog.set('nuit-a-malbrume', { ...adv, players: { min: 2, max: 6 } });
  return catalog;
}

/** Aléa déterministe (mulberry32). */
export function seededRandom(seed = 42) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Horloge + setTimeout simulés, avancés à la main. */
export class FakeTime {
  constructor(start = 1_700_000_000_000) {
    this.now = start;
    this.nextId = 1;
    this.pending = new Map();
    this.clock = () => this.now;
    this.timers = {
      setTimeout: (fn, ms) => {
        const id = this.nextId++;
        this.pending.set(id, { at: this.now + Math.max(0, ms || 0), fn, id });
        return id;
      },
      clearTimeout: (id) => {
        this.pending.delete(id);
      }
    };
  }

  /** Avance l'horloge en déclenchant, dans l'ordre, les minuteurs arrivés à échéance. */
  advance(ms) {
    const target = this.now + ms;
    for (;;) {
      let next = null;
      for (const t of this.pending.values()) {
        if (t.at <= target && (!next || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t;
      }
      if (!next) break;
      this.pending.delete(next.id);
      this.now = Math.max(this.now, next.at);
      next.fn();
    }
    this.now = target;
  }

  /** Saute exactement à l'échéance de chaque minuteur, un par un, jusqu'à ce que `predicate()` soit vrai. */
  runUntil(predicate, max = 500) {
    for (let i = 0; i < max && !predicate(); i += 1) {
      let next = null;
      for (const t of this.pending.values()) {
        if (!next || t.at < next.at || (t.at === next.at && t.id < next.id)) next = t;
      }
      if (!next) throw new Error('Plus aucun minuteur en attente');
      this.pending.delete(next.id);
      this.now = Math.max(this.now, next.at);
      next.fn();
    }
    if (!predicate()) throw new Error('Condition jamais atteinte');
  }

  /** Avance par pas jusqu'à ce que `predicate()` soit vrai. */
  advanceUntil(predicate, { step = 500, max = 10 * 60 * 1000 } = {}) {
    let elapsed = 0;
    while (!predicate()) {
      if (elapsed >= max) throw new Error('Condition jamais atteinte');
      this.advance(step);
      elapsed += step;
    }
  }
}

const silentLogger = { info() {}, warn() {}, error() {} };

/** Démarre un serveur de test sur un port libre. */
export async function startTestServer(options = {}) {
  const time = new FakeTime();
  const server = createGameServer({
    catalog: options.catalog ?? miniCatalog(),
    publicUrl: options.publicUrl ?? 'https://malbrume.example.org',
    phoneDist: options.phoneDist ?? join(here, 'pas-de-build'),
    tvDist: options.tvDist ?? join(here, 'pas-de-build'),
    logger: options.logger ?? silentLogger,
    games: options.games,
    manager: { clock: time.clock, timers: time.timers, random: seededRandom(options.seed ?? 7), ...(options.manager || {}) }
  });
  const port = await server.listen(0, '127.0.0.1');
  const url = `http://127.0.0.1:${port}`;
  const clients = [];

  async function connect() {
    const socket = ioc(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    const client = { socket, log: [] };
    socket.onAny((event, payload) => client.log.push({ event, payload }));
    clients.push(client);
    await new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    return client;
  }

  return {
    server,
    manager: server.manager,
    time,
    url,
    connect,
    room(code) {
      return server.manager.getRoom(code);
    },
    async close() {
      for (const c of clients) c.socket.disconnect();
      await server.close();
    }
  };
}

/** Émet un événement et attend l'accusé. */
export function send(client, event, payload) {
  if (payload === undefined) return client.socket.timeout(2000).emitWithAck(event);
  return client.socket.timeout(2000).emitWithAck(event, payload);
}

/** Attend (ou trouve dans le journal) un événement reçu qui vérifie `predicate`. */
export function waitFor(client, event, predicate = () => true, timeoutMs = 2000) {
  const found = client.log.find((e) => e.event === event && predicate(e.payload));
  if (found) return Promise.resolve(found.payload);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.socket.offAny(listener);
      reject(new Error(`Événement ${event} non reçu`));
    }, timeoutMs);
    function listener(ev, payload) {
      if (ev === event && predicate(payload)) {
        clearTimeout(timer);
        client.socket.offAny(listener);
        resolve(payload);
      }
    }
    client.socket.onAny(listener);
  });
}

/** Laisse passer les messages réseau en vol (pour vérifier une absence). */
export function settle(ms = 80) {
  return new Promise((r) => setTimeout(r, ms));
}

export function events(client, event) {
  return client.log.filter((e) => e.event === event).map((e) => e.payload);
}

/** Crée une salle (télé) et fait entrer des joueurs. */
export async function setupRoom(t, names = ['Camille', 'Sacha']) {
  const tv = await t.connect();
  const created = await send(tv, 'tv:create', { protocol: 1 });
  const players = [];
  for (const name of names) {
    const c = await t.connect();
    const ack = await send(c, 'player:join', { protocol: 1, code: created.code.toLowerCase(), name });
    if (!ack.ok) throw new Error(`join refusé : ${JSON.stringify(ack)}`);
    c.playerId = ack.playerId;
    c.token = ack.token;
    players.push(c);
  }
  return { tv, code: created.code, created, players };
}

/** Salle lancée sur la mini-aventure : p1 = Inès (hôte), p2 = Tom. */
export async function startedRoom(t) {
  const r = await setupRoom(t);
  const [host, other] = r.players;
  expectOk(await send(host, 'host:openAdventures', {}));
  expectOk(await send(host, 'adventure:select', { adventureId: 'mini-cabane' }));
  expectOk(await send(host, 'character:choose', { characterId: 'ines' }));
  expectOk(await send(other, 'character:choose', { characterId: 'tom' }));
  expectOk(await send(host, 'game:start', {}));
  return r;
}

export function expectOk(ack) {
  if (!ack || ack.ok !== true) throw new Error(`Accusé en échec : ${JSON.stringify(ack)}`);
  return ack;
}
