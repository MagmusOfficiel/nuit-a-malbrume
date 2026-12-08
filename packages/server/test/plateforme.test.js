// Plateforme multi-jeux par Socket.IO : menu -> aventure -> retour au menu -> autre jeu, avec
// les mêmes joueurs, scores cumulés, nombre de joueurs vérifié et reprise par jeton partout.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startTestServer, setupRoom, send, waitFor, events, settle, expectOk } from './helpers.js';
import sondage from './fixtures/sondage.js';

const trio = { ...sondage, id: 'trio', name: 'Trio', minPlayers: 3, maxPlayers: 6 };

let t;
beforeEach(async () => {
  t = await startTestServer({ games: [sondage, trio] });
});
afterEach(async () => {
  await t.close();
});

/** Dernier événement reçu (journal du client). */
function last(client, event) {
  const list = events(client, event);
  return list[list.length - 1];
}

/** Joue la mini-aventure jusqu'à l'écran de fin (minuteurs simulés). */
async function playAdventureToEnd(code, host, other) {
  expectOk(await send(host, 'menu:select', { gameId: 'aventure', settings: { adventureId: 'mini-cabane' } }));
  expectOk(await send(host, 'character:choose', { characterId: 'ines' }));
  expectOk(await send(other, 'character:choose', { characterId: 'tom' }));
  expectOk(await send(host, 'game:start', {}));
  t.time.runUntil(() => t.room(code).state.phase === 'ending', 5000);
}

/** Reprise d'un joueur sur un nouveau socket (rechargement de page). */
async function resume(code, player) {
  const fresh = await t.connect();
  const ack = await send(fresh, 'player:resume', { protocol: 1, code, token: player.token });
  expect(ack).toMatchObject({ ok: true, playerId: player.playerId });
  const sync = await waitFor(fresh, 'session:sync');
  fresh.playerId = player.playerId;
  fresh.token = player.token;
  return { client: fresh, sync };
}

describe('plateforme : menu, jeux, scores', () => {
  it('menu -> aventure -> retour au menu -> autre jeu, avec les mêmes joueurs', async () => {
    const { tv, code, created, players } = await setupRoom(t);
    const [host, other] = players;
    const ids = players.map((p) => p.playerId);

    // Menu : la télé et les téléphones connaissent la liste des jeux.
    expect(created.games.map((g) => g.id)).toEqual(expect.arrayContaining(['aventure', 'sondage', 'trio']));
    const firstSync = await waitFor(host, 'session:sync');
    expect(firstSync.menu).toBe(true);
    expect(firstSync.game).toBeNull();
    expect(firstSync.games.find((g) => g.id === 'sondage').settings.map((s) => s.id)).toEqual(['rounds', 'durationSeconds']);
    expect((await send(other, 'menu:list', {})).games.length).toBeGreaterThanOrEqual(3);

    // Seul l'hôte choisit, et le nombre de joueurs est vérifié selon le jeu.
    expect(await send(other, 'menu:select', { gameId: 'sondage' })).toMatchObject({ ok: false, error: { code: 'NOT_HOST' } });
    expect(await send(host, 'menu:select', { gameId: 'trio' })).toMatchObject({ ok: false, error: { code: 'PLAYER_COUNT_MISMATCH' } });
    expect(await send(host, 'menu:select', { gameId: 'inconnu' })).toMatchObject({ ok: false, error: { code: 'UNKNOWN_GAME' } });
    expect(await send(host, 'menu:select', { gameId: 'sondage', settings: { rounds: 9 } })).toMatchObject({
      ok: false,
      error: { code: 'BAD_REQUEST' }
    });

    // 1. Aventure, réglages choisis sur le téléphone de l'hôte.
    await playAdventureToEnd(code, host, other);
    const adventureScores = await waitFor(tv, 'scores:update', (s) => s.gameId === 'aventure');
    expect(Object.keys(adventureScores.gained).sort()).toEqual([...ids].sort());
    const afterAdventure = { ...adventureScores.totals };
    expect(await send(host, 'menu:select', { gameId: 'sondage' })).toMatchObject({ ok: false, error: { code: 'WRONG_PHASE' } });

    // 2. Retour au menu, sans quitter la salle.
    expect(await send(other, 'menu:return', {})).toMatchObject({ ok: false, error: { code: 'NOT_HOST' } });
    expectOk(await send(host, 'menu:return', {}));
    await waitFor(tv, 'menu:opened');
    const menuState = await waitFor(tv, 'room:state', (s) => s.menu === true && s.phase === 'lobby' && Object.keys(s.scores).length === 2);
    expect(menuState.players.map((p) => p.id)).toEqual(ids);
    expect(menuState.scores).toEqual(afterAdventure);

    // 3. Autre jeu (module factice), mêmes joueurs.
    expectOk(await send(host, 'menu:select', { gameId: 'sondage', settings: { rounds: 1, durationSeconds: 20 } }));
    const started = await waitFor(tv, 'game:state', (s) => s.gameId === 'sondage');
    expect(started.view).toMatchObject({ round: 1, rounds: 1, voteId: 'r1', voted: [] });
    const roomInGame = await waitFor(tv, 'room:state', (s) => s.phase === 'game');
    expect(roomInGame.game).toMatchObject({ id: 'sondage', over: false, settings: { rounds: 1, durationSeconds: 20 } });
    expect(roomInGame.players.map((p) => p.id)).toEqual(ids);

    // Pendant ce jeu : pas d'arrivée, pas de départ, pas d'action de l'aventure.
    const late = await t.connect();
    expect(await send(late, 'player:join', { protocol: 1, code, name: 'Retard' })).toMatchObject({
      ok: false,
      error: { code: 'GAME_IN_PROGRESS' }
    });
    expect(await send(host, 'host:openAdventures', {})).toMatchObject({ ok: false, error: { code: 'WRONG_PHASE' } });
    expect(await send(other, 'player:leave', {})).toMatchObject({ ok: false, error: { code: 'WRONG_PHASE' } });
    expect(await send(host, 'menu:return', {})).toMatchObject({ ok: false, error: { code: 'WRONG_PHASE' } });
    expect(await send(host, 'game:action', { type: 'INCONNUE' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });

    // Les deux votent pour « nord » : clôture immédiate, sans attendre le minuteur.
    expectOk(await send(host, 'game:action', { type: 'VOTE', data: { choiceId: 'nord' } }));
    expectOk(await send(other, 'game:action', { type: 'VOTE', data: { choiceId: 'nord' } }));
    const result = await waitFor(tv, 'sondage:result');
    expect(result).toMatchObject({ winnerChoiceId: 'nord', method: 'majority', reason: 'all_voted' });
    const sondageScores = await waitFor(tv, 'scores:update', (s) => s.gameId === 'sondage');
    expect(sondageScores.gained).toEqual({ [ids[0]]: 1, [ids[1]]: 1 });
    // Scores cumulés entre les jeux.
    expect(sondageScores.totals).toEqual({ [ids[0]]: afterAdventure[ids[0]] + 1, [ids[1]]: afterAdventure[ids[1]] + 1 });

    // 4. Retour au menu à nouveau, scores conservés.
    expectOk(await send(host, 'menu:return', {}));
    const backToMenu = await waitFor(tv, 'room:state', (s) => s.menu === true && s.scores[ids[0]] === sondageScores.totals[ids[0]]);
    expect(backToMenu.game).toBeNull();
    expect(backToMenu.players.map((p) => p.id)).toEqual(ids);
    // Le menu permet de relancer l'aventure.
    expectOk(await send(host, 'menu:select', { gameId: 'aventure' }));
    await waitFor(tv, 'room:state', (s) => s.phase === 'adventureSelect');
  });

  it('égalité au sondage : tirage au hasard annoncé ; personne n\'a voté : hasard au minuteur', async () => {
    const { tv, code, players } = await setupRoom(t);
    const [host, other] = players;
    expectOk(await send(host, 'menu:select', { gameId: 'sondage', settings: { rounds: 2, durationSeconds: 10 } }));
    expectOk(await send(host, 'game:action', { type: 'VOTE', data: { choiceId: 'nord' } }));
    expectOk(await send(other, 'game:action', { type: 'VOTE', data: { choiceId: 'sud' } }));
    const tie = await waitFor(tv, 'sondage:result', (r) => r.round === 1);
    expect(tie.method).toBe('tie');
    expect(tie.tiebreak).toEqual({ animation: 'coin', among: ['nord', 'sud'] });
    // Manche 2 : personne ne vote, le minuteur du serveur clôt le vote.
    await waitFor(tv, 'game:state', (s) => s.view.round === 2);
    t.time.advance(10_000);
    const none = await waitFor(tv, 'sondage:result', (r) => r.round === 2);
    expect(none).toMatchObject({ method: 'no_vote', reason: 'timeout' });
    await waitFor(tv, 'room:state', (s) => s.game?.over === true);
    expect(t.room(code).game.state.over).toBe(true);
  });

  it('reprise par jeton dans tous les états : menu, aventure, autre jeu, fin, retour au menu', async () => {
    const { tv, code, players } = await setupRoom(t);
    let [host, other] = players;

    // Au menu.
    let r = await resume(code, other);
    other = r.client;
    expect(r.sync).toMatchObject({ menu: true, game: null, gameState: null, gamePrivate: null });

    // Pendant l'aventure (choix des personnages puis partie en cours).
    expectOk(await send(host, 'menu:select', { gameId: 'aventure', settings: { adventureId: 'mini-cabane' } }));
    r = await resume(code, other);
    other = r.client;
    expect(r.sync.room.phase).toBe('characterAssign');
    expect(r.sync.game).toMatchObject({ id: 'aventure', over: false });
    expectOk(await send(host, 'character:choose', { characterId: 'ines' }));
    expectOk(await send(other, 'character:choose', { characterId: 'tom' }));
    expectOk(await send(host, 'game:start', {}));
    t.time.runUntil(() => t.room(code).state.phase === 'vote');
    r = await resume(code, other);
    other = r.client;
    expect(r.sync.vote).not.toBeNull();
    t.time.runUntil(() => t.room(code).state.phase === 'ending', 5000);
    r = await resume(code, host);
    host = r.client;
    expect(r.sync.game).toMatchObject({ id: 'aventure', over: true });
    expect(Object.keys(r.sync.scores)).toHaveLength(2);

    // Retour au menu, puis autre jeu.
    expectOk(await send(host, 'menu:return', {}));
    expectOk(await send(host, 'menu:select', { gameId: 'sondage', settings: { rounds: 1 } }));
    expectOk(await send(host, 'game:action', { type: 'VOTE', data: { choiceId: 'sud' } }));
    r = await resume(code, host);
    host = r.client;
    expect(r.sync.room.phase).toBe('game');
    expect(r.sync.gameState).toMatchObject({ round: 1, voted: [host.playerId] });
    expect(r.sync.gamePrivate).toMatchObject({ myChoiceId: 'sud' });
    expect(typeof r.sync.gamePrivate.secretWord).toBe('string');
    // L'ancien onglet est remplacé ; le nouveau peut jouer.
    expectOk(await send(other, 'game:action', { type: 'VOTE', data: { choiceId: 'sud' } }));
    await waitFor(tv, 'scores:update', (s) => s.gameId === 'sondage');

    // La télé reprend aussi : vue publique seulement.
    const tvAgain = await t.connect();
    expectOk(await send(tvAgain, 'tv:resume', { protocol: 1, code, tvToken: t.room(code).tvToken }));
    const tvSync = await waitFor(tvAgain, 'session:sync');
    expect(tvSync.gameState).toMatchObject({ over: true });
    expect(tvSync.gamePrivate).toBeNull();

    // Fin du sondage, retour au menu, reprise au menu.
    expectOk(await send(host, 'menu:return', {}));
    r = await resume(code, other);
    expect(r.sync).toMatchObject({ menu: true, game: null });
    expect(r.sync.room.players).toHaveLength(2);
  });

  it('un joueur coupé pendant un autre jeu ne bloque pas le vote (grâce puis absence)', async () => {
    const { tv, code, players } = await setupRoom(t);
    const [host, other] = players;
    expectOk(await send(host, 'menu:select', { gameId: 'sondage' }));
    expectOk(await send(host, 'game:action', { type: 'VOTE', data: { choiceId: 'nord' } }));
    other.socket.disconnect();
    await waitFor(tv, 'room:state', (s) => s.players.some((p) => p.id === other.playerId && !p.connected));
    t.time.advance(t.manager.graceMs);
    const result = await waitFor(tv, 'sondage:result');
    expect(result).toMatchObject({ winnerChoiceId: 'nord', reason: 'all_voted' });
    expect(t.room(code).game.state.over).toBe(true);
    await settle();
  });

  it('scores remis au joueur qui quitte la salle en fin de partie, sans toucher aux autres', async () => {
    const { tv, code, players } = await setupRoom(t, ['Camille', 'Sacha', 'Noé']);
    const [host, , third] = players;
    expectOk(await send(host, 'menu:select', { gameId: 'trio', settings: { rounds: 1 } }));
    for (const p of players) expectOk(await send(p, 'game:action', { type: 'VOTE', data: { choiceId: 'nord' } }));
    await waitFor(tv, 'scores:update', (s) => s.gameId === 'trio');
    expectOk(await send(third, 'player:leave', {}));
    expect(t.room(code).scores).toEqual({ [players[0].playerId]: 1, [players[1].playerId]: 1 });
    expectOk(await send(host, 'menu:return', {}));
    expect(last(tv, 'room:state').players).toHaveLength(2);
  });
});
