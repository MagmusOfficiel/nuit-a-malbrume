// Tests unitaires du RoomManager : sans socket, horloge et minuteurs simulés.
import { describe, it, expect, beforeEach } from 'vitest';
import { ROOM } from '@malbrume/engine';
import { RoomManager, channels } from '../src/rooms.js';
import { FakeTime, miniCatalog, seededRandom } from './helpers.js';
import * as v from '../src/validation.js';

function makeManager(extra = {}) {
  const time = new FakeTime();
  const sent = [];
  let n = 0;
  const manager = new RoomManager({
    catalog: miniCatalog(),
    clock: time.clock,
    timers: time.timers,
    random: seededRandom(3),
    uuid: () => `00000000-0000-4000-8000-${String((n += 1)).padStart(12, '0')}`,
    send: (channel, event, payload) => sent.push({ channel, event, payload }),
    logger: { info() {}, warn() {}, error() {} },
    ...extra
  });
  return { manager, time, sent };
}

/** Salle lancée : p1 Inès (hôte), p2 Tom. */
function started(m) {
  const room = m.manager.createRoom();
  m.manager.attachTv(room, 'tv-socket');
  const a = m.manager.join(room, 'Camille');
  const b = m.manager.join(room, 'Sacha');
  m.manager.attachPlayer(room, a.playerId, 's1');
  m.manager.attachPlayer(room, b.playerId, 's2');
  const ok = (action) => {
    const r = m.manager.dispatch(room, action);
    if (r.error) throw new Error(`${action.type} : ${r.error.code}`);
    return r;
  };
  ok({ type: 'OPEN_ADVENTURES', playerId: 'p1' });
  ok({ type: 'SELECT_ADVENTURE', playerId: 'p1', adventureId: 'mini-cabane' });
  ok({ type: 'CHOOSE_CHARACTER', playerId: 'p1', characterId: 'ines' });
  ok({ type: 'CHOOSE_CHARACTER', playerId: 'p2', characterId: 'tom' });
  ok({ type: 'START', playerId: 'p1' });
  return { room, ok };
}

describe('RoomManager : salles', () => {
  it('crée des salles aux codes uniques de 4 lettres de l’alphabet sans ambiguïté', () => {
    const { manager } = makeManager();
    const codes = new Set();
    for (let i = 0; i < 200; i += 1) {
      const room = manager.createRoom();
      expect(room.code).toMatch(/^[A-Z]{4}$/);
      for (const ch of room.code) expect(ROOM.CODE_ALPHABET).toContain(ch);
      codes.add(room.code);
    }
    expect(codes.size).toBe(200);
    expect(manager.rooms.size).toBe(200);
  });

  it('refuse de créer une salle au-delà de maxRooms', () => {
    const { manager } = makeManager({ maxRooms: 2 });
    expect(manager.createRoom()).not.toBeNull();
    expect(manager.createRoom()).not.toBeNull();
    expect(manager.createRoom()).toBeNull();
  });

  it('donne un jeton opaque par joueur et un jeton télé', () => {
    const { manager } = makeManager();
    const room = manager.createRoom();
    const a = manager.join(room, 'Camille');
    const b = manager.join(room, 'Sacha');
    expect(a.playerId).toBe('p1');
    expect(b.playerId).toBe('p2');
    expect(a.token).not.toBe(b.token);
    expect(room.tvToken).not.toBe(a.token);
    expect(manager.playerIdForToken(room, a.token)).toBe('p1');
    expect(manager.playerIdForToken(room, 'inconnu')).toBeNull();
  });

  it('un refus du moteur ne consomme pas d’identifiant de joueur', () => {
    const { manager } = makeManager();
    const room = manager.createRoom();
    manager.join(room, 'Camille');
    expect(manager.join(room, 'camille').error.code).toBe('NAME_TAKEN');
    expect(manager.join(room, 'Sacha').playerId).toBe('p2');
  });

  it('supprime une salle sans connexion après 30 minutes, pas avant', () => {
    const m = makeManager();
    const room = m.manager.createRoom();
    m.manager.attachTv(room, 'tv');
    const a = m.manager.join(room, 'Camille');
    m.manager.attachPlayer(room, a.playerId, 's1');
    m.time.advance(ROOM.IDLE_TTL_MS * 2);
    expect(m.manager.sweep()).toEqual([]);

    m.manager.detachTv(room, 'tv');
    m.manager.playerDisconnected(room, 'p1', 's1');
    m.time.advance(ROOM.IDLE_TTL_MS - 1);
    expect(m.manager.sweep()).toEqual([]);
    m.time.advance(1);
    expect(m.manager.sweep()).toEqual([room.code]);
    expect(m.manager.getRoom(room.code)).toBeNull();
    expect(m.sent.at(-1)).toEqual({ channel: channels.room(room.code), event: 'room:closed', payload: { reason: 'expired' } });
  });

  it('une salle créée puis abandonnée sans télé est aussi nettoyée', () => {
    const m = makeManager();
    const room = m.manager.createRoom();
    m.time.advance(ROOM.IDLE_TTL_MS);
    expect(m.manager.sweep()).toEqual([room.code]);
  });
});

describe('RoomManager : routage et minuteurs', () => {
  let m;
  beforeEach(() => {
    m = makeManager();
  });

  it('route room, tv et joueur ciblé vers les bons salons', () => {
    const { room } = started(m);
    const chans = new Set(m.sent.map((s) => s.channel));
    expect(chans.has(channels.room(room.code))).toBe(true);
    // Le secret de Léa (non jouée) part à un seul joueur ciblé, jamais à la salle.
    const secrets = m.sent.filter((s) => s.event === 'secret:reveal');
    expect(secrets).toHaveLength(1);
    expect(secrets[0].channel).toMatch(new RegExp(`^player:${room.code}:p[12]$`));
  });

  it('arme le minuteur de narration et ajoute une échéance absolue', () => {
    const { room } = started(m);
    expect(room.timer).not.toBeNull();
    expect(room.timer.id).toBe(room.state.timer.id);
    const line = m.sent.filter((s) => s.event === 'narration:line').at(-1);
    expect(line.payload.deadline).toBe(m.time.now + line.payload.durationMs);
    expect(m.time.pending.size).toBe(1);
  });

  it('fait avancer la partie par les TIMEOUT du serveur jusqu’au vote', () => {
    const { room } = started(m);
    m.time.runUntil(() => room.state.phase === 'vote');
    const opens = m.sent.filter((s) => s.event === 'vote:open');
    const tv = opens.find((o) => o.channel === channels.tv(room.code));
    expect(tv.payload.choices).toBeUndefined();
    expect(tv.payload.deadline).toBe(m.time.now + 120000);
    const ines = opens.find((o) => o.channel === channels.player(room.code, 'p1'));
    const tom = opens.find((o) => o.channel === channels.player(room.code, 'p2'));
    expect(ines.payload.choices.map((c) => c.id)).toContain('soigner');
    expect(tom.payload.choices.map((c) => c.id)).not.toContain('soigner');
    // Aucune diffusion de vote:open à toute la salle.
    expect(opens.some((o) => o.channel === channels.room(room.code))).toBe(false);
  });

  it('clôt le vote à l’échéance (2 minutes) avec tirage', () => {
    const { room } = started(m);
    m.time.runUntil(() => room.state.phase === 'vote');
    m.time.advance(119_999);
    expect(room.state.phase).toBe('vote');
    m.time.advance(1);
    expect(room.state.phase).toBe('reveal');
    const closed = m.sent.find((s) => s.event === 'vote:closed');
    expect(closed.payload.reason).toBe('timeout');
    expect(m.sent.find((s) => s.event === 'vote:result').payload.method).toBe('no_vote');
  });

  it('la pause annule le setTimeout et la reprise le réarme avec le temps restant', () => {
    const { room, ok } = started(m);
    m.time.runUntil(() => room.state.phase === 'vote');
    m.time.advance(30_000);
    ok({ type: 'PAUSE', playerId: 'p1' });
    expect(room.timer).toBeNull();
    expect(m.time.pending.size).toBe(0);
    m.time.advance(10 * 60 * 1000);
    expect(room.state.phase).toBe('paused');
    ok({ type: 'RESUME', playerId: 'p1' });
    const resumed = m.sent.filter((s) => s.event === 'game:resumed').at(-1);
    expect(resumed.payload.remainingMs).toBe(90_000);
    expect(resumed.payload.deadline).toBe(m.time.now + 90_000);
    m.time.advance(90_000);
    expect(room.state.phase).toBe('reveal');
  });

  it('un minuteur périmé est ignoré', () => {
    const { room } = started(m);
    const oldId = room.timer.id;
    m.manager.onGameTimer(room.code, 'inexistant');
    expect(room.timer.id).toBe(oldId);
  });
});

describe('RoomManager : présence et hôte', () => {
  it('après 15 s de coupure, le joueur n’est plus attendu et le vote peut se clore', () => {
    const m = makeManager();
    const { room, ok } = started(m);
    m.time.runUntil(() => room.state.phase === 'vote');
    ok({ type: 'VOTE', playerId: 'p1', voteId: room.state.vote.voteId, choiceId: 'barricader' });
    m.manager.playerDisconnected(room, 'p2', 's2');
    expect(room.state.players.find((p) => p.id === 'p2').connected).toBe(false);
    m.time.advance(ROOM.DISCONNECT_GRACE_MS - 1);
    expect(room.state.phase).toBe('vote');
    m.time.advance(1);
    expect(room.state.players.find((p) => p.id === 'p2').away).toBe(true);
    expect(room.state.phase).toBe('reveal');
    expect(m.sent.find((s) => s.event === 'vote:closed').payload.reason).toBe('all_voted');
  });

  it('une coupure d’un socket remplacé est ignorée', () => {
    const m = makeManager();
    const { room } = started(m);
    m.manager.attachPlayer(room, 'p2', 's2-bis');
    m.manager.playerDisconnected(room, 'p2', 's2');
    expect(room.state.players.find((p) => p.id === 'p2').connected).toBe(true);
  });

  it('le retour avant 15 s annule la mise à l’écart', () => {
    const m = makeManager();
    const { room } = started(m);
    m.manager.playerDisconnected(room, 'p2', 's2');
    m.time.advance(5000);
    m.manager.attachPlayer(room, 'p2', 's3');
    const r = m.manager.reconnect(room, 'p2');
    expect(r.error).toBeNull();
    m.manager.route(room, r.messages);
    m.time.advance(60_000);
    const p2 = room.state.players.find((p) => p.id === 'p2');
    expect(p2.connected).toBe(true);
    expect(p2.away).toBe(false);
  });

  it('transmet le rôle d’hôte après 60 s de coupure, sans le rendre au retour', () => {
    const m = makeManager();
    const room = m.manager.createRoom();
    const a = m.manager.join(room, 'Camille');
    const b = m.manager.join(room, 'Sacha');
    m.manager.attachPlayer(room, a.playerId, 's1');
    m.manager.attachPlayer(room, b.playerId, 's2');
    m.manager.playerDisconnected(room, 'p1', 's1');
    m.time.advance(ROOM.HOST_TRANSFER_MS - 1);
    expect(room.state.players.find((p) => p.id === 'p1').isHost).toBe(true);
    m.time.advance(1);
    expect(room.state.players.find((p) => p.id === 'p2').isHost).toBe(true);
    expect(room.state.players.find((p) => p.id === 'p1').isHost).toBe(false);
    m.manager.attachPlayer(room, 'p1', 's1b');
    m.manager.dispatch(room, { type: 'PLAYER_CONNECTION', playerId: 'p1', connected: true });
    expect(room.state.players.find((p) => p.id === 'p1').isHost).toBe(false);
  });

  it('si personne n’était là à l’échéance, le rôle passe au premier qui revient', () => {
    const m = makeManager();
    const room = m.manager.createRoom();
    m.manager.join(room, 'Camille');
    m.manager.join(room, 'Sacha');
    m.manager.attachPlayer(room, 'p1', 's1');
    m.manager.attachPlayer(room, 'p2', 's2');
    m.manager.playerDisconnected(room, 'p2', 's2');
    m.manager.playerDisconnected(room, 'p1', 's1');
    m.time.advance(ROOM.HOST_TRANSFER_MS + 1000);
    expect(room.state.players.find((p) => p.id === 'p1').isHost).toBe(true);
    m.manager.attachPlayer(room, 'p2', 's2b');
    m.manager.route(room, m.manager.reconnect(room, 'p2').messages);
    m.manager.checkStaleHost(room);
    expect(room.state.players.find((p) => p.id === 'p2').isHost).toBe(true);
  });

  it('le départ invalide le jeton et libère la place', () => {
    const m = makeManager();
    const room = m.manager.createRoom();
    const a = m.manager.join(room, 'Camille');
    m.manager.join(room, 'Sacha');
    m.manager.attachPlayer(room, 'p1', 's1');
    const r = m.manager.leave(room, 'p1');
    expect(r.error).toBeNull();
    expect(r.socketId).toBe('s1');
    expect(m.manager.playerIdForToken(room, a.token)).toBeNull();
    expect(room.state.players.map((p) => p.id)).toEqual(['p2']);
    expect(room.state.players[0].isHost).toBe(true);
  });
});

describe('validation des entrées', () => {
  it('codes de salle', () => {
    expect(v.roomCode(' kftr ')).toBe('KFTR');
    expect(() => v.roomCode('KFT')).toThrow(v.ProtocolError);
    expect(() => v.roomCode(42)).toThrow(v.ProtocolError);
    expect(() => v.roomCode('KF1R')).toThrow(v.ProtocolError);
  });

  it('prénoms', () => {
    expect(v.playerName('  Camille   Dupont ')).toBe('Camille Dupont');
    expect(v.playerName('Zoé\u0000')).toBe('Zoé');
    expect(() => v.playerName('')).toThrow(/prénom/i);
    expect(() => v.playerName('   ')).toThrow(v.ProtocolError);
    expect(() => v.playerName('a'.repeat(17))).toThrow(v.ProtocolError);
    expect(v.playerName('a'.repeat(16))).toHaveLength(16);
    expect(() => v.playerName({})).toThrow(v.ProtocolError);
  });

  it('jetons, identifiants et charges utiles', () => {
    expect(() => v.token('pas-un-uuid')).toThrow(v.ProtocolError);
    expect(v.token('9B1D2C3E-4F50-4617-8293-A4B5C6D7E8F9')).toBe('9b1d2c3e-4f50-4617-8293-a4b5c6d7e8f9');
    expect(() => v.identifier('x'.repeat(65))).toThrow(v.ProtocolError);
    expect(() => v.identifier(12)).toThrow(v.ProtocolError);
    expect(v.optionalIdentifier(null)).toBeNull();
    expect(() => v.payloadObject([1])).toThrow(v.ProtocolError);
    expect(() => v.payloadObject('x')).toThrow(v.ProtocolError);
    expect(v.payloadObject(undefined)).toEqual({});
    expect(() => v.checkProtocol({ protocol: 2 })).toThrow(v.ProtocolError);
    expect(() => v.stepId(1.5)).toThrow(v.ProtocolError);
    expect(() => v.assignMode('hasard')).toThrow(v.ProtocolError);
    expect(() => v.answer('1'.repeat(65))).toThrow(v.ProtocolError);
  });
});
