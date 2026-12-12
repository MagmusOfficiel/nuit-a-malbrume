// Tests de sécurité (docs/audit.md) : vrai serveur, clients hostiles, anti-triche.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ROOM } from '@malbrume/engine';
import { loadServerCatalog } from '../src/catalog.js';
import { startTestServer, send, settle, waitFor, events, setupRoom, startedRoom, expectOk, relaxMalbrume } from './helpers.js';

let t;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(async () => {
  await t.close();
});

const player = (code, id) => t.room(code).state.players.find((p) => p.id === id);

async function disconnect(code, client) {
  client.socket.disconnect();
  await settle();
  expect(player(code, client.playerId)?.connected).toBe(false);
}

async function joinNew(code, name) {
  const c = await t.connect();
  const ack = expectOk(await send(c, 'player:join', { code, name }));
  c.playerId = ack.playerId;
  c.token = ack.token;
  return c;
}

describe('robustesse face aux entrées hostiles', () => {
  it('un événement « error » envoyé par un client ne fait pas tomber le serveur', async () => {
    const hostile = await t.connect();
    hostile.socket.emit('error', 'boum');
    hostile.socket.emit('error');
    await settle();
    expect((await fetch(`${t.url}/health`)).status).toBe(200);
  });

  it('une URL mal formée ne révèle ni pile d’appels ni chemin du serveur', async () => {
    for (const path of ['/%', '/tv/%E0%A4%A']) {
      const res = await fetch(`${t.url}${path}`);
      const body = await res.text();
      expect(res.status).toBe(400);
      expect(body).not.toMatch(/node_modules|URIError|\bat /);
    }
  });

  it('en-têtes de sécurité : pas de cadre tiers, pas de référent (le code de salle est dans l’URL)', async () => {
    const res = await fetch(`${t.url}/health`);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('x-powered-by')).toBeNull();
  });

  it('un socket déjà assis ne peut pas occuper d’autres places dans la même salle', async () => {
    const { code, players } = await setupRoom(t, ['Camille']);
    const [host] = players;
    const ack = await send(host, 'player:join', { code, name: 'Fantôme' });
    expect(ack.error.code).toBe('NOT_ALLOWED');
    expect(t.room(code).state.players).toHaveLength(1);
    expect(player(code, 'p1').connected).toBe(true);
  });
});

describe('saturation du nombre de salles', () => {
  beforeEach(async () => {
    await t.close();
    t = await startTestServer({ manager: { maxRooms: 3 } });
  });

  it('un seul client qui crée des salles en boucle ne bloque pas les autres', async () => {
    const hostile = await t.connect();
    for (let i = 0; i < 10; i += 1) expectOk(await send(hostile, 'tv:create', {}));
    const tv = await t.connect();
    expectOk(await send(tv, 'tv:create', {}));
    expect(t.manager.rooms.size).toBeLessThanOrEqual(3);
  });

  it('les salles occupées et les parties lancées ne sont jamais sacrifiées', async () => {
    const game = await startedRoom(t);
    game.tv.socket.disconnect();
    for (const p of game.players) p.socket.disconnect();
    const second = await setupRoom(t, ['Léo']);
    const third = await setupRoom(t, ['Zoé']);
    await settle();
    const tv = await t.connect();
    expect((await send(tv, 'tv:create', {})).error.code).toBe('BAD_REQUEST');
    expect([...t.manager.rooms.keys()].sort()).toEqual([game.code, second.code, third.code].sort());
  });
});

describe('usurpation et jetons', () => {
  it('un playerId glissé dans la charge utile est ignoré : l’émetteur est celui du socket', async () => {
    const { code, players } = await setupRoom(t);
    const [, other] = players;
    const ack = await send(other, 'host:openAdventures', { playerId: 'p1', isHost: true, type: 'PLAYER_LEAVE' });
    expect(ack.error.code).toBe('NOT_HOST');
    expect(t.room(code).state.phase).toBe('lobby');
  });

  it('un jeton ne vaut que dans sa salle, et un jeton de joueur n’ouvre pas la télé', async () => {
    const a = await setupRoom(t);
    const b = await setupRoom(t);
    const intruder = await t.connect();
    expect((await send(intruder, 'player:resume', { code: b.code, token: a.players[0].token })).error.code).toBe('BAD_TOKEN');
    expect((await send(intruder, 'tv:resume', { code: a.code, tvToken: a.players[0].token })).error.code).toBe('BAD_TOKEN');
    expect((await send(intruder, 'player:resume', { code: a.code, token: a.created.tvToken })).error.code).toBe('BAD_TOKEN');
  });

  it('le délai entre deux réponses d’énigme survit à une reconnexion', async () => {
    const { tv, code, players } = await startedRoom(t);
    const [ines, tom] = players;
    t.time.runUntil(() => t.room(code).state.phase === 'vote');
    const { voteId } = await waitFor(tv, 'vote:open');
    expectOk(await send(ines, 'vote:cast', { voteId, choiceId: 'barricader' }));
    expectOk(await send(tom, 'vote:cast', { voteId, choiceId: 'barricader' }));
    t.time.runUntil(() => t.room(code).state.phase === 'puzzle');
    const { puzzleId } = await waitFor(tv, 'puzzle:open');
    expectOk(await send(tom, 'puzzle:answer', { puzzleId, answer: '0000' }));

    const again = await t.connect();
    expectOk(await send(again, 'player:resume', { code, token: tom.token }));
    expect((await send(again, 'puzzle:answer', { puzzleId, answer: '0001' })).error.code).toBe('RATE_LIMITED');
    // La réponse attendue n'a été envoyée à personne.
    expect(JSON.stringify([tv.log, ines.log, tom.log, again.log])).not.toContain('1987');
    expect(events(tv, 'puzzle:private')).toHaveLength(0);
  });
});

describe('actions personnelles, objets et son (v2) face à un client hostile', () => {
  const catalog = relaxMalbrume(loadServerCatalog({ logger: { info() {}, warn() {}, error() {} } }));

  beforeEach(async () => {
    await t.close();
    t = await startTestServer({ catalog, manager: { random: () => 0 } });
  });

  /** « Nuit à Malbrume » arrêtée au premier vote : Camille (hôte), Sacha (a la photo) et Théo. */
  async function firstVote() {
    const room = await setupRoom(t, ['Alix', 'Billie', 'Charlie']);
    const [camille] = room.players;
    expectOk(await send(camille, 'host:openAdventures', {}));
    expectOk(await send(camille, 'adventure:select', { adventureId: 'nuit-a-malbrume' }));
    for (const [i, characterId] of ['camille', 'sacha', 'theo'].entries()) {
      expectOk(await send(room.players[i], 'character:choose', { characterId }));
    }
    expectOk(await send(camille, 'game:start', {}));
    t.time.runUntil(() => t.room(room.code).state.phase === 'vote');
    const { voteId } = await waitFor(room.tv, 'vote:open');
    return { ...room, voteId };
  }

  it('la télé ne peut ni agir, ni manipuler un objet, ni régler le son ; un joueur non hôte non plus', async () => {
    const { tv, code, players, voteId } = await firstVote();
    for (const [event, payload] of [
      ['action:perform', { voteId, actionId: 'fouiller_buffet' }],
      ['item:examine', { itemId: 'photo_anselme' }],
      ['item:show', { itemId: 'photo_anselme' }],
      ['audio:set', { volume: 10 }]
    ]) {
      expect((await send(tv, event, payload)).error.code, event).toBe('NOT_ALLOWED');
    }
    expect((await send(players[1], 'audio:set', { muted: true })).error.code).toBe('NOT_HOST');
    expect(t.room(code).state.audio).toEqual({ volume: 80, muted: false });
  });

  it('l’objet d’un autre et un objet inconnu reçoivent la même réponse, et rien n’est montré', async () => {
    const { tv, players, voteId } = await firstVote();
    const [camille, sacha] = players;
    const theirs = await send(camille, 'item:examine', { itemId: 'photo_anselme' });
    expect(theirs.error.code).toBe('NOT_ALLOWED');
    expect(await send(camille, 'item:examine', { itemId: 'objet_inconnu' })).toEqual(theirs);
    expect((await send(camille, 'item:show', { itemId: 'photo_anselme', playerId: 'p2' })).error.code).toBe('NOT_ALLOWED');
    for (const payload of [{}, { itemId: 7 }, { itemId: 'x'.repeat(500) }, { itemId: ['photo_anselme'] }]) {
      expect((await send(sacha, 'item:show', payload)).error.code).toBe('BAD_REQUEST');
    }
    expect((await send(sacha, 'action:perform', { voteId, actionId: 7 })).error.code).toBe('BAD_REQUEST');
    await settle();
    expect(events(tv, 'item:shown')).toHaveLength(0);
  });

  it('une action ne se joue qu’une fois, au nom du socket, et jamais avec l’objet d’un autre', async () => {
    const { tv, players, voteId } = await firstVote();
    const [camille, sacha] = players;
    // photographier_lisiere exige l'appareil photo, que Sacha n'a pas.
    for (const actionId of ['photographier_lisiere', 'inventee']) {
      expect((await send(sacha, 'action:perform', { voteId, actionId })).error.code).toBe('NOT_ALLOWED');
    }
    expect((await send(sacha, 'action:perform', { voteId: 'v999', actionId: 'fouiller_buffet' })).error.code).toBe('STALE');
    expectOk(await send(sacha, 'action:perform', { voteId, actionId: 'fouiller_buffet', playerId: 'p1' }));
    expect((await send(sacha, 'action:perform', { voteId, actionId: 'fouiller_buffet' })).error.code).toBe('ALREADY_DONE');
    await settle();
    expect(events(sacha, 'action:result')).toHaveLength(1);
    expect(events(camille, 'action:result')).toHaveLength(0);
    expect(events(tv, 'action:result')).toHaveLength(0);
  });
});

describe('le rôle d’hôte ne reste jamais bloqué sur un joueur absent', () => {
  it('délai expiré sans personne en ligne : un nouvel arrivant devient hôte', async () => {
    const { code, players } = await setupRoom(t);
    for (const p of players) await disconnect(code, p);
    t.time.advance(ROOM.HOST_TRANSFER_MS);
    const late = await joinNew(code, 'Léo');
    await settle();
    expect(player(code, late.playerId).isHost).toBe(true);
  });

  it('rôle hérité par un joueur déjà hors ligne : transmis à l’échéance', async () => {
    const { code, players } = await setupRoom(t);
    const [host, other] = players;
    await disconnect(code, other);
    expectOk(await send(host, 'player:leave', {}));
    expect(player(code, 'p2').isHost).toBe(true);
    const late = await joinNew(code, 'Léo');
    expect(player(code, late.playerId).isHost).toBe(false);
    t.time.advance(ROOM.HOST_TRANSFER_MS);
    expect(player(code, late.playerId).isHost).toBe(true);
    expect(player(code, 'p2').isHost).toBe(false);
  });

  it('l’hôte revenu à temps garde son rôle', async () => {
    const { code, players } = await setupRoom(t);
    const [host] = players;
    await disconnect(code, host);
    await joinNew(code, 'Léo');
    t.time.advance(ROOM.HOST_TRANSFER_MS - 1000);
    const back = await t.connect();
    expectOk(await send(back, 'player:resume', { code, token: host.token }));
    t.time.advance(ROOM.HOST_TRANSFER_MS);
    expect(player(code, 'p1').isHost).toBe(true);
  });
});
