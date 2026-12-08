// L'Imposteur par Socket.IO : partie complète à 3 joueurs (télé + 3 téléphones), mots envoyés
// au seul socket de leur joueur, aucun mot émis vers la télé, Mr. White et reprise par jeton.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startTestServer, setupRoom, send, waitFor, events, settle, expectOk } from './helpers.js';
import { channels } from '../src/rooms.js';
import { normaliser } from '../../games/imposteur/moteur.js';

let t;
let sent;
beforeEach(async () => {
  t = await startTestServer();
  // Journal de toutes les émissions du serveur, avec leur salon.
  sent = [];
  const original = t.manager.send;
  t.manager.send = (channel, event, payload) => {
    sent.push({ channel, event, payload });
    original(channel, event, payload);
  };
});
afterEach(async () => {
  await t.close();
});

const NOMS = ['Camille', 'Sacha', 'Noé'];

const privates = (client) => events(client, 'game:private').map((p) => p.view);

/** Toutes les chaînes contenues dans une valeur JSON, normalisées (sans accents ni casse). */
function strings(value, out = []) {
  if (typeof value === 'string') out.push(normaliser(value));
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
  return out;
}

/** Chaînes reçues contenant l'un des mots. */
function leaks(value, words) {
  const all = strings(value);
  return words.flatMap((w) => all.filter((s) => s.includes(normaliser(w))).map((s) => `${w} : ${s}`));
}

describe("L'Imposteur : partie complète par Socket.IO", () => {
  it('3 joueurs, 2 parties : mots privés, ordre de parole, vote, révélation, scores ; aucun mot vers la télé', async () => {
    const { tv, code, players } = await setupRoom(t, NOMS);
    const [host] = players;
    const state = () => t.room(code).game.state;
    const words = new Set();

    // Menu : le jeu figure dans la liste, de 3 à 15 joueurs.
    const entry = (await send(host, 'menu:list', {})).games.find((g) => g.id === 'imposteur');
    expect(entry).toMatchObject({ name: "L'Imposteur", minPlayers: 3, maxPlayers: 15 });

    // Un non-hôte ne lance pas le jeu ; des réglages hors bornes sont refusés.
    expect((await send(players[1], 'menu:select', { gameId: 'imposteur' })).ok).toBe(false);
    expect(await send(host, 'menu:select', { gameId: 'imposteur', settings: { imposteurs: 2 } })).toMatchObject({
      ok: false,
      error: { code: 'BAD_REQUEST' }
    });
    expectOk(await send(host, 'menu:select', { gameId: 'imposteur', settings: { imposteurs: 1, voteSecondes: 30, parties: 2 } }));

    for (let partie = 1; partie <= 2; partie += 1) {
      await waitFor(tv, 'game:state', (s) => s.gameId === 'imposteur' && s.view.phase === 'decouverte' && s.view.partie === partie);
      const { roles, pair } = state();
      words.add(pair.civil);
      words.add(pair.imposteur);
      const imp = players.find((p) => roles[p.playerId] === 'imposteur');
      const civils = players.filter((p) => roles[p.playerId] === 'civil');
      expect(civils).toHaveLength(2);

      // Chaque téléphone reçoit son mot, et seulement le sien ; aucun rôle n'est dit.
      for (const p of players) {
        const g = await waitFor(p, 'game:private', (x) => x.gameId === 'imposteur' && x.view.partie === partie);
        const expected = roles[p.playerId] === 'imposteur' ? pair.imposteur : pair.civil;
        expect(g.view.me.id).toBe(p.playerId);
        expect(g.view.secret).toEqual({ type: 'mot', mot: expected });
        expect(JSON.stringify(g.view)).not.toContain('"role"');
      }
      // L'imposteur n'a jamais reçu le mot des civils pendant la partie (et inversement).
      const pendant = (p) => privates(p).filter((v) => v.partie === partie && !v.reveal);
      expect(leaks(pendant(imp), [pair.civil])).toEqual([]);
      for (const c of civils) expect(leaks(pendant(c), [pair.imposteur])).toEqual([]);

      // « J'ai vu mon mot » sur les trois téléphones : la parole commence.
      for (const p of players) expectOk(await send(p, 'game:action', { type: 'PRET' }));
      const parole = await waitFor(tv, 'game:state', (s) => s.view.phase === 'parole' && s.view.partie === partie);
      expect([...parole.view.ordre].sort()).toEqual(players.map((p) => p.playerId).sort());
      expect(parole.view.deadline).toBe(state().timerDeadline);

      // L'hôte passe au vote (ou le minuteur s'en charge).
      if (partie === 1) expectOk(await send(host, 'game:action', { type: 'PASSER' }));
      else t.time.runUntil(() => state().phase === 'vote');
      const vote = await waitFor(tv, 'game:state', (s) => s.view.phase === 'vote' && s.view.partie === partie);
      expect(vote.view.vote.voted).toEqual([]);

      // Les deux civils votent contre l'imposteur ; l'imposteur contre un civil.
      expectOk(await send(civils[0], 'game:action', { type: 'VOTE', data: { targetId: imp.playerId } }));
      const partial = await waitFor(tv, 'game:state', (s) => s.view.phase === 'vote' && s.view.partie === partie && s.view.vote.voted.length === 1);
      expect(partial.view.vote.voted).toEqual([civils[0].playerId]); // qui a voté, pas pour qui
      expect(JSON.stringify(partial.view)).not.toContain('ballots');
      expectOk(await send(civils[1], 'game:action', { type: 'VOTE', data: { targetId: imp.playerId } }));
      expectOk(await send(imp, 'game:action', { type: 'VOTE', data: { targetId: civils[0].playerId } }));

      // Tout le monde a voté : révélation immédiate du rôle de l'éliminé.
      const reveal = await waitFor(tv, 'game:state', (s) => s.view.phase === 'revelation' && s.view.partie === partie);
      expect(reveal.view.announcement).toMatchObject({ eliminatedId: imp.playerId, role: 'imposteur' });
      expect(reveal.view.announcement.result).toMatchObject({ method: 'majority', reason: 'all_voted' });
      expect(reveal.view.players.find((p) => p.id === imp.playerId)).toMatchObject({ alive: false, role: 'imposteur' });
      for (const c of civils) expect(reveal.view.players.find((p) => p.id === c.playerId).role).toBeNull();

      // Victoire des civils.
      t.time.runUntil(() => state().winner !== null);
      const end = await waitFor(tv, 'game:state', (s) => s.view.winner && s.view.partie === partie);
      expect(end.view.winner.camp).toBe('civils');
      // Chaque téléphone découvre les deux mots sur son seul écran.
      const bilan = await waitFor(imp, 'game:private', (x) => x.view.reveal && x.view.partie === partie);
      expect(bilan.view.reveal).toEqual({ role: 'imposteur', civil: pair.civil, imposteur: pair.imposteur });
      if (partie === 1) {
        expect(end.view.phase).toBe('bilan');
        expectOk(await send(host, 'game:action', { type: 'PASSER' }));
      }
    }

    // Fin du jeu : points cumulés sur les deux parties, ajoutés aux scores de la salle.
    const final = await waitFor(tv, 'game:state', (s) => s.view.over === true);
    expect(final.view.history).toHaveLength(2);
    const scores = await waitFor(tv, 'scores:update', (s) => s.gameId === 'imposteur');
    expect(Object.values(scores.gained).reduce((a, b) => a + b, 0)).toBe(8);
    expect(scores.totals).toEqual(scores.gained);
    await settle();

    // --- Aucun mot n'a été émis vers la télé ---
    const list = [...words];
    expect(events(tv, 'game:private')).toEqual([]);
    expect(leaks(tv.log, list)).toEqual([]);
    // Côté serveur : rien de ce qui part vers la salle ou la télé ne contient un mot.
    const publicChannels = new Set([channels.room(code), channels.tv(code)]);
    const broadcast = sent.filter((m) => publicChannels.has(m.channel));
    expect(broadcast.length).toBeGreaterThan(0);
    expect(leaks(broadcast, list)).toEqual([]);
    // Chaque vue privée n'est partie que vers le salon de son joueur.
    for (const m of sent.filter((x) => x.event === 'game:private')) {
      expect(m.channel).toBe(channels.player(code, m.payload.view.me.id));
    }

    // Retour au menu possible, scores conservés.
    expectOk(await send(host, 'menu:return', {}));
    await waitFor(tv, 'menu:opened');
  });

  it('Mr. White éliminé tape le mot des civils depuis son téléphone et gagne', async () => {
    const { tv, code, players } = await setupRoom(t, NOMS);
    const [host] = players;
    const state = () => t.room(code).game.state;
    expectOk(await send(host, 'menu:select', { gameId: 'imposteur', settings: { imposteurs: 0, mrWhite: true, parties: 1 } }));
    const { roles, pair } = state();
    const white = players.find((p) => roles[p.playerId] === 'mrwhite');
    const civils = players.filter((p) => p !== white);
    const g = await waitFor(white, 'game:private', (x) => x.gameId === 'imposteur');
    expect(g.view.secret).toEqual({ type: 'mrwhite' });
    expect(leaks(privates(white), [pair.civil])).toEqual([]);

    t.time.runUntil(() => state().phase === 'vote');
    expectOk(await send(civils[0], 'game:action', { type: 'VOTE', data: { targetId: white.playerId } }));
    expectOk(await send(civils[1], 'game:action', { type: 'VOTE', data: { targetId: white.playerId } }));
    expectOk(await send(white, 'game:action', { type: 'VOTE', data: { targetId: civils[0].playerId } }));
    await waitFor(white, 'game:private', (x) => x.view.canGuess === true);
    // Un civil ne peut pas deviner à sa place.
    expect(await send(civils[0], 'game:action', { type: 'DEVINER', data: { mot: pair.civil } })).toMatchObject({
      ok: false,
      error: { code: 'NOT_ALLOWED' }
    });
    const guess = pair.civil.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    expectOk(await send(white, 'game:action', { type: 'DEVINER', data: { mot: guess } }));
    const end = await waitFor(tv, 'game:state', (s) => s.view.over === true);
    expect(end.view.winner).toEqual({ camp: 'mrwhite', playerIds: [white.playerId] });
    expect(end.view.announcement.guess).toEqual({ correct: true, timeout: false });
    const scores = await waitFor(tv, 'scores:update', (s) => s.gameId === 'imposteur');
    expect(scores.gained[white.playerId]).toBe(4);
    await settle();
    expect(leaks(tv.log, [pair.civil, guess])).toEqual([]);
  });

  it('reprise par jeton en pleine partie : le joueur retrouve son mot et son vote', async () => {
    const { tv, code, players } = await setupRoom(t, NOMS);
    const [host] = players;
    const state = () => t.room(code).game.state;
    expectOk(await send(host, 'menu:select', { gameId: 'imposteur', settings: { parties: 1 } }));
    t.time.runUntil(() => state().phase === 'vote');
    const target = players[2];
    const other = players[1];
    expectOk(await send(target, 'game:action', { type: 'VOTE', data: { targetId: other.playerId } }));
    const fresh = await t.connect();
    expectOk(await send(fresh, 'player:resume', { protocol: 1, code, token: target.token }));
    const sync = await waitFor(fresh, 'session:sync');
    const { roles, pair } = state();
    expect(sync.gamePrivate.secret.mot).toBe(roles[target.playerId] === 'imposteur' ? pair.imposteur : pair.civil);
    expect(sync.gamePrivate.vote.myChoiceId).toBe(other.playerId);
    expect(sync.gameState.phase).toBe('vote');
    expect(sync.deadline).toBe(state().timerDeadline);
    // La télé, elle, ne reçoit aucun mot dans son instantané.
    const tvFresh = await t.connect();
    expectOk(await send(tvFresh, 'tv:resume', { protocol: 1, code, tvToken: t.room(code).tvToken }));
    const snapshot = await waitFor(tvFresh, 'session:sync');
    expect(snapshot.gameState.phase).toBe('vote');
    expect(snapshot.gamePrivate).toBeNull();
    expect(leaks(snapshot, [pair.civil, pair.imposteur])).toEqual([]);
    expect(leaks(tv.log, [pair.civil, pair.imposteur])).toEqual([]);
  });

  it('refuse le jeu en dessous de 3 joueurs', async () => {
    const { players } = await setupRoom(t, ['Camille', 'Sacha']);
    expect(await send(players[0], 'menu:select', { gameId: 'imposteur' })).toMatchObject({
      ok: false,
      error: { code: 'PLAYER_COUNT_MISMATCH' }
    });
  });
});
