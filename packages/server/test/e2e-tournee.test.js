// Tournée générale de bout en bout par Socket.IO : parties complètes avec 3, 5 et 8 clients simulés
// (une télé + N téléphones). L'âge est confirmé par l'hôte. Vote clos quand tout le monde a voté,
// aucune carte répétée, l'hôte quitte à tout moment et revient au menu avec ses scores,
// un joueur qui part ne bloque pas le tour.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startTestServer, setupRoom, send, waitFor, events, settle, expectOk, seededRandom } from './helpers.js';
import * as moteur from '../../games/tournee/moteur.js';

let t;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(async () => {
  await t.close();
});

const NOMS = ['Camille', 'Sacha', 'Noé', 'Inès', 'Tom', 'Lola', 'Hugo', 'Zoé'];
const action = (client, type, data) => send(client, 'game:action', { type, data });

/** Lance Tournée générale (réglages rapides) et attend l'écran d'accueil sur la télé. */
async function lancer(room, settings = {}) {
  const [host] = room.players;
  expectOk(await send(host, 'menu:select', { gameId: 'tournee', settings: { cartes: 12, voteSecondes: 120, ...settings } }));
  const accueil = await waitFor(room.tv, 'game:state', (s) => s.gameId === 'tournee' && s.view.phase === 'accueil');
  expect(accueil.view.confirmed).toBe(false);
  expect(accueil.view.carte).toBeNull();
  return () => t.room(room.code).game.state;
}

async function confirmer(room) {
  expectOk(await action(room.players[0], 'CONFIRMER', { majeurs: true }));
  return waitFor(room.tv, 'game:state', (s) => s.gameId === 'tournee' && s.view.numero === 1);
}

/** Tous les joueurs répondent au vote en cours ; le dernier clôt le vote. */
async function voterTous(room, state, { sauf = [] } = {}) {
  const { tv, players } = room;
  const numero = state().numero;
  const type = state().carte.type;
  const votants = players.filter((p) => !sauf.includes(p));
  for (const [k, p] of votants.entries()) {
    expect(state().phase).toBe('vote');
    const choix = type === 'vote' ? players[(players.indexOf(p) + 1) % players.length].playerId : k % 2 ? 'deja' : 'jamais';
    expectOk(await action(p, 'REPONSE', { choix }));
    if (k < votants.length - 1) {
      // Le dernier vote clôt le vote : sa vue privée n'a plus de vote en cours, il n'y a rien à attendre.
      const prive = await waitFor(p, 'game:private', (g) => g.view?.vote?.myChoice === choix && g.view.numero === numero);
      expect(prive.view.vote.myChoice).toBe(choix);
      const partiel = await waitFor(tv, 'game:state', (s) => s.view.numero === numero && s.view.vote?.voted.length === k + 1);
      expect(partiel.view.vote.voted).toHaveLength(k + 1); // qui a voté, pas pour quoi
      expect(JSON.stringify(partiel.view)).not.toContain('ballots');
      expect(state().phase).toBe('vote');
    }
  }
}

/** Avance, carte après carte (l'hôte passe, tout le monde vote), jusqu'à l'étape voulue. */
async function avancerJusqua(room, state, phase) {
  for (let i = 0; i < 40 && state().phase !== phase; i += 1) {
    if (state().over) break;
    if (state().phase === 'vote') await voterTous(room, state);
    if (state().phase === phase) break;
    const numero = state().numero;
    expectOk(await action(room.players[0], 'SUIVANTE', { numero }));
    await waitFor(room.tv, 'game:state', (s) => s.view.numero === numero + 1);
  }
  expect(state().phase).toBe(phase);
}
const jusquAuVote = (room, state) => avancerJusqua(room, state, 'vote');

describe('Tournée générale : bout en bout à 3, 5 et 8 clients', () => {
  it.each([3, 5, 8])('%i clients : partie complète, âge confirmé, votes clos par le dernier votant, aucune carte répétée', async (n) => {
    const room = await setupRoom(t, NOMS.slice(0, n));
    const { tv, players } = room;
    const [host, autre] = players;
    const state = await lancer(room);

    // Rien ne se joue avant la confirmation de l'âge, et seul l'hôte peut la donner.
    expect(await action(host, 'SUIVANTE', {})).toMatchObject({ ok: false, error: { code: 'AGE_NOT_CONFIRMED' } });
    expect(await action(host, 'CONFIRMER', { majeurs: false })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(await action(autre, 'CONFIRMER', { majeurs: true })).toMatchObject({ ok: false, error: { code: 'NOT_HOST' } });
    expect(state().phase).toBe('accueil');
    await confirmer(room);

    const vues = [];
    let votes = 0;
    for (let tours = 0; tours < 30 && !state().over; tours += 1) {
      const st = state();
      vues.push(st.carte.id);
      const numero = st.numero;
      if (st.phase === 'vote') {
        const ouvert = await waitFor(tv, 'game:state', (s) => s.view.numero === numero && s.view.phase === 'vote');
        expect(ouvert.view.vote.voted).toEqual([]);
        await voterTous(room, state);
        votes += 1;
        expect(state().phase).toBe('resultat');
        const resultat = await waitFor(tv, 'game:state', (s) => s.view.numero === numero && s.view.phase === 'resultat');
        expect(resultat.view.resultat).toBeTruthy();
        expect(state().reason).toBe('all_voted');
      } else {
        expect(st.phase).toBe('carte');
      }
      // Carte suivante : tantôt l'hôte (téléphone), tantôt la télé (télécommande). Un double appui ne saute rien.
      if (numero % 2 === 0) {
        expectOk(await send(tv, 'tv:action', { type: 'SUIVANTE', data: { numero } }));
      } else {
        expectOk(await action(host, 'SUIVANTE', { numero }));
        expect(await action(host, 'SUIVANTE', { numero })).toMatchObject({ ok: false, error: { code: 'STALE' } });
      }
      await waitFor(tv, 'game:state', (s) => s.view.numero === numero + 1 || s.view.over === true);
    }

    expect(state().over).toBe(true);
    expect(vues).toHaveLength(12);
    expect(new Set(vues).size).toBe(12);
    vues.forEach((id, i) => {
      if (i > 0) expect(id).not.toBe(vues[i - 1]);
    });
    expect(votes).toBeGreaterThan(0);

    const fin = await waitFor(tv, 'game:state', (s) => s.view.over === true);
    expect(fin.view.phase).toBe('fin');
    expect(fin.view.stopped).toBe(false);
    await waitFor(tv, 'scores:update', (s) => s.gameId === 'tournee');
    // Les téléphones n'envoient jamais de vue privée à la télé.
    await settle();
    expect(events(tv, 'game:private')).toEqual([]);

    // Retour au menu GameNight : joueurs et scores conservés, les téléphones affichent le menu.
    expectOk(await send(host, 'menu:return', {}));
    for (const c of [tv, ...players]) await waitFor(c, 'menu:opened');
    expect(t.room(room.code).game).toBeNull();
  });

  it('une partie lancée avec le mode Sans alcool compte les points de l’hôte et les garde au retour au menu', async () => {
    const room = await setupRoom(t, NOMS.slice(0, 5));
    const { tv, players } = room;
    const [host, autre] = players;
    const state = await lancer(room, { sansAlcool: true });
    await confirmer(room);
    expect(await action(autre, 'POINTS', { playerId: autre.playerId, delta: 1 })).toMatchObject({ ok: false, error: { code: 'NOT_HOST' } });
    expectOk(await action(host, 'POINTS', { playerId: autre.playerId, delta: 1 }));
    expectOk(await action(host, 'POINTS', { playerId: autre.playerId, delta: 1 }));
    expectOk(await action(host, 'POINTS', { playerId: players[2].playerId, delta: -1 }));
    expect(state().points[autre.playerId]).toBe(2);
    expect(state().points[players[2].playerId]).toBe(-1);
  });
});

describe('Tournée générale : pas de répétition de carte', () => {
  /** Joue `max` cartes avec le moteur pur, un hasard à graine fixe, et renvoie les identifiants vus. */
  function jouerMoteur({ seed, n, settings }) {
    const random = seededRandom(seed);
    const roster = Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: NOMS[i], isHost: i === 0, connected: true, away: false }));
    let now = 1_000;
    const created = moteur.createGame({ players: roster, settings, now, random });
    expect(created.error).toBeUndefined();
    let state = created.state;
    const r = moteur.confirmer(state, 'p1', { majeurs: true }, now, random, roster);
    expect(r.error).toBeUndefined();
    state = r.state;
    const vues = [];
    while (!state.over) {
      vues.push(state.carte.id);
      if (state.phase === 'vote') {
        for (const p of roster) {
          const choix = state.carte.type === 'vote' ? roster[(roster.indexOf(p) + 1) % n].id : 'jamais';
          now += 500;
          const rep = moteur.repondre(state, p.id, { choix }, now, random, roster);
          expect(rep.error).toBeUndefined();
          state = rep.state;
        }
        expect(state.phase).toBe('resultat');
      }
      now += 500;
      const s = moteur.suivante(state, 'p1', now, random, roster);
      expect(s.error).toBeUndefined();
      state = s.state;
    }
    return { vues, state };
  }

  it.each([
    [1, 3],
    [2024, 5],
    [99, 8]
  ])('ne répète aucune carte sur 100 tours (graine %i, %i joueurs)', (seed, n) => {
    const { vues, state } = jouerMoteur({ seed, n, settings: { cartes: 100, voteSecondes: 15 } });
    expect(vues).toHaveLength(100);
    expect(new Set(vues).size).toBe(100); // jamais deux fois dans la même partie
    vues.forEach((id, i) => {
      if (i > 0) expect(id).not.toBe(vues[i - 1]); // jamais deux fois de suite
    });
    expect(state.phase).toBe('fin');
    expect(state.numero).toBe(100);
  });

  it('ne répète aucune carte non plus en mode Sans alcool avec les trois ambiances', () => {
    const { vues } = jouerMoteur({
      seed: 7,
      n: 5,
      settings: { cartes: 100, soft: true, delire: true, epice: true, sansAlcool: true }
    });
    expect(vues.length).toBeGreaterThanOrEqual(5);
    expect(new Set(vues).size).toBe(vues.length);
  });

  it('ne répète aucune carte dans une partie de 20 cartes jouée par Socket.IO (graine fixe)', async () => {
    const room = await setupRoom(t, NOMS.slice(0, 5));
    const state = await lancer(room, { cartes: 20 });
    await confirmer(room);
    const vues = [];
    for (let tours = 0; tours < 40 && !state().over; tours += 1) {
      vues.push(state().carte.id);
      if (state().phase === 'vote') await voterTous(room, state);
      const numero = state().numero;
      expectOk(await action(room.players[0], 'SUIVANTE', { numero }));
      await waitFor(room.tv, 'game:state', (s) => s.view.numero === numero + 1 || s.view.over === true);
    }
    expect(vues).toHaveLength(20);
    expect(new Set(vues).size).toBe(20);
  });
});

describe("Tournée générale : l'hôte quitte à tout moment", () => {
  it.each(['accueil', 'carte', 'vote', 'resultat'])(
    'devrait revenir au menu avec les scores conservés quand l’hôte arrête la partie à l’étape « %s »',
    async (etape) => {
      const room = await setupRoom(t, NOMS.slice(0, 5));
      const { tv, players, code } = room;
      const [host, autre] = players;
      const state = await lancer(room, { sansAlcool: true });
      let points = 0;
      if (etape !== 'accueil') {
        await confirmer(room);
        expectOk(await action(host, 'POINTS', { playerId: autre.playerId, delta: 1 }));
        points = 1;
        if (etape === 'carte') await avancerJusqua(room, state, 'carte');
        if (etape === 'vote') await jusquAuVote(room, state);
        if (etape === 'resultat') {
          await jusquAuVote(room, state);
          await voterTous(room, state);
        }
        expect(state().phase).toBe(etape);
      }

      // Seul l'hôte peut arrêter ; et on ne revient pas au menu tant que la partie n'est pas arrêtée.
      expect(await action(autre, 'ARRETER', {})).toMatchObject({ ok: false, error: { code: 'NOT_HOST' } });
      expect(await send(host, 'menu:return', {})).toMatchObject({ ok: false, error: { code: 'WRONG_PHASE' } });
      expectOk(await action(host, 'ARRETER', {}));

      const fin = await waitFor(tv, 'game:state', (s) => s.gameId === 'tournee' && s.view.over === true);
      expect(fin.view.stopped).toBe(true);
      expect(fin.view.phase).toBe('fin');
      expect(fin.view.vote).toBeNull();
      const scores = await waitFor(tv, 'scores:update', (s) => s.gameId === 'tournee');
      expect(scores.gained[autre.playerId]).toBe(points);
      expect(t.room(code).scores[autre.playerId]).toBe(points);
      // Plus de minuteur de vote en attente après l'arrêt : il n'y a rien à échoir.
      expect(state().timer).toBeNull();

      expectOk(await send(host, 'menu:return', {}));
      for (const c of [tv, ...players]) {
        const ouvert = await waitFor(c, 'menu:opened');
        expect(ouvert.games.map((g) => g.id)).toContain('tournee');
      }
      const menu = events(players[1], 'room:state').at(-1);
      expect(menu).toMatchObject({ menu: true, game: null });
      expect(menu.scores[autre.playerId]).toBe(points);
      expect(t.room(code).game).toBeNull();
      expect(t.room(code).state.players).toHaveLength(5);

      // Une action de jeu est refusée proprement au menu.
      expect(await action(host, 'SUIVANTE', {})).toMatchObject({ ok: false, error: { code: 'WRONG_PHASE' } });
      // On peut relancer une partie depuis le menu : les scores restent.
      expectOk(await send(host, 'menu:select', { gameId: 'tournee', settings: { cartes: 5 } }));
      expect(t.room(code).scores[autre.playerId]).toBe(points);
    }
  );
});

describe('Tournée générale : un joueur qui part ne bloque pas le tour', () => {
  it('devrait clore le vote quand un joueur coupé est déclaré absent après le délai de grâce', async () => {
    const room = await setupRoom(t, NOMS.slice(0, 5));
    const { tv, players, code } = room;
    const state = await lancer(room);
    await confirmer(room);
    await jusquAuVote(room, state);
    const numero = state().numero;
    const parti = players[4];

    parti.socket.disconnect();
    await settle();
    expect(t.room(code).state.players.find((p) => p.id === parti.playerId).connected).toBe(false);
    await voterTous(room, state, { sauf: [parti] });
    // Le joueur coupé est encore attendu pendant le délai de grâce : le vote reste ouvert…
    expect(state().phase).toBe('vote');
    // … puis il n'est plus attendu : le vote se clôt sans lui, sans attendre le minuteur de 2 minutes.
    t.time.advance(t.manager.graceMs + 1000);
    expect(state().phase).toBe('resultat');
    const resultat = await waitFor(tv, 'game:state', (s) => s.view.numero === numero && s.view.phase === 'resultat');
    expect(resultat.view.resultat).toBeTruthy();
    expect(state().reason).toBe('all_voted');

    // La carte suivante s'ouvre ; le joueur absent n'est jamais désigné par les prénoms tirés.
    for (let i = 0; i < 6 && !state().over; i += 1) {
      if (state().phase === 'vote') await voterTous(room, state, { sauf: [parti] });
      const n = state().numero;
      expectOk(await action(players[0], 'SUIVANTE', { numero: n }));
      const { carte } = state();
      if (carte) {
        expect(carte.joueurs.joueur1.id).not.toBe(parti.playerId);
        if (carte.joueurs.joueur2) expect(carte.joueurs.joueur2.id).not.toBe(parti.playerId);
      }
    }
    expect(t.room(code).game).not.toBeNull();
  });

  it('devrait clore le vote avec le minuteur quand un joueur ne répond jamais, puis passer à la carte suivante', async () => {
    const room = await setupRoom(t, NOMS.slice(0, 3));
    const { tv, players } = room;
    const state = await lancer(room, { voteSecondes: 15 });
    await confirmer(room);
    await jusquAuVote(room, state);
    const numero = state().numero;
    t.time.runUntil(() => state().phase !== 'vote');
    expect(state().phase).toBe('resultat');
    const resultat = await waitFor(tv, 'game:state', (s) => s.view.numero === numero && s.view.phase === 'resultat');
    expect(resultat.view.resultat).toBeTruthy();
    expectOk(await action(players[0], 'SUIVANTE', { numero }));
    await waitFor(tv, 'game:state', (s) => s.view.numero === numero + 1);
  });

  it('devrait garder la partie jouable quand l’hôte est coupé : la télé passe la carte', async () => {
    const room = await setupRoom(t, NOMS.slice(0, 3));
    const { tv, players, code } = room;
    const state = await lancer(room);
    await confirmer(room);
    const [, autre] = players;
    // Un joueur non hôte ne peut pas passer la carte pendant que l'hôte est coupé.
    players[0].socket.disconnect();
    await settle();
    expect(await action(autre, 'SUIVANTE', { numero: state().numero })).toMatchObject({ ok: false, error: { code: 'NOT_HOST' } });
    // La télé, elle, peut toujours passer la carte.
    if (state().phase === 'carte') {
      const numero = state().numero;
      expectOk(await send(tv, 'tv:action', { type: 'SUIVANTE', data: { numero } }));
      await waitFor(tv, 'game:state', (s) => s.view.numero === numero + 1);
    }
    expect(t.room(code).game).not.toBeNull();
  });
});
