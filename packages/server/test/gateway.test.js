// Tests d'intégration : vrai serveur Express + Socket.IO, clients socket.io-client.
// Horloge et minuteurs du jeu simulés : la partie avance par time.runUntil().
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOM } from '@malbrume/engine';
import { startTestServer, send, waitFor, settle, events, setupRoom, startedRoom, expectOk } from './helpers.js';
import { originChecker } from '../src/server.js';
import { publicBaseUrl } from '../src/gateway.js';
import { loadServerCatalog } from '../src/catalog.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let t;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(async () => {
  await t.close();
});

describe('HTTP', () => {
  it('GET /health répond ok', async () => {
    const res = await fetch(`${t.url}/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ status: 'ok', protocol: 1, adventures: 1, rooms: 0, players: 0 });
  });

  it('page d’attente si le client téléphone n’est pas construit', async () => {
    const res = await fetch(`${t.url}/`);
    expect(res.status).toBe(503);
    expect(await res.text()).toMatch(/non construit/);
  });

  it('sert le build du client téléphone sur / et celui de la télé sur /tv/', async () => {
    await t.close();
    const phone = mkdtempSync(join(tmpdir(), 'malbrume-phone-'));
    const tv = mkdtempSync(join(tmpdir(), 'malbrume-tv-'));
    writeFileSync(join(phone, 'index.html'), '<html>TELEPHONE</html>');
    writeFileSync(join(tv, 'index.html'), '<html>TELE</html>');
    try {
      t = await startTestServer({ phoneDist: phone, tvDist: tv });
      expect(await (await fetch(`${t.url}/`)).text()).toContain('TELEPHONE');
      expect(await (await fetch(`${t.url}/?code=KFTR`)).text()).toContain('TELEPHONE');
      expect(await (await fetch(`${t.url}/tv/`)).text()).toContain('TELE');
      expect(await (await fetch(`${t.url}/tv/salle`)).text()).toContain('TELE');
    } finally {
      rmSync(phone, { recursive: true, force: true });
      rmSync(tv, { recursive: true, force: true });
    }
  });

  it('CORS : WebView Capacitor, localhost et PUBLIC_URL autorisés, le reste refusé', () => {
    const check = originChecker({ publicUrl: 'https://malbrume.onrender.com/' });
    const verdict = (o) => {
      let r;
      check(o, (_e, ok) => (r = ok));
      return r;
    };
    expect(verdict(undefined)).toBe(true);
    expect(verdict('https://localhost')).toBe(true);
    expect(verdict('http://localhost:5173')).toBe(true);
    expect(verdict('https://malbrume.onrender.com')).toBe(true);
    expect(verdict('https://pirate.example')).toBe(false);
  });

  it('adresse publique déduite de la requête si PUBLIC_URL est absente', () => {
    expect(publicBaseUrl('https://a.b/', {})).toBe('https://a.b');
    expect(publicBaseUrl(null, { headers: { host: '192.168.1.20:3000' } })).toBe('http://192.168.1.20:3000');
    expect(publicBaseUrl(null, { headers: { host: 'x.onrender.com', 'x-forwarded-proto': 'https' } })).toBe('https://x.onrender.com');
    expect(publicBaseUrl(null, { headers: { host: 'evil"><script>' } })).toBe('http://localhost');
  });
});

describe('Création de salle et arrivée des joueurs', () => {
  it('tv:create renvoie code, jeton télé et adresse du QR, puis room:state', async () => {
    const tv = await t.connect();
    const ack = await send(tv, 'tv:create', { protocol: 1 });
    expect(ack.ok).toBe(true);
    expect(ack.code).toMatch(/^[A-Z]{4}$/);
    expect(ack.tvToken).toMatch(UUID_RE);
    expect(ack.joinUrl).toBe(`https://malbrume.example.org/?code=${ack.code}`);
    const state = await waitFor(tv, 'room:state');
    expect(state).toMatchObject({ code: ack.code, phase: 'lobby', players: [] });
  });

  it('player:join : code en minuscules, premier joueur hôte, jeton, session:sync et room:state', async () => {
    const { tv, code, players } = await setupRoom(t);
    const [p1, p2] = players;
    expect(p1.playerId).toBe('p1');
    expect(p1.token).toMatch(UUID_RE);
    const sync = await waitFor(p1, 'session:sync');
    expect(sync.role).toBe('player');
    expect(sync.you).toMatchObject({ playerId: 'p1', name: 'Camille', isHost: true });
    expect(sync.serverTime).toBe(t.time.now);
    const state = await waitFor(tv, 'room:state', (s) => s.players.length === 2);
    expect(state.players.map((p) => [p.id, p.isHost])).toEqual([
      ['p1', true],
      ['p2', false]
    ]);
    expect(code).toMatch(/^[A-Z]{4}$/);
    // Le jeton d'un joueur n'est jamais diffusé.
    expect(JSON.stringify(tv.log)).not.toContain(p1.token);
    expect(JSON.stringify(p2.log)).not.toContain(p1.token);
  });

  it('valide toutes les entrées de player:join', async () => {
    const { code } = await setupRoom(t, ['Camille']);
    const c = await t.connect();
    const err = async (payload) => (await send(c, 'player:join', payload)).error.code;
    expect(await err({ code: 'ZZZZ', name: 'Léo' })).toBe('ROOM_NOT_FOUND');
    expect(await err({ code: '12', name: 'Léo' })).toBe('ROOM_NOT_FOUND');
    expect(await err({ code, name: '' })).toBe('NAME_INVALID');
    expect(await err({ code, name: 'x'.repeat(17) })).toBe('NAME_INVALID');
    expect(await err({ code, name: 42 })).toBe('NAME_INVALID');
    expect(await err({ code, name: ' camille ' })).toBe('NAME_TAKEN');
    expect(await err({ code, name: 'Léo', protocol: 9 })).toBe('BAD_REQUEST');
    expect((await send(c, 'player:join', 'pas un objet')).error.code).toBe('BAD_REQUEST');
    expect((await send(c, 'player:join', [1, 2])).error.code).toBe('BAD_REQUEST');
  });

  it('refuse un 7e joueur (ROOM_FULL)', async () => {
    // L'aventure d'exemple se joue à 2 ou 3 : on prend le vrai catalogue, où Nuit à Malbrume
    // impose 6 joueurs. Une fois l'aventure choisie, la salle est pleine à 6.
    await t.close();
    t = await startTestServer({ catalog: loadServerCatalog({ logger: { info() {}, warn() {}, error() {} } }) });
    const { code, players } = await setupRoom(t, ['A', 'B', 'C', 'D', 'E', 'F']);
    expectOk(await send(players[0], 'menu:select', { gameId: 'aventure' }));
    const c = await t.connect();
    expect((await send(c, 'player:join', { code, name: 'G' })).error.code).toBe('ROOM_FULL');
  });

  it('refuse les nouveaux joueurs une fois la partie lancée', async () => {
    const { code } = await startedRoom(t);
    const c = await t.connect();
    expect((await send(c, 'player:join', { code, name: 'Retard' })).error.code).toBe('GAME_IN_PROGRESS');
  });

  it('actions réservées à l’hôte et aux joueurs identifiés', async () => {
    const { tv, players } = await setupRoom(t, ['Camille']);
    const [host] = players;
    expect((await send(host, 'host:openAdventures', {})).error.code).toBe('NOT_ENOUGH_PLAYERS');
    const other = await t.connect();
    expect((await send(other, 'host:openAdventures', {})).error.code).toBe('BAD_REQUEST');
    expect((await send(tv, 'host:openAdventures', {})).error.code).toBe('NOT_ALLOWED');
    const p2 = await t.connect();
    expectOk(await send(p2, 'player:join', { code: host.log.find((e) => e.event === 'session:sync').payload.room.code, name: 'Sacha' }));
    expect((await send(p2, 'host:openAdventures', {})).error.code).toBe('NOT_HOST');
    expectOk(await send(host, 'host:openAdventures'));
    expect((await send(host, 'adventure:select', { adventureId: 'inexistante' })).error.code).toBe('UNKNOWN_ADVENTURE');
    expect((await send(host, 'adventure:select', { adventureId: 12 })).error.code).toBe('BAD_REQUEST');
  });

  it('player:leave libère la place et invalide le jeton', async () => {
    const { code, players, tv } = await setupRoom(t);
    const [, p2] = players;
    expectOk(await send(p2, 'player:leave', {}));
    await waitFor(tv, 'room:state', (s) => s.players.length === 1);
    const again = await t.connect();
    expect((await send(again, 'player:resume', { code, token: p2.token })).error.code).toBe('BAD_TOKEN');
  });
});

describe('Aventure, personnages et lancement', () => {
  it('liste, sélection, choix de personnage, puis lancement', async () => {
    const { tv, players } = await setupRoom(t);
    const [host, other] = players;
    expectOk(await send(host, 'host:openAdventures', {}));
    const list = await waitFor(tv, 'adventure:list');
    expect(list.adventures.map((a) => a.id)).toEqual(['mini-cabane']);
    // Aucune scène ni réponse dans le résumé.
    expect(JSON.stringify(list)).not.toContain('1987');
    expectOk(await send(host, 'adventure:select', { adventureId: 'mini-cabane' }));
    await waitFor(other, 'adventure:selected');
    expect((await waitFor(other, 'character:state')).mode).toBe('choice');
    expectOk(await send(host, 'character:choose', { characterId: 'ines' }));
    expect((await send(other, 'character:choose', { characterId: 'ines' })).error.code).toBe('CHARACTER_TAKEN');
    expect((await send(other, 'character:choose', { characterId: 'zorro' })).error.code).toBe('UNKNOWN_CHARACTER');
    expect((await send(other, 'game:start', {})).error.code).toBe('NOT_HOST');
    expectOk(await send(host, 'game:start', {}));
    const scene = await waitFor(tv, 'scene:state');
    expect(scene.sceneId).toBe('arrivee');
    const line = await waitFor(tv, 'narration:line');
    expect(line.deadline).toBe(t.time.now + line.durationMs);
    // Tom a été attribué au hasard au joueur sans personnage.
    const me = await waitFor(other, 'player:state', (s) => s.characterId !== null);
    expect(['tom', 'lea']).toContain(me.characterId);
  });

  it('mode « random » : choisir un personnage est refusé, tous sont tirés au lancement', async () => {
    const { players } = await setupRoom(t);
    const [host, other] = players;
    expectOk(await send(host, 'host:openAdventures', {}));
    expectOk(await send(host, 'adventure:select', { adventureId: 'mini-cabane' }));
    expect((await send(host, 'character:mode', { mode: 'hasard' })).error.code).toBe('BAD_REQUEST');
    expectOk(await send(host, 'character:mode', { mode: 'random' }));
    expect((await send(other, 'character:choose', { characterId: 'tom' })).error.code).toBe('NOT_ALLOWED');
    expectOk(await send(host, 'game:start', {}));
    const a = await waitFor(host, 'player:state', (s) => s.characterId !== null);
    const b = await waitFor(other, 'player:state', (s) => s.characterId !== null);
    expect(a.characterId).not.toBe(b.characterId);
  });
});

describe('Vote : émissions ciblées et échéances', () => {
  it('la télé ne reçoit jamais les choix ; le choix réservé n’arrive qu’au bon téléphone', async () => {
    const { tv, code, players } = await startedRoom(t);
    const [ines, tom] = players;
    t.time.runUntil(() => t.room(code).state.phase === 'vote');
    const tvOpen = await waitFor(tv, 'vote:open');
    const inesOpen = await waitFor(ines, 'vote:open');
    const tomOpen = await waitFor(tom, 'vote:open');
    await settle();
    expect(tvOpen.choices).toBeUndefined();
    expect(events(tv, 'vote:open')).toHaveLength(1);
    expect(tvOpen.deadline).toBe(t.time.now + 120000);
    expect(inesOpen.choices.map((c) => c.id)).toEqual(['barricader', 'sortir', 'soigner']);
    expect(tomOpen.choices.map((c) => c.id)).toEqual(['barricader', 'sortir']);
    expect(JSON.stringify(tom.log)).not.toContain('soigner');
    expect(JSON.stringify(tv.log)).not.toContain('Inès soigne');
    // Chaque téléphone ne reçoit que sa propre variante.
    expect(events(tom, 'vote:open')).toHaveLength(1);

    const voteId = tvOpen.voteId;
    expect((await send(tom, 'vote:cast', { voteId, choiceId: 'soigner' })).error.code).toBe('NOT_ALLOWED');
    expect((await send(tom, 'vote:cast', { voteId: 'v999', choiceId: 'sortir' })).error.code).toBe('STALE');
    expectOk(await send(tom, 'vote:cast', { voteId, choiceId: 'sortir' }));
    const progress = await waitFor(tv, 'vote:progress', (p) => p.votedPlayerIds.length === 1);
    expect(progress).toEqual({ voteId, voters: ['p1', 'p2'], votedPlayerIds: ['p2'] });
    // Changer son vote est permis.
    expectOk(await send(tom, 'vote:cast', { voteId, choiceId: 'barricader' }));
    expectOk(await send(ines, 'vote:cast', { voteId, choiceId: 'barricader' }));
    const closed = await waitFor(tv, 'vote:closed');
    expect(closed.reason).toBe('all_voted');
    const result = await waitFor(tv, 'vote:result');
    expect(result).toMatchObject({ winnerChoiceId: 'barricader', method: 'majority' });
    expect(result.deadline).toBe(t.time.now + result.durationMs);
  });

  it('pause : minuteur gelé, votes refusés, reprise avec le temps restant', async () => {
    const { tv, code, players } = await startedRoom(t);
    const [host, other] = players;
    t.time.runUntil(() => t.room(code).state.phase === 'vote');
    const open = await waitFor(other, 'vote:open');
    t.time.advance(20_000);
    expect((await send(other, 'game:pause', {})).error.code).toBe('NOT_HOST');
    expectOk(await send(host, 'game:pause', {}));
    expect((await waitFor(tv, 'game:paused')).remainingMs).toBe(100_000);
    expect(t.room(code).timer).toBeNull();
    t.time.advance(5 * 60 * 1000);
    expect((await send(other, 'vote:cast', { voteId: open.voteId, choiceId: 'sortir' })).error.code).toBe('WRONG_PHASE');
    expectOk(await send(host, 'game:resume', {}));
    const resumed = await waitFor(tv, 'game:resumed');
    expect(resumed).toMatchObject({ phase: 'vote', remainingMs: 100_000, deadline: t.time.now + 100_000 });
  });
});

describe('Énigme : indices privés ciblés', () => {
  it('l’indice privé n’est envoyé qu’au joueur concerné ; réponses et limite de débit', async () => {
    const { tv, code, players } = await startedRoom(t);
    const [ines, tom] = players;
    t.time.runUntil(() => t.room(code).state.phase === 'vote');
    const { voteId } = await waitFor(tv, 'vote:open');
    expectOk(await send(ines, 'vote:cast', { voteId, choiceId: 'barricader' }));
    expectOk(await send(tom, 'vote:cast', { voteId, choiceId: 'barricader' }));
    t.time.runUntil(() => t.room(code).state.phase === 'puzzle');

    const open = await waitFor(tv, 'puzzle:open');
    expect(open.deadline).toBe(t.time.now + 180_000);
    // Indice de Léa (non jouée), repli « tv » : ajouté aux indices de la télé.
    expect(open.tvClues.map((c) => c.text).join(' ')).toContain('..87');
    const priv = await waitFor(ines, 'puzzle:private');
    expect(priv.privateClues[0].text).toContain('19..');
    await settle();
    expect(events(tom, 'puzzle:private')).toHaveLength(0);
    expect(events(tv, 'puzzle:private')).toHaveLength(0);
    expect(JSON.stringify(tv.log)).not.toContain('19..');
    expect(JSON.stringify(tom.log)).not.toContain('19..');
    expect(JSON.stringify([tv.log, ines.log, tom.log])).not.toContain('1987');

    const { puzzleId } = open;
    expect((await send(tom, 'puzzle:answer', { puzzleId, answer: '' })).error.code).toBe('BAD_REQUEST');
    expect((await send(tom, 'puzzle:answer', { puzzleId, answer: 1234 })).error.code).toBe('BAD_REQUEST');
    expect(await send(tom, 'puzzle:answer', { puzzleId, answer: '1234' })).toEqual({ ok: true, correct: false });
    await waitFor(tv, 'puzzle:wrong');
    expect((await send(tom, 'puzzle:answer', { puzzleId, answer: '5678' })).error.code).toBe('RATE_LIMITED');
    t.time.advance(2000); // une réponse toutes les 2 s par joueur
    expect(await send(tom, 'puzzle:answer', { puzzleId, answer: '19 87' })).toEqual({ ok: true, correct: true });
    expect(await waitFor(tv, 'puzzle:closed')).toEqual({ puzzleId, outcome: 'solved', solverPlayerId: 'p2' });
  });
});

describe('Reconnexion', () => {
  it('player:resume rend la place, le vote en cours et les secrets ; l’ancien onglet est remplacé', async () => {
    const { tv, code, players } = await startedRoom(t);
    const [ines, tom] = players;
    t.time.runUntil(() => t.room(code).state.phase === 'vote');
    const { voteId } = await waitFor(tom, 'vote:open');
    expectOk(await send(tom, 'vote:cast', { voteId, choiceId: 'sortir' }));

    // Coupure réseau de Tom.
    tom.socket.disconnect();
    await waitFor(tv, 'room:state', (s) => s.players.some((p) => p.id === 'p2' && !p.connected));

    const back = await t.connect();
    const ack = await send(back, 'player:resume', { protocol: 1, code: code.toLowerCase(), token: tom.token });
    expect(ack).toEqual({ ok: true, playerId: 'p2' });
    const sync = await waitFor(back, 'session:sync');
    expect(sync.you).toMatchObject({ playerId: 'p2', characterId: 'tom' });
    expect(sync.vote).toMatchObject({ voteId, yourChoiceId: 'sortir', canVote: true });
    expect(sync.vote.choices.map((c) => c.id)).not.toContain('soigner');
    expect(sync.deadline).toBe(t.room(code).state.timerDeadline);
    await waitFor(tv, 'room:state', (s) => s.players.every((p) => p.connected));

    // Second onglet avec le même jeton : l'ancien reçoit session:replaced.
    const tab = await t.connect();
    expectOk(await send(tab, 'player:resume', { code, token: tom.token }));
    expect(await waitFor(back, 'session:replaced')).toEqual({ reason: 'resumed_elsewhere' });
    expect((await send(back, 'vote:cast', { voteId, choiceId: 'barricader' })).error.code).toBe('BAD_REQUEST');
    expectOk(await send(tab, 'vote:cast', { voteId, choiceId: 'barricader' }));
    // Les deux votes sont là : le vote se clôt.
    expectOk(await send(ines, 'vote:cast', { voteId, choiceId: 'barricader' }));
    await waitFor(tv, 'vote:closed');
  });

  it('jeton ou salle inconnus : BAD_TOKEN / ROOM_NOT_FOUND', async () => {
    const { code } = await setupRoom(t);
    const c = await t.connect();
    expect((await send(c, 'player:resume', { code, token: '9b1d2c3e-4f50-4617-8293-a4b5c6d7e8f9' })).error.code).toBe('BAD_TOKEN');
    expect((await send(c, 'player:resume', { code, token: 'abc' })).error.code).toBe('BAD_TOKEN');
    expect((await send(c, 'player:resume', { code: 'ZZZZ', token: '9b1d2c3e-4f50-4617-8293-a4b5c6d7e8f9' })).error.code).toBe(
      'ROOM_NOT_FOUND'
    );
  });

  it('tv:resume renvoie l’instantané télé, sans secrets ni choix', async () => {
    const { tv, created, code } = await startedRoom(t);
    t.time.runUntil(() => t.room(code).state.phase === 'vote');
    tv.socket.disconnect();
    const tv2 = await t.connect();
    expect((await send(tv2, 'tv:resume', { code, tvToken: '9b1d2c3e-4f50-4617-8293-a4b5c6d7e8f9' })).error.code).toBe('BAD_TOKEN');
    expectOk(await send(tv2, 'tv:resume', { protocol: 1, code, tvToken: created.tvToken }));
    const sync = await waitFor(tv2, 'session:sync');
    expect(sync.role).toBe('tv');
    expect(sync.you).toBeNull();
    expect(sync.secrets).toBeNull();
    expect(sync.vote.choices).toBeUndefined();
    expect(sync.vote.voteId).toMatch(/^v/);
  });

  it('après 15 s de coupure le joueur est « away », après 60 s l’hôte change', async () => {
    const { tv, code, players } = await setupRoom(t);
    const [host, other] = players;
    host.socket.disconnect();
    await waitFor(tv, 'room:state', (s) => s.players.some((p) => p.id === 'p1' && !p.connected));
    t.time.advance(ROOM.DISCONNECT_GRACE_MS);
    await waitFor(tv, 'room:state', (s) => s.players.some((p) => p.id === 'p1' && p.away));
    t.time.advance(ROOM.HOST_TRANSFER_MS - ROOM.DISCONNECT_GRACE_MS);
    await waitFor(tv, 'room:state', (s) => s.players.some((p) => p.id === 'p2' && p.isHost));
    expect((await waitFor(other, 'player:state', (s) => s.isHost)).playerId).toBe('p2');
    expect(t.room(code).state.players.find((p) => p.id === 'p1').isHost).toBe(false);
  });
});

describe('Nettoyage', () => {
  it('une salle sans connexion depuis 30 minutes est supprimée', async () => {
    const { tv, code, players } = await setupRoom(t);
    tv.socket.disconnect();
    for (const p of players) p.socket.disconnect();
    await settle();
    t.time.advance(ROOM.IDLE_TTL_MS);
    expect(t.manager.sweep()).toEqual([code]);
    const c = await t.connect();
    expect((await send(c, 'player:resume', { code, token: players[0].token })).error.code).toBe('ROOM_NOT_FOUND');
    expect((await (await fetch(`${t.url}/health`)).json()).rooms).toBe(0);
  });

  it('room:closed est envoyé aux sockets encore présents lors de la fermeture', async () => {
    const { tv, code, players } = await setupRoom(t);
    t.manager.closeRoom(code, 'shutdown');
    expect(await waitFor(players[0], 'room:closed')).toEqual({ reason: 'shutdown' });
    expect(await waitFor(tv, 'room:closed')).toEqual({ reason: 'shutdown' });
    expect((await send(players[0], 'host:openAdventures', {})).error.code).toBe('BAD_REQUEST');
  });
});
