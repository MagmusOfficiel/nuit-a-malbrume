// Information secrète : vérification générique, pour tous les jeux. Chaque émission du serveur
// est interceptée ; toute information privée (PRIVATE_EVENTS) doit partir vers le salon d'un seul
// joueur, qui ne contient que son socket courant. Jamais vers la salle ni la télé.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startTestServer, setupRoom, send, waitFor, expectOk, settle } from './helpers.js';
import { PRIVATE_EVENTS, RoomManager, channels } from '../src/rooms.js';
import sondage from './fixtures/sondage.js';

let t;
let sent;
let violations;

beforeEach(async () => {
  t = await startTestServer({ games: [sondage] });
  sent = [];
  violations = [];
  const io = t.server.io;
  const original = t.manager.send;
  t.manager.send = (channel, event, payload) => {
    sent.push({ channel, event, payload });
    if (PRIVATE_EVENTS.has(event)) {
      const match = /^player:([A-Z]+):(.+)$/.exec(channel);
      if (!match) violations.push(`${event} diffusé sur ${channel}`);
      else {
        // Le salon privé ne contient que le socket courant de ce joueur.
        const members = [...(io.sockets.adapter.rooms.get(channel) ?? [])];
        if (members.length > 1) violations.push(`${event} : ${members.length} sockets dans ${channel}`);
        for (const id of members) {
          const s = io.of('/').sockets.get(id)?.data.session;
          if (!s || s.role !== 'player' || s.playerId !== match[2]) violations.push(`${event} : socket étranger dans ${channel}`);
        }
      }
    }
    original(channel, event, payload);
  };
});

afterEach(async () => {
  await t.close();
});

/** Tout ce qu'un client a reçu, sérialisé. */
const received = (client) => JSON.stringify(client.log);

describe('information secrète : jamais de broadcast, quel que soit le jeu', () => {
  it('aventure puis module factice : chaque secret ne parvient qu’au socket de son joueur', async () => {
    const { tv, code, players } = await setupRoom(t);
    const [host, other] = players;

    // Aventure : secret de scène, inventaires, états de joueur, votes privés.
    expectOk(await send(host, 'menu:select', { gameId: 'aventure', settings: { adventureId: 'mini-cabane' } }));
    expectOk(await send(host, 'character:choose', { characterId: 'ines' }));
    expectOk(await send(other, 'character:choose', { characterId: 'tom' }));
    expectOk(await send(host, 'game:start', {}));
    t.time.runUntil(() => t.room(code).state.phase === 'ending', 5000);
    await settle();
    const secrets = sent.filter((m) => m.event === 'secret:reveal');
    expect(secrets.length).toBeGreaterThan(0);
    for (const { channel, payload } of secrets) {
      const owner = players.find((p) => channel === channels.player(code, p.playerId));
      expect(owner).toBeDefined();
      for (const c of [tv, ...players]) {
        if (c === owner) expect(received(c)).toContain(payload.text);
        else expect(received(c)).not.toContain(payload.text);
      }
    }

    // Module factice : chaque mot secret n'arrive qu'à son joueur (vue privée game:private).
    expectOk(await send(host, 'menu:return', {}));
    expectOk(await send(host, 'menu:select', { gameId: 'sondage' }));
    // Reprise sur un nouveau socket au milieu de la partie : l'ancien ne reçoit plus rien.
    const fresh = await t.connect();
    expectOk(await send(fresh, 'player:resume', { protocol: 1, code, token: other.token }));
    await waitFor(fresh, 'session:sync');
    expectOk(await send(host, 'game:action', { type: 'VOTE', data: { choiceId: 'nord' } }));
    expectOk(await send(fresh, 'game:action', { type: 'VOTE', data: { choiceId: 'sud' } }));
    await waitFor(tv, 'scores:update', (s) => s.gameId === 'sondage');
    await settle();
    const words = t.room(code).game.state.secrets;
    expect(received(host)).toContain(words[host.playerId]);
    expect(received(fresh)).toContain(words[other.playerId]);
    expect(received(tv)).not.toContain(words[host.playerId]);
    expect(received(tv)).not.toContain(words[other.playerId]);
    expect(received(fresh)).not.toContain(words[host.playerId]);
    if (words[host.playerId] !== words[other.playerId]) expect(received(host)).not.toContain(words[other.playerId]);

    // Bilan générique sur toutes les émissions de la séquence.
    expect(sent.some((m) => m.event === 'game:private')).toBe(true);
    expect(violations).toEqual([]);
    for (const m of sent) {
      if (PRIVATE_EVENTS.has(m.event)) expect(m.channel.startsWith('player:')).toBe(true);
    }
  });

  it('route() refuse un message privé adressé à la salle ou à la télé (garde-fou)', () => {
    const out = [];
    const logger = { info() {}, warn() {}, error() {} };
    const manager = new RoomManager({ send: (channel, event) => out.push({ channel, event }), logger });
    const room = manager.createRoom();
    manager.route(room, [
      { to: 'room', event: 'secret:reveal', payload: { secretId: 's1', text: 'secret' } },
      { to: 'tv', event: 'game:private', payload: { view: { secretWord: 'X' } } },
      { to: { playerId: 'p1' }, event: 'secret:reveal', payload: { secretId: 's2', text: 'ok' } },
      { to: 'room', event: 'menace:update', payload: { menace: 5 } }
    ]);
    expect(out).toEqual([
      { channel: channels.player(room.code, 'p1'), event: 'secret:reveal' },
      { channel: channels.room(room.code), event: 'menace:update' }
    ]);
  });
});
